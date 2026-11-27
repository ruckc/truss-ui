import { test, expect, TRUSS_THEME } from './fixtures';
import type { Page } from '@playwright/test';

// #285 the focus ring reaches 3:1 non-text contrast (WCAG 1.4.11 / 2.4.11) on every surface level, in light and dark, and on filled intent buttons.
// Nothing here hard-codes a colour: the browser resolves the ring and the surfaces, and the ratio is computed in the page.

const SURFACES = ['--tr-surface', '--tr-surface-container-low', '--tr-surface-container', '--tr-surface-container-high', '--tr-surface-container-highest'];

/** In-page helpers (serialised into the page): parse a computed colour, WCAG contrast, and a box-shadow list as [colour, spread] layers. */
const helpers = () => {
	// any CSS colour (rgb(), oklch(), color(), a theme's light-dark() result…) to sRGB bytes, through a 1px canvas
	const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
	// Chromium keeps a theme's `light-dark(a, b)` in some computed colours: pick the branch for the page's colour scheme
	const dark = getComputedStyle(document.documentElement).colorScheme.includes('dark');
	const pick = (v: string): string => {
		v = v.trim();
		if (!v.startsWith('light-dark(')) return v;
		let depth = 0;
		const body = v.slice(11, -1);
		for (let i = 0; i < body.length; i++) {
			if (body[i] === '(') depth++;
			else if (body[i] === ')') depth--;
			else if (body[i] === ',' && depth === 0) return pick(dark ? body.slice(i + 1) : body.slice(0, i));
		}
		return v;
	};
	const toRgb = (c: string) => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#000'; ctx.fillStyle = pick(c); ctx.fillRect(0, 0, 1, 1); return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3); };
	const lum = (rgb: number[]) => {
		const [r, g, b] = rgb.map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
		return 0.2126 * r + 0.7152 * g + 0.0722 * b;
	};
	const ratio = (a: number[], b: number[]) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
	// [colour, spread] per layer, in declaration order (a theme may append a glow after the gap and band layers)
	const layers = (shadow: string) => [...shadow.matchAll(/((?:rgba?|oklch|oklab|lab|lch|hsla?|color)\([^)]*\))\s+(?:inset\s+)?(-?[\d.]+)px\s+(-?[\d.]+)px\s+(-?[\d.]+)px\s+(-?[\d.]+)px/g)].map((m) => ({ colour: toRgb(m[1]), spread: Number(m[5]) }));
	const probe = (css: string) => { const p = document.createElement('div'); p.style.cssText = css; document.body.appendChild(p); const cs = getComputedStyle(p); const out = { shadow: cs.boxShadow, bg: cs.backgroundColor }; p.remove(); return out; };
	return { toRgb, ratio, layers, probe };
};
const SRC = helpers.toString();

async function ringRatios(page: Page, token: string) {
	return page.evaluate(([tok, surfaces, src]) => {
		const { toRgb, ratio, layers, probe } = new Function(`return (${src})()`)();
		const ring = layers(probe(`box-shadow:var(${tok})`).shadow);
		// declaration order: the outer token is gap then band, the inset token band then gap (band on the edge); anything after is a theme's glow
		const inset = tok.includes('inset');
		const band = inset ? ring[0] : ring[1];
		const gap = inset ? ring[1] : ring[0];
		const bySurface = Object.fromEntries((surfaces as string[]).map((s) => [s, ratio(band.colour, toRgb(probe(`background:var(${s})`).bg))]));
		return { layers: ring.length, bandVsGap: ratio(band.colour, gap.colour), bySurface, gapVsSurface: ratio(gap.colour, toRgb(probe('background:var(--tr-surface)').bg)) };
	}, [token, SURFACES, SRC] as const);
}

for (const theme of ['light', 'dark'] as const) {
	test.describe(`focus ring contrast (${theme})`, () => {
		test.beforeEach(async ({ h }) => { await h.theme(theme); });

		for (const token of ['--tr-focus-ring', '--tr-focus-ring-inset']) {
			test(`${token} is a two-tone ring reaching 3:1 on its gap and on every surface level`, async ({ h }) => {
				const r = await ringRatios(h.page, token);
				if (TRUSS_THEME) expect(r.layers).toBeGreaterThanOrEqual(2); // a theme may append a glow after the two tones
				else expect(r.layers).toBe(2);
				expect(r.bandVsGap).toBeGreaterThanOrEqual(3);
				for (const s of SURFACES) expect(r.bySurface[s], s).toBeGreaterThanOrEqual(3);
				expect(r.gapVsSurface).toBeCloseTo(1, 5); // the gap is --tr-surface
			});
		}

		for (const intent of ['primary', 'secondary', 'accent', 'success', 'warning', 'danger'] as const) {
			test(`a focused filled ${intent} Button: the ring reaches 3:1 against its gap and the page, and the gap separates it from the fill`, async ({ h }) => {
				await h.mount('Button', { variant: 'filled', intent, size: 'md', label: true });
				const b = h.stage.locator('.tr-btn');
				await h.page.keyboard.press('Tab');
				await expect(b).toBeFocused();
				await expect.poll(() => b.evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe('none');
				await b.evaluate((el) => Promise.all(el.getAnimations().map((x) => x.finished))); // let the box-shadow transition land
				const r = await b.evaluate((el, src) => {
					const { toRgb, ratio, layers, probe } = new Function(`return (${src})()`)();
					const cs = getComputedStyle(el);
					const ring = layers(cs.boxShadow);
					const page = toRgb(probe('background:var(--tr-surface)').bg);
					const gap = ring[0].colour, band = ring[1].colour;
					return { n: ring.length, bandVsGap: ratio(band, gap), bandVsPage: ratio(band, page), gapVsFill: ratio(gap, toRgb(cs.backgroundColor)) };
				}, SRC);
				expect(r.n).toBeGreaterThanOrEqual(2);
				expect(r.bandVsGap).toBeGreaterThanOrEqual(3);
				expect(r.bandVsPage).toBeGreaterThanOrEqual(3);
				expect(r.gapVsFill).toBeGreaterThan(1.05); // a ring in the fill's own colour would vanish without the gap
			});
		}
	});
}
