import { test, expect, type Harness } from './fixtures';
import { wanted } from './helpers';

// #241: onselect on BarChart, LineChart, ScatterChart, DonutChart and Histogram

const ON = { onselect: '(ev) => (d) => ev("select", d)' };
const cursor = (h: Harness, sel: string) => h.stage.locator(sel).first().evaluate((el) => getComputedStyle(el).cursor);
/** Click the ring of slice `i` (of `n` sums given) at its middle angle: the path's own centre is the hole. */
const ring = async (h: Harness, vals: number[], i: number) => {
	const b = (await h.stage.locator('svg[role=img]').boundingBox())!;
	const tot = vals.reduce((a, v) => a + v, 0);
	const a = -Math.PI / 2 + ((vals.slice(0, i).reduce((p, v) => p + v, 0) + vals[i] / 2) / tot) * Math.PI * 2;
	await h.page.mouse.click(b.x + 100 + 80 * Math.cos(a), b.y + 100 + 80 * Math.sin(a));
};
const picks = async (h: Harness) => (await h.events('select')).map((e) => e.args[0] as Record<string, unknown>);

if (wanted('BarChart'))
	test.describe('BarChart · onselect', () => {
		const combo = { stacked: false, horizontal: false, showValues: false, series: 3, negatives: false, cats: 5, title: false };
		const props = { categories: ['A', 'B', 'C'], series: [{ name: 'One', values: [1, 2, 3] }, { name: 'Two', values: [4, null, 6] }] };
		test('click and Enter/Space report the bar; the tooltip and focus still work', async ({ h }) => {
			await h.mount('BarChart', combo, { props, fns: ON });
			const bar = h.stage.locator('path.bar[data-cat="B"][data-series="One"]');
			await expect(bar).toHaveAttribute('role', 'button');
			expect(await cursor(h, 'path.bar')).toBe('pointer');
			await bar.click();
			await expect(h.stage.locator('.tip')).toContainText('One');
			await bar.focus();
			await bar.press('Enter');
			await bar.press(' ');
			await bar.press('Tab');
			const got = await picks(h);
			expect(got).toHaveLength(3);
			expect(got[0]).toEqual({ index: 1, category: 'B', series: 'One', value: 2 });
			expect(got[2]).toEqual(got[0]);
		});
		test('stacked bars report raw values; without onselect nothing changes', async ({ h }) => {
			await h.mount('BarChart', { ...combo, stacked: 'percent' }, { props, fns: ON });
			await h.stage.locator('path.bar[data-cat="C"][data-series="Two"]').click();
			expect((await picks(h))[0]).toEqual({ index: 2, category: 'C', series: 'Two', value: 6 });
			await h.mount('BarChart', combo, { props });
			const bar = h.stage.locator('path.bar').first();
			await expect(bar).toHaveAttribute('role', 'img');
			expect(await cursor(h, 'path.bar')).not.toBe('pointer');
			await bar.click();
			await bar.focus();
			await bar.press('Enter');
			expect(await h.events('select')).toHaveLength(0);
			await h.stage.getByRole('button', { name: 'Table' }).click();
			await expect(h.stage.locator('button.act')).toHaveCount(0);
		});
		test('the table cells activate the same callback', async ({ h }) => {
			await h.mount('BarChart', combo, { props, fns: ON });
			await h.stage.getByRole('button', { name: 'Table' }).click();
			await expect(h.stage.locator('button.act')).toHaveCount(5);
			await h.stage.locator('tbody tr').nth(2).locator('button.act').nth(1).click();
			expect((await picks(h))[0]).toEqual({ index: 2, category: 'C', series: 'Two', value: 6 });
		});
	});

if (wanted('LineChart'))
	test.describe('LineChart · onselect', () => {
		const combo = { nulls: false, dates: false, zeroBaseline: false, directLabels: false, title: false, subtitle: false, series: 1, area: false, stacked: false };
		const series = [{ name: 'Low', values: [10, 11, 12, 13, 14] }, { name: 'High', values: [100, 110, null, 130, 140] }];
		const props = { x: [1, 2, 3, 4, 5], series };
		test('click reports the nearest x and the series nearest the pointer', async ({ h }) => {
			await h.mount('LineChart', combo, { props, fns: ON });
			expect(await cursor(h, 'svg[role=group]')).toBe('pointer');
			const b = (await h.stage.locator('svg[role=group]').boundingBox())!;
			await h.page.mouse.move(b.x + b.width - 20, b.y + 30);
			const dots = await h.stage.locator('circle.dot').evaluateAll((els) => els.map((e) => +e.getAttribute('cy')!));
			await h.page.mouse.click(b.x + b.width - 20, b.y + dots[1]);
			await h.page.mouse.click(b.x + b.width - 20, b.y + dots[0]);
			const got = await picks(h);
			expect(got[0]).toEqual({ index: 4, x: 5, series: 'High', value: 140 });
			expect(got[1]).toEqual({ index: 4, x: 5, series: 'Low', value: 14 });
		});
		test('Enter and Space report the first visible series at the keyboard position', async ({ h }) => {
			await h.mount('LineChart', combo, { props, fns: ON });
			const svg = h.stage.locator('svg[role=group]');
			await svg.focus();
			await svg.press('Enter'); // nothing focused yet
			await svg.press('ArrowRight');
			await svg.press('ArrowRight');
			await svg.press('ArrowRight');
			await svg.press('Enter');
			await h.stage.getByRole('button', { name: 'Low' }).click(); // hide the first series
			await svg.focus();
			await svg.press('ArrowRight'); // from nothing: the first position
			await svg.press(' ');
			await expect(h.stage.locator('.tip')).toBeVisible();
			const got = await picks(h);
			expect(got).toEqual([{ index: 2, x: 3, series: 'Low', value: 12 }, { index: 0, x: 1, series: 'High', value: 100 }]);
		});
		test('Dates come back as Dates, an empty column reports nothing, area works, and without onselect nothing fires', async ({ h }) => {
			const d = [1, 2, 3].map((i) => new Date(Date.UTC(2026, 0, i)).toISOString());
			await h.mount('LineChart', { ...combo, dates: true, area: true }, { props: { x: d.map((s) => new Date(s)), series: [{ name: 'S', values: [1, null, 3] }] }, fns: ON });
			const svg = h.stage.locator('svg[role=group]');
			await svg.focus();
			await svg.press('ArrowRight');
			await svg.press('ArrowRight'); // null column
			await svg.press('Enter');
			expect(await picks(h)).toHaveLength(0);
			await svg.press('ArrowRight');
			await svg.press('Enter');
			const got = (await picks(h))[0];
			expect(got.index).toBe(2);
			expect(new Date(got.x as string).toISOString()).toBe(d[2]);
			expect(got.value).toBe(3);
			await h.mount('LineChart', combo, { props });
			expect(await cursor(h, 'svg[role=group]')).not.toBe('pointer');
			await h.stage.locator('svg[role=group]').click();
			await h.stage.locator('svg[role=group]').press('ArrowRight');
			await h.stage.locator('svg[role=group]').press('Enter');
			expect(await h.events('select')).toHaveLength(0);
		});
		test('a click on a column where every series is missing reports nothing', async ({ h }) => {
			await h.mount('LineChart', combo, { props: { x: [1, 2], series: [{ name: 'S', values: [1, null] }] }, fns: ON });
			const b = (await h.stage.locator('svg[role=group]').boundingBox())!;
			await h.page.mouse.click(b.x + b.width - 20, b.y + 40);
			expect(await picks(h)).toHaveLength(0);
		});
		test('log x indexes the original x; stacked area clicks use the stack position; table cells activate', async ({ h }) => {
			await h.mount('LineChart', { ...combo, area: true, stacked: true }, { props: { x: [0, 1, 10, 100], xScale: 'log', series: [{ name: 'A', values: [5, 6, 7, 8] }, { name: 'B', values: [1, 2, 3, 4] }] }, fns: ON });
			const svg = h.stage.locator('svg[role=group]');
			await svg.focus();
			await svg.press('ArrowRight');
			await svg.press('Enter');
			expect((await picks(h))[0]).toEqual({ index: 1, x: 1, series: 'A', value: 6 });
			await h.stage.getByRole('button', { name: 'Table' }).click();
			await expect(h.stage.locator('button.act')).toHaveCount(6);
			await h.stage.locator('tbody tr').nth(2).locator('button.act').nth(1).click();
			expect((await picks(h))[1]).toEqual({ index: 3, x: 100, series: 'B', value: 4 });
		});
		test('the table has no buttons for missing values', async ({ h }) => {
			await h.mount('LineChart', combo, { props, fns: ON });
			await h.stage.getByRole('button', { name: 'Table' }).click();
			await expect(h.stage.locator('button.act')).toHaveCount(9);
		});
	});

if (wanted('ScatterChart'))
	test.describe('ScatterChart · onselect', () => {
		const combo = { points: 1, groups: 0, size: false, labels: false, axisLabels: false, title: false };
		const points = [{ x: 5, y: 50, group: 'g', label: 'Mid' }, { x: 1, y: 10, label: 'Low' }, { x: 9, y: 90 }];
		test('Enter and Space report the point with its group; click reports the nearest', async ({ h }) => {
			await h.mount('ScatterChart', combo, { props: { points }, fns: ON });
			expect(await cursor(h, 'svg[role=group]')).toBe('pointer');
			const svg = h.stage.locator('svg[role=group]');
			await svg.focus();
			await svg.press('Enter'); // no point focused yet
			await svg.press('ArrowRight');
			await svg.press('ArrowRight');
			await svg.press('Enter');
			await svg.press(' ');
			const c = (await h.stage.locator('circle.pt').nth(1).boundingBox())!;
			await h.page.mouse.click(c.x + c.width / 2, c.y + c.height / 2);
			await h.page.mouse.click(5, 5); // far from every point
			const got = await picks(h);
			expect(got).toEqual([
				{ index: 0, x: 5, y: 50, value: 50, group: 'g', label: 'Mid' },
				{ index: 0, x: 5, y: 50, value: 50, group: 'g', label: 'Mid' },
				{ index: 0, x: 5, y: 50, value: 50, group: 'g', label: 'Mid' }
			]);
		});
		test('index points into the original array; table rows activate; without onselect nothing changes', async ({ h }) => {
			await h.mount('ScatterChart', combo, { props: { points: [{ x: -1, y: 1 }, ...points], xScale: 'log' }, fns: ON });
			await h.stage.getByRole('button', { name: 'Table' }).click();
			await expect(h.stage.locator('button.act')).toHaveCount(3);
			await h.stage.locator('button.act').nth(2).click();
			expect((await picks(h))[0]).toEqual({ index: 3, x: 9, y: 90, value: 90 });
			await h.mount('ScatterChart', combo, { props: { points } });
			expect(await cursor(h, 'svg[role=group]')).not.toBe('pointer');
			const svg = h.stage.locator('svg[role=group]');
			await svg.focus();
			await svg.press('ArrowRight');
			await svg.press('Enter');
			await svg.click();
			expect(await h.events('select')).toHaveLength(0);
			await h.stage.getByRole('button', { name: 'Table' }).click();
			await expect(h.stage.locator('button.act')).toHaveCount(0);
		});
	});

if (wanted('DonutChart'))
	test.describe('DonutChart · onselect', () => {
		const combo = { slices: 3, centerLabel: false, format: false, title: false, size: 200 };
		const slices = [{ name: 'Alpha', value: 10 }, { name: 'Beta', value: 30 }];
		test('click and Enter/Space report the slice', async ({ h }) => {
			await h.mount('DonutChart', combo, { props: { slices }, fns: ON });
			const s = h.stage.locator('path.slice').nth(1);
			await expect(s).toHaveAttribute('role', 'button');
			expect(await cursor(h, 'path.slice')).toBe('pointer');
			await ring(h, [10, 30], 1);
			await s.focus();
			await s.press('Enter');
			await s.press(' ');
			await s.press('Tab');
			const got = await picks(h);
			expect(got).toHaveLength(3);
			expect(got[0]).toEqual({ index: 1, category: 'Beta', value: 30 });
		});
		test('the folded Other slice, table rows, and no onselect', async ({ h }) => {
			const many = Array.from({ length: 10 }, (_, i) => ({ name: `S${i}`, value: i + 1 }));
			await h.mount('DonutChart', combo, { props: { slices: many }, fns: ON });
			await ring(h, many.map((q) => q.value).slice(0, 7).concat(8 + 9 + 10), 7);
			expect((await picks(h))[0]).toEqual({ index: 7, category: 'Other', value: 8 + 9 + 10 });
			await h.stage.getByRole('button', { name: 'Table' }).click();
			await h.stage.locator('button.act').nth(2).click();
			expect((await picks(h))[1]).toEqual({ index: 2, category: 'S2', value: 3 });
			await h.mount('DonutChart', combo, { props: { slices } });
			const s = h.stage.locator('path.slice').first();
			await expect(s).toHaveAttribute('role', 'img');
			expect(await cursor(h, 'path.slice')).not.toBe('pointer');
			await ring(h, [10, 30], 0);
			await s.focus();
			await s.press('Enter');
			expect(await h.events('select')).toHaveLength(0);
			await h.stage.getByRole('button', { name: 'Table' }).click();
			await expect(h.stage.locator('button.act')).toHaveCount(0);
		});
	});

if (wanted('Histogram'))
	test.describe('Histogram · onselect', () => {
		const combo = { bins: 'auto', domain: false, data: 'many', title: false, range: false };
		const props = { values: Array.from({ length: 100 }, (_, i) => i), domain: [0, 100], bins: 10 };
		test('a click reports the bin range and still clears the brush; a drag only brushes', async ({ h }) => {
			await h.mount('Histogram', combo, { props: { ...props, range: [20, 40] }, fns: ON, bind: ['range'] });
			expect(await cursor(h, 'rect.hit')).toBe('pointer');
			const b = (await h.stage.locator('rect.hit').boundingBox())!;
			await h.page.mouse.click(b.x + b.width * 0.35, b.y + 30);
			expect(await h.val('range')).toBeNull();
			const got = await picks(h);
			expect(got).toEqual([{ index: 3, x: 30, x0: 30, x1: 40, value: 10 }]);
			await h.page.mouse.move(b.x + b.width * 0.2, b.y + 30);
			await h.page.mouse.down();
			await h.page.mouse.move(b.x + b.width * 0.6, b.y + 30, { steps: 4 });
			await h.page.mouse.up();
			expect(await h.val('range')).not.toBeNull();
			expect(await picks(h)).toHaveLength(1);
		});
		test('Enter reports the bin and brushes it; Space reports without brushing', async ({ h }) => {
			await h.mount('Histogram', combo, { props, fns: ON, bind: ['range'] });
			const svg = h.stage.locator('svg[role=group]');
			await svg.focus();
			await svg.press(' '); // no bin yet
			await svg.press('ArrowRight');
			await svg.press('ArrowRight');
			await svg.press(' ');
			expect(await h.val('range')).toBeNull();
			await svg.press('Enter');
			expect(await h.val('range')).toEqual([10, 20]);
			expect(await picks(h)).toEqual([{ index: 1, x: 10, x0: 10, x1: 20, value: 10 }, { index: 1, x: 10, x0: 10, x1: 20, value: 10 }]);
			await svg.press('ArrowRight');
			await svg.press('Shift+Enter');
			expect(await h.val('range')).toEqual([10, 30]);
		});
		test('table ranges activate; without onselect the cursor and keys are unchanged', async ({ h }) => {
			await h.mount('Histogram', combo, { props, fns: ON });
			await h.stage.getByRole('button', { name: 'Table' }).click();
			await expect(h.stage.locator('button.act')).toHaveCount(10);
			await h.stage.locator('button.act').nth(4).click();
			expect(await picks(h)).toEqual([{ index: 4, x: 40, x0: 40, x1: 50, value: 10 }]);
			await h.mount('Histogram', combo, { props, bind: ['range'] });
			expect(await cursor(h, 'rect.hit')).toBe('crosshair');
			const svg = h.stage.locator('svg[role=group]');
			await svg.focus();
			await svg.press('ArrowRight');
			await svg.press(' ');
			await svg.press('Enter');
			expect(await h.val('range')).toEqual([0, 10]);
			expect(await h.events('select')).toHaveLength(0);
			await h.stage.getByRole('button', { name: 'Table' }).click();
			await expect(h.stage.locator('button.act')).toHaveCount(0);
		});
	});
