import { test, expect, type Harness } from './fixtures';
import { extentOf, mergeExtent } from '../packages/charts/src/lib/density';
import { wanted } from './helpers';

const D = { points: 30000, typed: true, groups: 0, axisLabels: false, title: false };
// the highlights span -1000..1000 on both axes, so they also fix the home view: (0, 0) sits in the middle of the plot,
// with the whole data cloud (x 20..110, y 30..80) a few px away inside the busiest heatmap cells
const HL = { xs: [-1000, 0, 1000], ys: [-1000, 0, 1000], labels: ['Alpha', 'Bravo', 'Charlie'], name: 'Incidents' };
const canvas = (h: Harness) => h.stage.locator('canvas');
const frame = (h: Harness) => h.stage.locator('.dc');
const mode = (h: Harness, m: string) => expect(canvas(h)).toHaveAttribute('data-mode', m);
const mountHl = (h: Harness, props: Record<string, unknown> = {}, combo: Record<string, unknown> = {}, opts: Record<string, unknown> = {}) =>
	h.mount('DensityChart', { ...D, ...combo }, { props: { highlight: HL, ...props }, ...opts });

async function box(h: Harness) {
	const b = (await frame(h).boundingBox())!;
	return { x: b.x, y: b.y, w: b.width, h: b.height, cx: b.x + b.width / 2 };
}
/** rgb of the canvas pixel `dx`, `dy` CSS px from the centre of the plot, plus the rgb of a CSS custom property. */
async function probe(h: Harness, dx: number, dy: number, token: string) {
	return canvas(h).evaluate((c: HTMLCanvasElement, [dx, dy, token]) => {
		const dpr = window.devicePixelRatio || 1;
		const cw = c.getBoundingClientRect().width, ch = c.getBoundingClientRect().height;
		const px = 48 + (cw - 64) / 2 + dx, py = 32 + (ch - 60) / 2 + dy;
		const d = c.getContext('2d')!.getImageData(Math.round(px * dpr), Math.round(py * dpr), 1, 1).data;
		const tmp = document.createElement('canvas').getContext('2d')!;
		tmp.fillStyle = getComputedStyle(c).getPropertyValue(token).trim();
		tmp.fillRect(0, 0, 1, 1);
		const t = tmp.getImageData(0, 0, 1, 1).data;
		return { px: [d[0], d[1], d[2]], token: [t[0], t[1], t[2]] };
	}, [dx, dy, token] as [number, number, string]);
}
const same = (a: number[], b: number[]) => a.every((v, i) => Math.abs(v - b[i]) <= 2);

if (wanted('DensityChart')) {
	test.describe('DensityChart · highlights', () => {
		test('stay drawn on top of the heatmap, with a contrasting halo, and survive zooming into markers', async ({ h }) => {
			await mountHl(h);
			await mode(h, 'heatmap');
			await expect.poll(async () => same((await probe(h, 0, 0, '--tr-on-surface')).px, (await probe(h, 0, 0, '--tr-on-surface')).token)).toBe(true);
			const halo = await probe(h, -5.6, 0, '--tr-surface');
			expect(same(halo.px, halo.token)).toBe(true);
			const b = await box(h);
			await h.page.mouse.move(b.x + 48 + (b.w - 64) / 2, b.y + 32 + (b.h - 60) / 2);
			for (let i = 0; i < 2; i++) await h.page.mouse.wheel(0, -400);
			await expect(h.stage.locator('.sr')).toContainText('Incidents: 1 in view.');
			await expect(h.stage.locator('button', { hasText: 'Reset view' })).toBeEnabled();
			const zoomed = await probe(h, 0, 0, '--tr-on-surface');
			expect(same(zoomed.px, zoomed.token)).toBe(true);
			await mountHl(h, { markerThreshold: 1000 });
			await mode(h, 'markers');
			const core = await probe(h, 0, 0, '--tr-on-surface');
			expect(same(core.px, core.token)).toBe(true);
		});
		test('are not part of the bin counts and extend the home view', async ({ h }) => {
			await mountHl(h);
			await expect(h.stage.locator('.sr')).toContainText('30,000 of 30,000 points in view');
			await expect(h.stage.locator('.sr')).toContainText('Incidents: 3 in view.');
		});
		test('own legend entry beside an ungrouped set; toggling hides only that set', async ({ h }) => {
			await mountHl(h);
			await expect(h.stage.locator('.legend button')).toHaveText(['Points', 'Incidents']);
			await h.stage.getByRole('button', { name: 'Incidents' }).click();
			await expect.poll(async () => same((await probe(h, 0, 0, '--tr-on-surface')).px, (await probe(h, 0, 0, '--tr-on-surface')).token)).toBe(false);
			await expect(h.stage.locator('.sr')).toContainText('Incidents: 0 in view.');
			const b = await box(h);
			await h.page.mouse.move(b.x + 48 + (b.w - 64) / 2, b.y + 32 + (b.h - 60) / 2);
			// whatever is under the pointer now is a heatmap bin (or nothing), never the hidden highlight
			await expect.poll(async () => (await h.stage.locator('.tip').allTextContents()).join()).not.toContain('Bravo');
			await h.stage.getByRole('button', { name: 'Incidents' }).click();
			await h.stage.getByRole('button', { name: 'Points' }).click();
			await expect(h.stage.locator('.sr')).toContainText('0 of 30,000 points in view');
			await expect(h.stage.locator('.sr')).toContainText('Incidents: 3 in view.');
			await h.page.mouse.move(b.x + 100, b.y + 40);
			await h.page.mouse.move(b.x + 48 + (b.w - 64) / 2, b.y + 32 + (b.h - 60) / 2);
			await expect(h.stage.locator('.tip .head')).toHaveText('Bravo');
		});
		test('grouped sets keep their own entries plus the highlight, default name and no labels', async ({ h }) => {
			await mountHl(h, { highlight: { xs: [-1000, 0, 1000], ys: [-1000, 0, 1000] } }, { groups: 3 });
			await expect(h.stage.locator('.legend button')).toHaveText(['Group 1', 'Group 2', 'Group 3', 'Highlighted']);
			const b = await box(h);
			await h.page.mouse.move(b.x + 48 + (b.w - 64) / 2, b.y + 32 + (b.h - 60) / 2);
			await expect(h.stage.locator('.tip .head')).toHaveText('Highlighted');
		});
		test('hit-test beats the bin under it; the tooltip names the label, group and values', async ({ h }) => {
			await mountHl(h, {}, { axisLabels: true });
			const b = await box(h);
			// axisLabels widens the left margin to 62 and the bottom to 44
			await h.page.mouse.move(b.x + 62 + (b.w - 78) / 2, b.y + 32 + (b.h - 76) / 2);
			await expect(h.stage.locator('.tip .head')).toHaveText('Bravo');
			await expect(h.stage.locator('.tip')).toContainText('0');
			await expect(h.stage.locator('.tip')).toContainText('Latency (ms)');
			await expect(h.stage.locator('.ring')).toBeVisible();
		});
		test('table view lists the highlights in view, capped, and follows the legend', async ({ h }) => {
			await mountHl(h);
			await h.stage.getByRole('button', { name: 'Table' }).click();
			await expect(h.stage.locator('table.hl caption')).toHaveText('Incidents: 3 in view');
			await expect(h.stage.locator('table.hl tbody tr')).toHaveCount(3);
			await expect(h.stage.locator('table.hl tbody tr').nth(1)).toContainText('Bravo');
			await h.stage.getByRole('button', { name: 'Chart' }).click();
			await h.stage.getByRole('button', { name: 'Incidents' }).click();
			await h.stage.getByRole('button', { name: 'Table' }).click();
			await expect(h.stage.locator('table.hl caption')).toHaveText('Incidents: hidden');
			await expect(h.stage.locator('table.hl tbody')).toHaveText('No highlighted points in view');
		});
		test('many highlights: unlabeled rows are numbered and the table is capped', async ({ h }) => {
			const n = 120;
			await mountHl(h, { highlight: { xs: Array.from({ length: n }, (_, i) => i * 10 - 600), ys: Array.from({ length: n }, (_, i) => i * 10 - 600), name: 'Pins' } });
			await h.stage.getByRole('button', { name: 'Table' }).click();
			await expect(h.stage.locator('table.hl caption')).toHaveText('Pins: 120 in view (first 50 shown)');
			await expect(h.stage.locator('table.hl tbody tr').first()).toContainText('Pins 1');
		});
		test('mismatched array lengths use the shorter; points outside the view are not counted', async ({ h }) => {
			await mountHl(h, { highlight: { xs: [10, 20, 30], ys: [10, 20] } });
			await expect(h.stage.locator('.sr')).toContainText('Highlighted: 2 in view.');
		});
		test('highlightSize changes the marker', async ({ h }) => {
			await mountHl(h, { highlightSize: 30 });
			await mode(h, 'heatmap');
			await expect.poll(async () => { const far = await probe(h, 12, 0, '--tr-on-surface'); return same(far.px, far.token); }).toBe(true);
		});
		test('work with no main data at all', async ({ h }) => {
			await mountHl(h, { xs: undefined, ys: undefined, points: [] });
			await mode(h, 'markers');
			await expect(h.stage.locator('.sr')).toContainText('Incidents: 3 in view.');
			const core = await probe(h, 0, 0, '--tr-on-surface');
			expect(same(core.px, core.token)).toBe(true);
		});
		test('a million points plus a few thousand highlights stay inside the time budget', async ({ h }) => {
			const timed = process.env.COVERAGE !== '1';
			const k = 3000;
			const hx = Array.from({ length: k }, (_, i) => (i * 37) % 100), hy = Array.from({ length: k }, (_, i) => (i * 53) % 100);
			const t0 = Date.now();
			await h.mount('DensityChart', { ...D, points: 1_000_000, groups: 3 }, { props: { highlight: { xs: hx, ys: hy } } });
			await mode(h, 'heatmap');
			const first = Date.now() - t0;
			console.log(`1e6 points + ${k} highlights: mount + first draw ${first} ms`);
			if (timed) expect(first).toBeLessThan(6000);
			const b = await box(h);
			await h.page.mouse.move(b.cx, b.y + 150);
			const t1 = Date.now();
			for (let i = 0; i < 5; i++) await h.page.mouse.wheel(0, -300);
			await expect(h.stage.locator('.sr')).not.toContainText('1,000,000 of');
			console.log(`1e6 points + ${k} highlights: five wheel zooms ${Date.now() - t1} ms`);
			if (timed) expect(Date.now() - t1).toBeLessThan(4000);
			expect(h.errors).toEqual([]);
		});
	});

	test.describe('DensityChart · custom tooltip', () => {
		test('a tooltip snippet receives the bin or the point and replaces the default body', async ({ h }) => {
			await h.mount('DensityChart', { ...D, highlight: true, tooltip: true });
			await mode(h, 'heatmap');
			const b = await box(h);
			await h.page.mouse.move(b.x + 48 + (b.w - 64) / 2, b.y + 32 + (b.h - 60) / 2);
			await expect(h.stage.locator('[data-testid=dc-tip]')).toHaveText(/^highlight 1 Incidents$/);
			await expect(h.stage.locator('.tip .head')).toHaveCount(0);
			await h.mount('DensityChart', { ...D, tooltip: true });
			const c = await box(h);
			// the pointer is already at that spot: a move to the same place fires no pointermove, so leave first
			await h.page.mouse.move(0, 0);
			await h.page.mouse.move(c.x + 48 + (c.w - 64) / 2, c.y + 32 + (c.h - 60) / 2);
			await expect(h.stage.locator('[data-testid=dc-tip]')).toHaveText(/^bin \d+$/);
		});
		test('a marker in a grouped set reports its index and group', async ({ h }) => {
			await h.mount('DensityChart', { ...D, groups: 3, tooltip: true }, { props: { points: [{ x: 0, y: 0, group: 'North' }, { x: 100, y: 100, group: 'South' }], xs: undefined, ys: undefined, groupIds: undefined, groupNames: undefined } });
			await mode(h, 'markers');
			const b = await box(h);
			await h.page.mouse.move(b.x + b.w - 16 - 3, b.y + 32 + 3);
			await expect(h.stage.locator('[data-testid=dc-tip]')).toHaveText('point 1 South');
		});
	});

	test.describe('DensityChart · height fill', () => {
		test("follows the container's height and recovers after the table view", async ({ h }) => {
			await h.stage.evaluate((el: HTMLElement) => (el.style.height = '520px'));
			await h.mount('DensityChart', { ...D, title: true }, { props: { height: 'fill' } });
			await mode(h, 'heatmap');
			const fig = () => h.stage.locator('figure').first().evaluate((f: HTMLElement) => Math.round(f.getBoundingClientRect().height));
			await expect.poll(fig).toBeGreaterThan(440);
			expect(await fig()).toBeLessThan(500);
			await h.stage.evaluate((el: HTMLElement) => (el.style.height = '360px'));
			await expect.poll(fig).toBeLessThan(345);
			await h.stage.getByRole('button', { name: 'Table' }).click();
			await h.stage.getByRole('button', { name: 'Chart' }).click();
			await expect(canvas(h)).toBeVisible();
			expect(h.errors).toEqual([]);
		});
		test('the colour key under a heatmap is part of the chrome: the figure stays inside the box', async ({ h }) => {
			await h.stage.evaluate((el: HTMLElement) => { el.style.height = '420px'; el.style.padding = '0'; });
			await h.mount('DensityChart', { ...D, title: true }, { props: { height: 'fill' } });
			await mode(h, 'heatmap');
			await expect(h.stage.locator('.key')).toBeVisible();
			const stage = (await h.stage.boundingBox())!;
			await expect.poll(async () => { const b = (await h.stage.locator('figure').first().boundingBox())!; return b.y + b.height; }).toBeLessThanOrEqual(stage.y + stage.height + 1);
			// and it uses the room: the figure ends within a few px of the box
			const b = (await h.stage.locator('figure').first().boundingBox())!;
			expect(stage.y + stage.height - (b.y + b.height)).toBeLessThan(20);
		});
		test('a numeric height is unchanged', async ({ h }) => {
			await h.mount('DensityChart', D, { props: { height: 260 } });
			expect(await canvas(h).evaluate((c: HTMLCanvasElement) => c.getBoundingClientRect().height)).toBe(260);
		});
	});

	test.describe('DensityChart · colour key', () => {
		test('shown in heatmap mode with the busiest cell, bound maxCount and the ramp', async ({ h }) => {
			await h.mount('DensityChart', D, { props: { maxCount: 0, ramp: [] }, bind: ['maxCount', 'ramp'] });
			await mode(h, 'heatmap');
			const fig = h.stage.locator('.key figure');
			await expect(fig).toBeVisible();
			const max = await expect.poll(async () => h.val('maxCount')).toBeGreaterThan(1).then(() => h.val('maxCount'));
			await expect(fig).toHaveAttribute('aria-label', new RegExp(`Points per cell, log scale: 1 to ${Number(max).toLocaleString('en-US')}`));
			expect(((await h.val('ramp')) as string[]).length).toBeGreaterThanOrEqual(4);
			expect(((await h.val('ramp')) as string[])[0]).toMatch(/^rgb\(/);
		});
		test('hidden in marker mode (maxCount returns to 0) and with colorKey off', async ({ h }) => {
			await h.mount('DensityChart', D, { props: { colorKey: false } });
			await mode(h, 'heatmap');
			await expect(h.stage.locator('.key')).toHaveCount(0);
			await h.mount('DensityChart', { ...D, points: 3 }, { props: { maxCount: 0 }, bind: ['maxCount'] });
			await mode(h, 'markers');
			await expect(h.stage.locator('.key')).toHaveCount(0);
			expect(await h.val('maxCount')).toBe(0);
		});
		test('maxCount tracks the view: zooming in lowers it and markers reset it', async ({ h }) => {
			await h.mount('DensityChart', D, { props: { maxCount: 0 }, bind: ['maxCount'] });
			await expect.poll(() => h.val('maxCount')).toBeGreaterThan(1);
			const full = await h.val('maxCount');
			const b = await box(h);
			await h.page.mouse.move(b.cx, b.y + 150);
			for (let i = 0; i < 12; i++) await h.page.mouse.wheel(0, -400);
			await mode(h, 'markers');
			await expect.poll(() => h.val('maxCount')).toBe(0);
			expect(full).toBeGreaterThan(0);
		});
	});

	test.describe('DensityChart · helpers', () => {
		test('extentOf and mergeExtent', () => {
			expect(extentOf([1, 5, NaN], [2, 9, 1], 3)).toEqual({ x0: 1, x1: 5, y0: 2, y1: 9 });
			expect(extentOf([], [], 0)).toBeNull();
			const a = { x0: 0, x1: 1, y0: 0, y1: 1 };
			expect(mergeExtent(null, null)).toBeNull();
			expect(mergeExtent(a, null)).toBe(a);
			expect(mergeExtent(null, a)).toBe(a);
			expect(mergeExtent(a, { x0: -1, x1: 0.5, y0: 0.5, y1: 3 })).toEqual({ x0: -1, x1: 1, y0: 0, y1: 3 });
		});
	});
}
