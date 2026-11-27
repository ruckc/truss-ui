import { test, expect, TRUSS_THEME } from './fixtures';

/**
 * #288 the token contrast matrix, resolved by the browser: the same pairings scripts/check-contrast.mjs checks from tokens.css (text
 * roles, data-type and syntax colours on every surface they sit on), plus the on-colour / fill pairs, for light and dark. Because the
 * page resolves the colours, it works for any theme and any colour syntax (oklch(), light-dark(), color-mix()…): run it per theme
 * with TRUSS_THEME=<name>. 4.5:1 is WCAG AA for normal text.
 */

const SURFACES = ['--tr-surface', '--tr-surface-container-low', '--tr-surface-container', '--tr-surface-container-high', '--tr-surface-container-highest'];
const CODE_SURFACES = SURFACES.slice(0, 4);
const INTENTS = ['primary', 'secondary', 'accent', 'success', 'warning', 'danger'];
const TEXT = INTENTS.map((i) => `var(--tr-${i}-text, var(--tr-${i}))`);
const TYPES = ['string', 'number', 'boolean', 'datetime', 'geo', 'json', 'ref', 'vector', 'sensitive'].map((n) => `var(--tr-type-${n})`);
const SYNTAX = ['keyword', 'string', 'number', 'comment', 'function', 'type', 'variable', 'constant', 'operator', 'punctuation', 'tag', 'attr', 'regexp'].map((n) => `var(--tr-syntax-${n})`);
const ON_SURFACE = ['var(--tr-on-surface)', 'var(--tr-on-surface-variant)'];

/** [foreground, background] pairs: every foreground on every background it is used on. */
const pairs: [string, string][] = [
	...[...TEXT, ...TYPES, ...ON_SURFACE].flatMap((fg) => SURFACES.map((bg) => [fg, `var(${bg})`] as [string, string])),
	...SYNTAX.flatMap((fg) => CODE_SURFACES.map((bg) => [fg, `var(${bg})`] as [string, string])),
	...INTENTS.flatMap((i) => [[`var(--tr-on-${i})`, `var(--tr-${i})`], [`var(--tr-on-${i}-container)`, `var(--tr-${i}-container)`]] as [string, string][]),
	['var(--tr-placeholder)', 'var(--tr-surface-container-low)'],
	['var(--tr-placeholder)', 'var(--tr-surface-container)']
];

for (const mode of ['light', 'dark'] as const) {
	test(`every text / surface pairing reaches 4.5:1 (${mode}${TRUSS_THEME ? `, ${TRUSS_THEME}` : ''})`, async ({ h }) => {
		await h.theme(mode);
		const low = await h.stage.evaluate((stage, list) => {
			const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
			const probe = document.createElement('i');
			stage.append(probe);
			const dark = getComputedStyle(probe).colorScheme.includes('dark');
			/** Chromium keeps `light-dark(a, b)` in the computed colour: pick the branch for the probe's colour scheme (nesting allowed) */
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
			/** a colour expression → sRGB bytes, as the browser resolves it here (theme, mode, light-dark()) */
			const rgb = (expr: string) => {
				probe.style.color = expr;
				ctx.clearRect(0, 0, 1, 1);
				ctx.fillStyle = '#000';
				ctx.fillStyle = pick(getComputedStyle(probe).color);
				ctx.fillRect(0, 0, 1, 1);
				return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
			};
			const lum = (c: number[]) => { const [r, g, b] = c.map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
			const ratio = (a: number[], b: number[]) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
			const out = (list as [string, string][]).map(([fg, bg]) => ({ fg, bg, r: Math.round(ratio(rgb(fg), rgb(bg)) * 100) / 100 })).filter((x) => x.r < 4.5);
			probe.remove();
			return out;
		}, pairs);
		expect(low, `pairings below 4.5:1:\n${low.map((x) => `  ${x.fg} on ${x.bg}: ${x.r}`).join('\n')}`).toEqual([]);
	});
}
