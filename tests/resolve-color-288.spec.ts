import { test, expect, type Harness } from './fixtures';
import { mountMap, styleOf, MAP } from './map-helpers';

/**
 * #288 the shared colour reader (src/lib/resolve-color.ts) and the canvas / parsed-colour consumers built on it: DensityChart, the Map
 * and the code editors' palette. A token may be written as a hex fallback, as oklch(), or as light-dark() (any colour syntax): the
 * readers resolve it through the browser at the element that draws, so a data-truss-theme subtree reaches them in both schemes.
 * Expected values are computed independently here (the probe's `color`, painted on a canvas), not by the reader under test.
 */

/** A colour expression → `#rrggbb` as the page resolves it at `#stage` (the token-contrast spec's method). */
const hexAt = (h: Harness, expr: string) =>
	h.stage.evaluate((stage, e) => {
		const probe = document.createElement('i');
		stage.append(probe);
		probe.style.color = e;
		const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
		ctx.fillStyle = getComputedStyle(probe).color;
		ctx.fillRect(0, 0, 1, 1);
		probe.remove();
		return '#' + [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('');
	}, expr);

/** Sets attributes on the stage. `data-theme` on a subtree also sets its color-scheme first (tokens.css only does that on <html>). */
const onStage = (h: Harness, attrs: Record<string, string | null>) =>
	h.stage.evaluate((el, a) => {
		for (const [k, v] of Object.entries(a)) {
			if (k === 'data-theme') el.style.colorScheme = v ?? '';
			if (v == null) el.removeAttribute(k);
			else el.setAttribute(k, v);
		}
	}, attrs);

test.describe('resolve-color', () => {
	// the cases start from a light OS whatever the run's scheme (TRUSS_SCHEME)
	test.beforeEach(async ({ h }) => { await h.trussTheme(null); await h.page.emulateMedia({ colorScheme: 'light' }); });
	test.afterEach(async ({ h }) => { await h.page.emulateMedia({ colorScheme: 'light' }); });

	test('hex and rgb() parse without the DOM; formatRgb gives #hex when opaque and rgba() when not', async ({ h }) => {
		expect(await h.lib('resolveColor.parseRgb', '#ABC')).toEqual([170, 187, 204, 1]);
		expect(await h.lib('resolveColor.parseRgb', '#11223380')).toEqual([17, 34, 51, 128 / 255]);
		expect(await h.lib('resolveColor.parseRgb', ' rgb(1 2 3 / 50%) ')).toEqual([1, 2, 3, 0.5]);
		expect(await h.lib('resolveColor.parseRgb', 'rgba(300, -2, 3, 0.25)')).toEqual([255, 0, 3, 0.25]);
		expect(await h.lib('resolveColor.parseRgb', 'oklch(0.5 0.1 20)')).toBeNull();
		expect(await h.lib('resolveColor.formatRgb', [199, 0, 124, 1])).toBe('#c7007c');
		expect(await h.lib('resolveColor.formatRgb', [1, 2, 3, 0.4567])).toBe('rgba(1, 2, 3, 0.457)');
		// the hex fallbacks a theme may still write come back unchanged (normalised)
		expect(await h.lib('resolveColor.resolveColor', '#C7007C')).toBe('#c7007c');
		expect(await h.lib('resolveColor.resolveColor', 'rgb(18 12 19)')).toBe('#120c13');
	});

	test('oklch(), color-mix() and named colours resolve to sRGB; empty and invalid values are null', async ({ h }) => {
		await h.mount('Text', {});
		expect(await h.lib('resolveColor.resolveColor', 'oklch(0.544 0.225 352.6)')).toBe('#c7007c');
		expect(await h.lib('resolveColor.resolveColor', 'oklch(0.166 0.017 321.5)')).toBe('#120c13');
		expect(await h.lib('resolveColor.resolveColor', 'rebeccapurple')).toBe('#663399');
		expect(await h.lib('resolveColor.resolveColor', 'color-mix(in srgb, #ff0000 50%, transparent)')).toMatch(/^rgba\(255, 0, 0, 0\.5\d*\)$/);
		expect(await h.lib('resolveColor.resolveColors', ['', '  ', 'not-a-colour', '#000'])).toEqual([null, null, null, '#000000']);
	});

	test('light-dark() follows the colour scheme where it is resolved, in both schemes, on <html> and on a subtree', async ({ h }) => {
		await h.mount('Text', {});
		const at = (scheme: string | null) =>
			h.stage.evaluate((stage, s) => {
				const box = document.createElement('div');
				if (s) box.style.colorScheme = s;
				stage.append(box);
				const R = (window as any).__h.lib.resolveColor;
				const out = R.resolveColor('light-dark(oklch(0.544 0.225 352.6), oklch(0.719 0.19 351.8))', box);
				box.remove();
				return out;
			}, scheme);
		expect(await at('light')).toBe('#c7007c');
		expect(await at('dark')).toBe('#f969b1');
		await h.theme('dark');
		expect(await at(null)).toBe('#f969b1');
		await h.theme('light');
		expect(await at(null)).toBe('#c7007c');
		// the OS scheme, with no data-theme
		await h.theme('system');
		await h.page.emulateMedia({ colorScheme: 'dark' });
		expect(await at(null)).toBe('#f969b1');
	});

	test('readColorTokens reads a theme subtree (light-dark() tokens), leaves out undefined tokens, and works from a canvas', async ({ h }) => {
		await h.mount('Text', {});
		await onStage(h, { 'data-truss-theme': 'expressive' });
		const read = (scheme: 'light' | 'dark') =>
			h.stage.evaluate((stage, s) => {
				stage.style.colorScheme = s;
				const c = document.createElement('canvas');
				stage.append(c);
				const out = (window as any).__h.lib.resolveColor.readColorTokens(c, ['--tr-primary', '--tr-surface', '--trc-s2', '--tr-no-such-token', '--tr-radius-sm']);
				c.remove();
				return out;
			}, scheme);
		expect(await read('light')).toEqual({ '--tr-primary': await hexAt(h, 'var(--tr-primary)'), '--tr-surface': '#fdf9fc', '--trc-s2': '#b46d10' });
		const dark = await read('dark');
		expect(dark).toEqual({ '--tr-primary': await hexAt(h, 'var(--tr-primary)'), '--tr-surface': '#120c13', '--trc-s2': '#c9842c' });
		expect(dark['--tr-primary']).not.toBe('#c7007c');
		await onStage(h, { 'data-truss-theme': null, 'data-theme': null });
	});

	test('onThemeChange: data-theme / data-truss-theme on any ancestor, a class on <html>, and the OS scheme; stop disconnects', async ({ h }) => {
		await h.mount('Text', {});
		const calls = () => h.page.evaluate(() => (window as any).__calls as number);
		await h.stage.evaluate((stage) => {
			(window as any).__calls = 0;
			const leaf = document.createElement('span');
			stage.append(leaf);
			(window as any).__stop = (window as any).__h.lib.resolveColor.onThemeChange(leaf, () => (window as any).__calls++);
		});
		await onStage(h, { 'data-truss-theme': 'expressive' });
		await expect.poll(calls).toBe(1);
		await onStage(h, { 'data-theme': 'dark' });
		await expect.poll(calls).toBe(2);
		await onStage(h, { 'data-density': 'compact' }); // not a colour change
		await h.page.evaluate(() => document.documentElement.classList.add('x-theme'));
		await expect.poll(calls).toBe(3);
		await h.page.emulateMedia({ colorScheme: 'dark' });
		await expect.poll(calls).toBe(4);
		await h.page.evaluate(() => { (window as any).__stop(); document.documentElement.classList.remove('x-theme'); });
		await onStage(h, { 'data-truss-theme': null, 'data-theme': null, 'data-density': null });
		await h.settle(50);
		expect(await calls()).toBe(4);
	});
});

test.describe('canvas and parsed-colour readers under an oklch() / light-dark() theme subtree', () => {
	test.beforeEach(async ({ h }) => { await h.trussTheme(null); await h.page.emulateMedia({ colorScheme: 'light' }); });
	test.afterEach(async ({ h }) => { await onStage(h, { 'data-truss-theme': null, 'data-theme': null }); });

	test('DensityChart: markers use the theme series colour and the heatmap ramp its sequential tokens, light and dark', async ({ h }) => {
		await h.mount('DensityChart', { points: 3, typed: true, groups: 0, axisLabels: false, title: false });
		await expect(h.stage.locator('canvas')).toHaveAttribute('data-mode', 'markers');
		/** whether some marker pixel is (close to) the expected colour */
		const has = (hex: string) =>
			h.stage.locator('canvas').evaluate((c: HTMLCanvasElement, x: string) => {
				const want = [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16));
				const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
				for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 150 && want.every((v, k) => Math.abs(d[i + k] - v) <= 3)) return true;
				return false;
			}, hex);
		await onStage(h, { 'data-truss-theme': 'expressive' });
		const light = await hexAt(h, 'var(--trc-s1)');
		await expect.poll(() => has(light)).toBe(true);
		await onStage(h, { 'data-theme': 'dark' });
		const dark = await hexAt(h, 'var(--trc-s1)');
		expect(dark).not.toBe(light);
		await expect.poll(() => has(dark)).toBe(true);

		await h.mount('DensityChart', { points: 30000, typed: true, groups: 0, axisLabels: false, title: false }, { props: { ramp: [] }, bind: ['ramp'] });
		await onStage(h, { 'data-truss-theme': 'expressive', 'data-theme': 'light' });
		const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',')})`;
		await expect.poll(async () => ((await h.val('ramp')) as string[])[0]).toBe(rgb(await hexAt(h, 'var(--trc-seq-1)')));
		await onStage(h, { 'data-theme': 'dark' });
		await expect.poll(async () => ((await h.val('ramp')) as string[])[0]).toBe(rgb(await hexAt(h, 'var(--trc-seq-1)')));
	});

	test('Map: reads the tokens of its own subtree, and restyles when that subtree switches scheme', async ({ h }) => {
		const geojson = { type: 'FeatureCollection', features: [{ type: 'Feature', id: 'a', properties: { kind: 'x' }, geometry: { type: 'Point', coordinates: [12, 10] } }] };
		await mountMap(h, { geojson, style: { color: { by: 'kind' } } });
		const classic = (await styleOf(h, 'a'))!.fill;
		expect(classic).toBe('#2a78d6');
		await onStage(h, { 'data-truss-theme': 'expressive' });
		await expect.poll(async () => (await styleOf(h, 'a'))!.fill).toBe(await hexAt(h, 'var(--trc-s1)'));
		await onStage(h, { 'data-theme': 'dark' });
		const dark = await hexAt(h, 'var(--trc-s1)');
		await expect.poll(async () => (await styleOf(h, 'a'))!.fill).toBe(dark);
		await onStage(h, { 'data-truss-theme': null, 'data-theme': null });
		await expect.poll(async () => (await styleOf(h, 'a'))!.fill).toBe(classic);
		void MAP;
	});

	test('code editors: the palette is built from the theme tokens (oklch(), light-dark()) instead of the fallbacks', async ({ h }) => {
		await h.mount('Text', {});
		const palette = () => h.stage.evaluate((el) => { const t = (window as any).__h.lib.codeTheme.readTheme(el); return { bg: t.palette.bg, fg: t.palette.fg }; });
		const classic = await palette();
		await onStage(h, { 'data-truss-theme': 'expressive' });
		expect(await palette()).toEqual({ bg: '#fdf9fc', fg: '#1f1820' });
		await onStage(h, { 'data-theme': 'dark' });
		expect(await palette()).toEqual({ bg: '#120c13', fg: '#f3eef4' });
		await onStage(h, { 'data-truss-theme': null, 'data-theme': null });
		expect(await palette()).toEqual(classic);
	});
});
