import { test, expect, type Harness } from './fixtures';
import { wanted } from './helpers';

// #388: without charts.css every series was drawn in black. The charts now read each palette token with its built-in value as the fallback,
// so a token set by anyone, at any place and in any cascade layer, is what is drawn. The demo app's root layout imports charts.css, so
// these tests take it out again.

const BAR = { stacked: false, horizontal: false, showValues: false, series: 2, negatives: false, cats: 5, title: false, labels: false };
const LIGHT = ['rgb(42, 120, 214)', 'rgb(235, 104, 52)'], DARK = ['rgb(57, 135, 229)', 'rgb(217, 89, 38)'];
const bars = (h: Harness) => h.stage.locator('path.bar').evaluateAll((els) => [...new Set(els.map((e) => getComputedStyle(e).fill))]);
/** The colours of a ColorScale's bar, as the browser resolved them. */
const ramp = (h: Harness) => h.stage.locator('[role="img"], .bar').evaluateAll((els) => els.flatMap((e) => [e, ...e.querySelectorAll('*')]).map((e) => getComputedStyle(e).backgroundImage).find((b) => b.startsWith('linear-gradient')));
const style = (h: Harness, css: string) => h.page.evaluate((t) => document.head.insertAdjacentHTML('afterbegin', `<style id="t388">${t}</style>`), css);
const scheme = (h: Harness, t: 'light' | 'dark') => h.page.evaluate((x) => document.documentElement.setAttribute('data-theme', x), t);
/** The distinct opaque colours DensityChart drew that are none of greys (its axes and text). */
const drawn = (h: Harness) => h.stage.locator('canvas').evaluate((c: HTMLCanvasElement) => {
	const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data, n = new Map<string, number>();
	for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) > 40) { const k = `${d[i]},${d[i + 1]},${d[i + 2]}`; n.set(k, (n.get(k) ?? 0) + 1); }
	return [...n].sort((a, b) => b[1] - a[1]).slice(0, 3).map((x) => x[0].split(',').map(Number));
});

if (wanted('BarChart'))
	test.describe('charts without charts.css', () => {
		test.beforeEach(async ({ h }) => {
			// the dev server injects one <style> per stylesheet
			const gone = await h.page.evaluate(() => {
				const own = [...document.styleSheets].filter((s) => /\/charts\.css$/.test((s.ownerNode as HTMLElement).getAttribute('data-vite-dev-id') ?? ''));
				for (const s of own) s.disabled = true;
				return own.length;
			});
			expect(gone).toBe(1);
			await h.trussTheme(null);
			await scheme(h, 'light');
		});
		test.afterEach(async ({ h }) => {
			await h.page.emulateMedia({ forcedColors: null, colorScheme: null });
			await h.trussTheme(null);
			await h.page.evaluate(() => {
				for (const s of document.styleSheets) s.disabled = false;
				document.documentElement.removeAttribute('data-theme');
				document.getElementById('t388')?.remove();
				document.getElementById('stage')!.removeAttribute('style');
			});
		});

		for (const theme of [null, 'classic', 'some-theme-of-the-app'])
			test(`the series and the ramps keep their colours, light and dark: ${theme ?? 'no theme'}`, async ({ h }) => {
				await h.page.evaluate((t) => { if (t) document.documentElement.setAttribute('data-truss-theme', t); }, theme);
				await h.mount('BarChart', BAR);
				await expect.poll(() => bars(h)).toEqual(LIGHT);
				await scheme(h, 'dark');
				await expect.poll(() => bars(h)).toEqual(DARK);
				// the OS preference, with nothing forced
				await h.page.evaluate(() => document.documentElement.removeAttribute('data-theme'));
				await h.page.emulateMedia({ colorScheme: 'dark' });
				await expect.poll(() => bars(h)).toEqual(DARK);
				await h.page.emulateMedia({ colorScheme: 'light' });
				await expect.poll(() => bars(h)).toEqual(LIGHT);
				await h.mount('ColorScale');
				expect(await ramp(h)).toContain('rgb(234, 243, 254)');
				expect(await ramp(h)).toContain('rgb(16, 66, 123)');
			});

		test('a shipped theme keeps its own palette', async ({ h }) => {
			await h.mount('BarChart', BAR);
			for (const theme of ['architectural', 'expressive', 'tactile']) {
				await h.trussTheme(theme);
				await expect.poll(async () => (await bars(h))[0], theme).not.toBe(LIGHT[0]);
				const want = await h.stage.evaluate((el) => { const p = el.appendChild(document.createElement('i')); p.style.color = 'var(--trc-s1)'; const c = getComputedStyle(p).color; p.remove(); return c; });
				expect((await bars(h))[0], theme).toBe(want);
			}
		});

		test('a token set anywhere is what is drawn: no specificity, a cascade layer declared first, a wrapper, inside a theme', async ({ h }) => {
			await style(h, '@layer app { :root { --trc-s1: rgb(4, 5, 6); --trc-seq-1: rgb(7, 8, 9); } }');
			await h.mount('BarChart', BAR);
			await expect.poll(() => bars(h)).toEqual(['rgb(4, 5, 6)', LIGHT[1]]);
			await h.mount('ColorScale');
			expect(await ramp(h)).toContain('rgb(7, 8, 9)');
			await h.page.evaluate(() => document.getElementById('t388')!.remove());
			await style(h, ':where(html) { --trc-s1: rgb(1, 2, 3); }');
			await h.mount('BarChart', BAR);
			await expect.poll(() => bars(h)).toEqual(['rgb(1, 2, 3)', LIGHT[1]]);
			await h.trussTheme('classic');
			await h.stage.evaluate((el: HTMLElement) => el.style.setProperty('--trc-s2', 'rgb(9, 9, 99)'));
			await expect.poll(() => bars(h)).toEqual([LIGHT[0], 'rgb(9, 9, 99)']); // the theme element resets --trc-s1, the wrapper is inside it
		});

		test('forced colours: the bars are still told apart, never black on black', async ({ h }) => {
			await h.page.emulateMedia({ forcedColors: 'active' });
			await h.mount('BarChart', BAR);
			const [a, b] = await bars(h);
			expect(a).not.toBe(b);
		});

		test('DensityChart draws each group in its own colour on the canvas, also in dark under a theme', async ({ h }) => {
			await h.page.evaluate(() => document.documentElement.setAttribute('data-truss-theme', 'classic'));
			for (const [t, want] of [['light', LIGHT], ['dark', DARK]] as const) {
				await scheme(h, t);
				await h.mount('DensityChart', { points: 500, typed: false, groups: 3, axisLabels: false, title: false, highlight: false, tooltip: false, labels: false });
				await h.settle(200);
				const top = await drawn(h);
				expect(top.length).toBe(3);
				// markers are drawn at 0.85 opacity over a transparent canvas, so the stored colour is the palette's within rounding
				for (const c of want) { const [r, g, b] = c.match(/\d+/g)!.map(Number); expect(top.some((x) => Math.abs(x[0] - r) < 4 && Math.abs(x[1] - g) < 4 && Math.abs(x[2] - b) < 4), `${t} ${c} in ${JSON.stringify(top)}`).toBe(true); }
			}
		});
	});
