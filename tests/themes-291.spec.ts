import { test, expect, type Harness } from './fixtures';
import { readFileSync } from 'node:fs';

/**
 * #291 (part A): the chart and segmented-control hooks added for the themes' remaining mockup gaps, and the theme palettes they
 * carry. Each hook changes nothing until set (classic pixels: theme-pixels.spec.ts); here each is checked unset (classic) and set by
 * the theme that uses it: ink axes and square bars (Architectural, SVG charts and DensityChart's canvas), pill legend buttons
 * (Expressive), the inverted-ink segment (Architectural). Then Architectural's chart palette (contrast and separation) and the
 * dropped hex blocks (the oklch tokens resolve the same under a forced and an OS dark scheme).
 */

const css = (h: Harness, sel: string, prop: string, pseudo?: string) =>
	h.stage.locator(sel).first().evaluate((el, [p, ps]) => getComputedStyle(el, ps ?? null).getPropertyValue(p!).trim(), [prop, pseudo] as const);
/** a CSS colour (any syntax) to [r, g, b] 0-255, through a canvas */
const toRgb = (h: Harness, colors: string[]) =>
	h.page.evaluate((cs) => {
		const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
		return cs.map((x) => { c.clearRect(0, 0, 1, 1); c.fillStyle = '#000'; c.fillStyle = x; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data.slice(0, 3)]; });
	}, colors);
/** tokens resolved at the stage (light-dark() follows the scheme there) */
const tokens = (h: Harness, names: string[]) =>
	h.stage.evaluate((el, ns) => {
		const p = document.createElement('i');
		el.append(p);
		const out = ns.map((n) => { p.style.color = `var(${n})`; return getComputedStyle(p).color; });
		p.remove();
		return out;
	}, names);
const lum = ([r, g, b]: number[]) => { const f = (c: number) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const contrast = (a: number[], b: number[]) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const oklab = ([r, g, b]: number[]) => {
	const f = (c: number) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
	const [R, G, B] = [f(r), f(g), f(b)];
	const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
	return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
const dE = (a: number[], b: number[]) => { const [p, q] = [oklab(a), oklab(b)]; return 100 * Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };

const SVG_CHARTS = [['LineChart', { series: 3 }], ['BarChart', { series: 1, cats: 5 }], ['Histogram', { data: 'many' }], ['ScatterChart', { points: 12, groups: 0 }]] as const;

test.describe('#291 chart and segment hooks', () => {
	test.beforeEach(async ({ h }) => { await h.trussTheme(null); await h.theme('light'); });
	test.afterEach(async ({ h }) => { await h.trussTheme(null); await h.stage.evaluate((el) => { el.removeAttribute('style'); el.removeAttribute('data-theme'); }); });

	test('axis lines: none in classic, ink at --tr-chart-axis-width along the left and bottom plot edge under Architectural', async ({ h }) => {
		for (const [name, combo] of SVG_CHARTS) {
			await h.mount(name, combo);
			const line = h.stage.locator('path.axisline');
			await expect(line, name).toHaveCount(1);
			expect(await css(h, 'path.axisline', 'stroke'), name).toBe('none');
			// an L: down the left edge, along the bottom
			expect(await line.getAttribute('d'), name).toMatch(/^M[\d.]+,[\d.]+V[\d.]+H[\d.]+$/);
			await h.trussTheme('architectural');
			const [ink] = await tokens(h, ['--tr-on-surface']);
			expect(await toRgb(h, [await css(h, 'path.axisline', 'stroke')]), name).toEqual(await toRgb(h, [ink]));
			expect(await css(h, 'path.axisline', 'stroke-width'), name).toBe('1px');
			await h.stage.evaluate((el) => el.style.setProperty('--tr-chart-axis-width', '2'));
			expect(await css(h, 'path.axisline', 'stroke-width'), name).toBe('2px');
			await h.stage.evaluate((el) => el.removeAttribute('style'));
			await h.trussTheme(null);
		}
	});

	test('bar radius: rounded data ends in classic, square under Architectural, rounded again when the theme goes (BarChart, Histogram)', async ({ h }) => {
		for (const [name, combo] of [['BarChart', { series: 2, cats: 5, stacked: false, horizontal: false }], ['BarChart', { series: 2, cats: 5, stacked: true, horizontal: true }], ['Histogram', { data: 'many' }]] as const) {
			await h.mount(name, combo);
			// every bar's outline: the outermost segments carry the rounded corners (Q curves)
			const d = () => h.stage.locator('path.bar').evaluateAll((ps) => ps.map((p) => p.getAttribute('d')).join(' '));
			expect(await d(), name).toContain('Q');
			await h.trussTheme('architectural');
			await expect.poll(d, name).not.toContain('Q');
			// a theme set on a subtree is read at the plot too
			await h.trussTheme(null);
			await expect.poll(d, name).toContain('Q');
			await h.stage.evaluate((el) => el.setAttribute('data-truss-theme', 'architectural'));
			await expect.poll(d, name).not.toContain('Q');
			await h.stage.evaluate((el) => el.removeAttribute('data-truss-theme'));
		}
	});

	test('nested: a classic subtree inside Architectural gets classic axes, bars, legend and segment (#290 reset)', async ({ h }) => {
		await h.trussTheme('architectural');
		await h.stage.evaluate((el) => el.setAttribute('data-truss-theme', 'classic'));
		await h.mount('BarChart', { series: 2, cats: 5, stacked: false, horizontal: false, title: true });
		expect(await css(h, 'path.axisline', 'stroke')).toBe('none');
		await expect.poll(() => h.stage.locator('path.bar').evaluateAll((ps) => ps.map((p) => p.getAttribute('d')).join(' '))).toContain('Q');
		expect(await css(h, '.legend .key', 'width')).toBe('10px');
		await h.mount('SegmentedControl', { labels: true, value: 'b' });
		const [primary] = await tokens(h, ['--tr-primary']);
		await expect.poll(async () => toRgb(h, [await css(h, 'button[aria-checked="true"]', 'color')])).toEqual(await toRgb(h, [primary]));
		await h.stage.evaluate((el) => el.removeAttribute('data-truss-theme'));
	});

	test("DensityChart's canvas draws the axis lines only where --tr-chart-axis-color is set", async ({ h }) => {
		await h.mount('DensityChart', { points: 500, groups: 0, axisLabels: false, title: false, highlight: false, tooltip: false, labels: false });
		// m.left 48, m.top 32, m.bottom 28 without axis labels: the axis column is x 47, the axis row is the plot's bottom edge
		const probe = () => h.stage.locator('canvas').first().evaluate(async (c: HTMLCanvasElement) => {
			await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
			const ctx = c.getContext('2d')!, k = c.width / c.clientWidth, H = c.clientHeight;
			const at = (x: number, y: number) => [...ctx.getImageData(Math.floor(x * k), Math.floor(y * k), 1, 1).data];
			return { left: at(47, 32 + (H - 60) / 2), bottom: at(48 + (c.clientWidth - 64) / 2, 32 + (H - 60)) };
		});
		const classic = await probe();
		expect(classic.left[3]).toBe(0);
		await h.trussTheme('architectural');
		await expect.poll(async () => (await probe()).left[3]).toBe(255);
		const arch = await probe();
		const [ink] = await toRgb(h, (await tokens(h, ['--tr-on-surface'])));
		expect(arch.left.slice(0, 3)).toEqual(ink);
		expect(arch.bottom.slice(0, 3)).toEqual(ink);
		// width 0 draws nothing visible either way; back to classic, no axis
		await h.trussTheme(null);
		await expect.poll(async () => (await probe()).left[3]).toBe(0);
	});

	test('legend buttons: plain in classic, pills with a line swatch under Expressive', async ({ h }) => {
		await h.mount('BarChart', { series: 3, cats: 5, title: true });
		const btn = '.legend button';
		expect(await css(h, btn, 'background-color')).toBe('rgba(0, 0, 0, 0)');
		expect(await css(h, btn, 'padding')).toBe('2px 4px');
		expect(await css(h, btn, 'font-weight')).toBe('400');
		expect(await css(h, '.legend', 'gap')).toBe('4px 12px');
		expect(await css(h, '.legend .key', 'width')).toBe('10px');
		expect(await css(h, '.legend .key', 'height')).toBe('10px');
		await h.stage.locator(btn).first().hover();
		expect(await css(h, btn, 'background-color')).toBe('rgba(0, 0, 0, 0)');
		await h.page.mouse.move(0, 0);

		await h.trussTheme('expressive');
		const [container, high, onSurface] = await tokens(h, ['--tr-surface-container', '--tr-surface-container-high', '--tr-on-surface']);
		expect(await toRgb(h, [await css(h, btn, 'background-color')])).toEqual(await toRgb(h, [container]));
		expect(await toRgb(h, [await css(h, btn, 'color')])).toEqual(await toRgb(h, [onSurface]));
		expect(await css(h, btn, 'height')).toBe('32px');
		expect(await css(h, btn, 'padding')).toBe('0px 12px 0px 10px');
		expect(await css(h, btn, 'font-weight')).toBe('600');
		expect(parseFloat(await css(h, btn, 'border-top-left-radius'))).toBeGreaterThanOrEqual(16);
		expect(await css(h, '.legend', 'gap')).toBe('6px');
		expect(await css(h, '.legend .key', 'width')).toBe('14px');
		expect(await css(h, '.legend .key', 'height')).toBe('6px');
		await h.stage.locator(btn).first().hover();
		await expect.poll(async () => toRgb(h, [await css(h, btn, 'background-color')])).toEqual(await toRgb(h, [high]));
		// on-surface on the pill holds 4.5:1, light and dark
		for (const mode of ['light', 'dark'] as const) {
			await h.theme(mode);
			const [bg, fg] = await toRgb(h, await tokens(h, ['--tr-surface-container-high', '--tr-on-surface']));
			expect(contrast(bg, fg), mode).toBeGreaterThanOrEqual(4.5);
		}
	});

	test('SegmentedControl: the checked label keeps primary in classic; Architectural inverts it to surface on an ink pill', async ({ h }) => {
		await h.mount('SegmentedControl', { labels: true, value: 'b' });
		const on = 'button[aria-checked="true"]';
		const [primary] = await tokens(h, ['--tr-primary']);
		expect(await toRgb(h, [await css(h, on, 'color')])).toEqual(await toRgb(h, [primary]));
		await h.trussTheme('architectural');
		for (const mode of ['light', 'dark'] as const) {
			await h.theme(mode);
			const [surface, ink] = await tokens(h, ['--tr-surface', '--tr-on-surface']);
			// the label colour transitions: wait for it to settle
			const want = (await toRgb(h, [surface]))[0];
			await expect.poll(async () => (await toRgb(h, [await css(h, on, 'color')]))[0], mode).toEqual(want);
			const fg = want;
			// the pill is the checked option until measured, then the track's ::before
			const pill = await h.stage.locator('[role="radiogroup"]').first().evaluate((el) => {
				const b = el.querySelector('[aria-checked="true"]')!;
				const own = getComputedStyle(b).backgroundColor;
				return own !== 'rgba(0, 0, 0, 0)' ? own : getComputedStyle(el, '::before').backgroundColor;
			});
			const bg = (await toRgb(h, [pill]))[0];
			expect(bg, mode).toEqual((await toRgb(h, [ink]))[0]);
			expect(contrast(fg, bg), mode).toBeGreaterThanOrEqual(4.5);
		}
	});

	test("Architectural's chart palette: themed s1-s8, every slot 3:1 on the chart surface, neighbours apart (light and dark)", async ({ h }) => {
		const S = Array.from({ length: 8 }, (_, i) => `--trc-s${i + 1}`);
		await h.mount('BarChart', { series: 8, cats: 5, title: true });
		const classic = await toRgb(h, await tokens(h, S));
		await h.trussTheme('architectural');
		for (const mode of ['light', 'dark'] as const) {
			await h.theme(mode);
			const pal = await toRgb(h, await tokens(h, S));
			const [surface] = await toRgb(h, await tokens(h, ['--tr-surface']));
			if (mode === 'light') for (let i = 2; i < 8; i++) expect(pal[i], `s${i + 1} follows the theme`).not.toEqual(classic[i]);
			for (const [i, c] of pal.entries()) expect(contrast(c, surface), `${mode} s${i + 1}`).toBeGreaterThanOrEqual(3);
			for (let i = 1; i < 8; i++) expect(dE(pal[i - 1], pal[i]), `${mode} s${i}/s${i + 1}`).toBeGreaterThanOrEqual(15);
			// the ramps: sequential monotone in lightness, low end nearest the surface
			const seq = (await toRgb(h, await tokens(h, Array.from({ length: 7 }, (_, i) => `--trc-seq-${i + 1}`)))).map((c) => oklab(c)[0]);
			for (let i = 1; i < 7; i++) expect(mode === 'light' ? seq[i] < seq[i - 1] : seq[i] > seq[i - 1], `${mode} seq ${i}`).toBe(true);
		}
	});

	test('no hex blocks: the canvas-read tokens are the oklch values, the same under data-theme="dark" and the OS dark preference (Architectural, Tactile)', async ({ h }) => {
		const names = ['--tr-surface', '--tr-on-surface', '--tr-outline', '--tr-primary', '--tr-danger', '--trc-s1', '--trc-s8', '--trc-seq-1', '--trc-div-7', '--tr-syntax-number'];
		for (const theme of ['architectural', 'tactile']) {
			const file = readFileSync(`src/lib/themes/${theme}.css`, 'utf8');
			expect(file, theme).not.toContain("[data-theme='dark']");
			expect(file, theme).not.toContain('prefers-color-scheme');
			await h.trussTheme(theme);
			await h.mount('BarChart', { series: 1, cats: 5 });
			const light = await toRgb(h, await tokens(h, names));
			await h.theme('dark');
			const forced = await toRgb(h, await tokens(h, names));
			await h.theme('system');
			await h.page.emulateMedia({ colorScheme: 'dark' });
			const os = await toRgb(h, await tokens(h, names));
			await h.page.emulateMedia({ colorScheme: 'light' });
			await h.theme('light');
			expect(os, theme).toEqual(forced);
			for (const [i, n] of names.entries()) expect(forced[i], `${theme} ${n}`).not.toEqual(light[i]);
		}
	});
});
