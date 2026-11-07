import { test, expect } from './fixtures';
import { wanted } from './helpers';

const barCombo = { stacked: false, horizontal: false, showValues: false, series: 1, negatives: false, cats: 3, title: false };
const categories = ['Q1', 'Q2', 'Q3'];
const series = [{ name: 'Revenue', values: [10, 20, 30] }];

// ───────────────────────────── BarChart
if (wanted('BarChart'))
	test.describe('BarChart · reference lines and per-bar details', () => {
		test('a labelled reference line is drawn across a vertical chart and extends the value domain', async ({ h }) => {
			await h.mount('BarChart', barCombo, { props: { categories, series, reference: { value: 80, label: 'Target' } } });
			const line = h.stage.locator('line.ref');
			await expect(line).toHaveCount(1);
			await expect(h.stage.locator('text.ref-label')).toHaveText('Target · 80');
			// horizontal line, above the tallest bar (30)
			const y1 = Number(await line.getAttribute('y1'));
			expect(await line.getAttribute('y2')).toBe(String(y1));
			const barTop = await h.stage.locator('path.bar[data-cat=Q3]').evaluate((p) => (p as SVGPathElement).getBBox().y);
			expect(y1).toBeLessThan(barTop);
			// the axis grew to include 80
			await expect(h.stage.locator('text.tick', { hasText: /^80$/ })).toHaveCount(1);
		});

		test('several references, one unlabelled; horizontal bars get vertical lines', async ({ h }) => {
			await h.mount('BarChart', { ...barCombo, horizontal: true }, { props: { categories, series, reference: [{ value: 25, label: 'Goal' }, { value: -5 }] } });
			const lines = h.stage.locator('line.ref');
			await expect(lines).toHaveCount(2);
			const x1 = Number(await lines.first().getAttribute('x1'));
			expect(await lines.first().getAttribute('x2')).toBe(String(x1));
			await expect(h.stage.locator('text.ref-label').nth(0)).toHaveText('Goal · 25');
			await expect(h.stage.locator('text.ref-label').nth(1)).toHaveText('-5');
		});

		test('references on a 100% stacked chart are labelled in percent', async ({ h }) => {
			await h.mount('BarChart', { ...barCombo, stacked: 'percent', series: 2 }, { props: { categories, series: [{ name: 'A', values: [1, 2, 3] }, { name: 'B', values: [3, 2, 1] }], reference: { value: 50, label: 'Half' } } });
			await expect(h.stage.locator('text.ref-label')).toHaveText('Half · 50%');
		});

		test('no reference means no reference lines', async ({ h }) => {
			await h.mount('BarChart', barCombo, { props: { categories, series } });
			await expect(h.stage.locator('line.ref')).toHaveCount(0);
		});

		test('details appear in the tooltip and as a table column; references are listed in the table', async ({ h }) => {
			await h.mount('BarChart', barCombo, { props: { categories, series, details: ['Launch quarter', 'Steady growth'], reference: [{ value: 25, label: 'Plan' }, { value: 5 }] } });
			await h.stage.locator('path.bar[data-cat=Q2]').focus();
			await expect(h.stage.locator('.tip .detail')).toHaveText('Steady growth');
			await h.stage.locator('path.bar[data-cat=Q3]').focus(); // no detail given for Q3
			await expect(h.stage.locator('.tip .head')).toHaveText('Q3');
			await expect(h.stage.locator('.tip .detail')).toHaveCount(0);

			await h.stage.getByRole('button', { name: 'Table' }).click();
			await expect(h.stage.locator('thead th').last()).toHaveText('Details');
			await expect(h.stage.locator('tbody tr').first().locator('td').last()).toHaveText('Launch quarter');
			await expect(h.stage.locator('tbody tr').nth(2).locator('td').last()).toHaveText('');
			await expect(h.stage.locator('tfoot tr')).toHaveCount(2);
			await expect(h.stage.locator('tfoot tr').nth(0)).toContainText('Plan');
			await expect(h.stage.locator('tfoot tr').nth(1)).toContainText('Reference');
		});

		test('without details there is no Details column or detail row', async ({ h }) => {
			await h.mount('BarChart', barCombo, { props: { categories, series } });
			await h.stage.locator('path.bar').first().focus();
			await expect(h.stage.locator('.tip .detail')).toHaveCount(0);
			await h.stage.getByRole('button', { name: 'Table' }).click();
			await expect(h.stage.locator('thead th')).toHaveCount(2);
			await expect(h.stage.locator('tfoot')).toHaveCount(0);
		});
	});
