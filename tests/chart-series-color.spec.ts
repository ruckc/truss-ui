import { test, expect } from './fixtures';
import { wanted } from './helpers';

// A custom colour on one series must reach every place that colour appears (mark, legend swatch,
// tooltip swatch), while a series without one keeps its fixed palette slot.
const CUSTOM = 'rgb(1, 2, 3)';

const base = { nulls: false, dates: false, zeroBaseline: false, directLabels: false, title: false, subtitle: false };

if (wanted('LineChart'))
	test.describe('LineChart · series colour override', () => {
		const x = Array.from({ length: 6 }, (_, i) => i);
		const series = [
			{ name: 'Grid', values: [3, 5, 4, 6, 5, 7], color: CUSTOM },
			{ name: 'Solar', values: [2, 3, 3, 4, 4, 5] }
		];

		test('line, legend swatch and tooltip swatch use the custom colour; the other series keeps its palette slot', async ({ h }) => {
			await h.mount('LineChart', { ...base, series: 2, area: false, stacked: false }, { props: { x, series } });
			const lines = h.stage.locator('path.line');
			await expect(lines.nth(0)).toHaveAttribute('stroke', CUSTOM);
			await expect(lines.nth(1)).toHaveAttribute('stroke', 'var(--trc-s2, light-dark(#eb6834, #d95926))');

			const keys = h.stage.locator('ul.legend .key');
			await expect(keys.nth(0)).toHaveAttribute('style', /background: rgb\(1, 2, 3\)/);
			await expect(keys.nth(1)).toHaveAttribute('style', /var\(--trc-s2, light-dark\(#eb6834, #d95926\)\)/);

			const svg = h.stage.locator('svg[role=group]');
			await svg.focus();
			await svg.press('ArrowRight');
			const tipKeys = h.stage.locator('.tip .line-key');
			await expect(tipKeys.nth(0)).toHaveAttribute('style', /background: rgb\(1, 2, 3\)/);
			await expect(tipKeys.nth(1)).toHaveAttribute('style', /var\(--trc-s2, light-dark\(#eb6834, #d95926\)\)/);
		});

		test('area fill uses the custom colour', async ({ h }) => {
			await h.mount('LineChart', { ...base, series: 2, area: true, stacked: false }, { props: { x, series } });
			const areas = h.stage.locator('path.area');
			await expect(areas.nth(0)).toHaveAttribute('fill', CUSTOM);
			await expect(areas.nth(1)).toHaveAttribute('fill', 'var(--trc-s2, light-dark(#eb6834, #d95926))');
		});
	});

if (wanted('BarChart'))
	test.describe('BarChart · series colour override', () => {
		const categories = ['Q1', 'Q2', 'Q3'];
		const series = [
			{ name: 'Grid', values: [3, 5, 4], color: CUSTOM },
			{ name: 'Solar', values: [2, 3, 3] }
		];

		test('bars, legend swatch and tooltip swatch use the custom colour; the other series keeps its palette slot', async ({ h }) => {
			await h.mount('BarChart', { ...base, series: 2, stacked: false, horizontal: false, showValues: false, negatives: false, cats: 3 }, { props: { categories, series } });
			await expect(h.stage.locator('path.bar[data-series=Grid]').first()).toHaveAttribute('fill', CUSTOM);
			await expect(h.stage.locator('path.bar[data-series=Solar]').first()).toHaveAttribute('fill', 'var(--trc-s2, light-dark(#eb6834, #d95926))');

			const keys = h.stage.locator('ul.legend .key');
			await expect(keys.nth(0)).toHaveAttribute('style', /background: rgb\(1, 2, 3\)/);
			await expect(keys.nth(1)).toHaveAttribute('style', /var\(--trc-s2, light-dark\(#eb6834, #d95926\)\)/);

			await h.stage.locator('path.bar[data-series=Grid]').first().focus();
			await expect(h.stage.locator('.tip .line-key')).toHaveAttribute('style', /background: rgb\(1, 2, 3\)/);
		});
	});

if (wanted('ScatterChart'))
	test.describe('ScatterChart · group colours', () => {
		test('each group is painted in its palette slot, from one rule per group rather than a colour on every point', async ({ h }) => {
			const points = [{ x: 1, y: 1, group: 'A' }, { x: 2, y: 2, group: 'B' }, { x: 3, y: 1, group: 'A' }, { x: 4, y: 3 }];
			await h.mount('ScatterChart', { points: 4, groups: 0 }, { props: { points } });
			const pts = h.stage.locator('circle.pt');
			await expect(pts).toHaveCount(4);
			expect(await pts.evaluateAll((els) => els.filter((e) => e.hasAttribute('fill')).length)).toBe(0);
			const fill = (i: number) => pts.nth(i).evaluate((e) => getComputedStyle(e).fill);
			const key = (i: number) => h.stage.locator('ul.legend .key').nth(i).evaluate((e) => getComputedStyle(e).backgroundColor);
			expect(await fill(0)).toBe(await key(0));
			expect(await fill(1)).toBe(await key(1));
			expect(await fill(2)).toBe(await key(0));
			expect(await fill(0)).not.toBe(await fill(1));
			// a point without a group takes the first slot
			expect(await fill(3)).toBe(await key(0));
			// a theme token still wins over the built-in value
			await h.stage.locator('svg[data-plot]').evaluate((e) => (e as SVGElement).style.setProperty('--trc-s2', 'rgb(1, 2, 3)'));
			expect(await fill(1)).toBe('rgb(1, 2, 3)');
		});
	});
