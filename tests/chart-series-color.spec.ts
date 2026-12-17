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
