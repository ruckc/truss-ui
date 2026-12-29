import type { Locator } from '@playwright/test';
import { test, expect } from './fixtures';
import type { Harness } from './fixtures';
import { wanted } from './helpers';

// DataTable width="fill" (#226). DataTableResize columns: id(70) name(120, 90..400) team(120) score(120) note(120) extra(120) = 670.
const mount = (h: Harness, combo: Record<string, unknown> = {}) => h.mount('DataTableResize', { count: 30, pagination: false, fill: true, ...combo });
const colWidths = (T: Locator) => T.locator('colgroup col').evaluateAll((els) => els.map((e) => parseFloat((e as HTMLElement).style.width)));
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
// fill spans the scroller's content box: clientWidth less a theme's --tr-table-inset at both sides (0 in classic, #293)
const clientW = (h: Harness) => h.stage.locator('.tr-table-wrap').evaluate((e) => { const s = getComputedStyle(e); return e.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight); });
const noOverflow = async (h: Harness) => {
	const m = await h.stage.locator('.tr-table-wrap').evaluate((e) => ({ sw: e.scrollWidth, cw: e.clientWidth }));
	expect(m.sw).toBeLessThanOrEqual(m.cw);
};
const setHost = (h: Harness, px: number) => h.page.locator('[data-testid="host"]').evaluate((e, v) => ((e as HTMLElement).style.width = `${v}px`), px);

if (wanted('DataTableResize'))
	test.describe('DataTable width="fill" (#226)', () => {
		test('auto leaves blank space; fill spans the container at several sizes without horizontal overflow', async ({ h }) => {
			await mount(h, { fill: false, hostW: 900 });
			expect(sum(await colWidths(h.stage))).toBe(670);
			for (const hostW of [900, 1100, 777]) {
				await mount(h, { hostW });
				const w = await colWidths(h.stage);
				expect(sum(w)).toBe(await clientW(h));
				await noOverflow(h);
				expect(w[0] / w[1]).toBeCloseTo(70 / 120, 1); // no flex anywhere: proportional to width
			}
		});

		test('the container resizing re-fills; narrower than the columns scrolls horizontally', async ({ h }) => {
			await mount(h, { hostW: 900 });
			const T = h.stage;
			await setHost(h, 1000);
			await expect.poll(async () => sum(await colWidths(T))).toBe(await clientW(h));
			await setHost(h, 400);
			await expect.poll(async () => sum(await colWidths(T))).toBe(670);
			expect(await T.locator('.tr-table-wrap').evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(true);
			await setHost(h, 900);
		});

		test('flex shares the leftover by weight and respects maxWidth', async ({ h }) => {
			await mount(h, { hostW: 1072, flex: 'ratio' }); // 1070 inside the wrap border: leftover 400 (less a theme's inset), note 1, extra 3
			const left = (await clientW(h)) - 670;
			let w = await colWidths(h.stage);
			expect(w.slice(0, 4)).toEqual([70, 120, 120, 120]);
			expect(w[4]).toBe(120 + Math.floor(left / 4));
			expect(w[5]).toBe(120 + left - Math.floor(left / 4));
			await noOverflow(h);
			await mount(h, { hostW: 1070, flex: 'capped', selectable: true }); // extra capped at 200
			w = await colWidths(h.stage);
			expect(w[w.length - 1]).toBe(200);
			expect(w[0]).toBe(40);
		});

		test('resizing fixes the column width and the flexible ones give or take', async ({ h }) => {
			await mount(h, { hostW: 900, flex: 'ratio' });
			const T = h.stage;
			const before = await colWidths(T);
			const grip = T.getByRole('separator', { name: 'Resize Name column' });
			await grip.focus();
			await h.page.keyboard.press('ArrowRight');
			const after = await colWidths(T);
			expect(after[1]).toBe(before[1] + 12);
			expect(sum(after)).toBe(sum(before)); // note/extra gave 12 back
			expect(after[5]).toBeLessThan(before[5]);
			const box = (await grip.boundingBox())!;
			await h.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
			await h.page.mouse.down();
			await h.page.mouse.move(box.x + 40, box.y + box.height / 2, { steps: 4 });
			await h.page.mouse.up();
			const dragged = await colWidths(T);
			expect(dragged[1]).toBeGreaterThan(before[1] + 20);
			expect(sum(dragged)).toBe(sum(before));
			await noOverflow(h);
		});

		test('every column resized: the last one takes the leftover', async ({ h }) => {
			await mount(h, { hostW: 900, seed: { id: 70, name: 120, team: 120, score: 120, note: 120, extra: 120 } });
			const w = await colWidths(h.stage);
			expect(w.slice(0, 5)).toEqual([70, 120, 120, 120, 120]);
			expect(w[5]).toBe((await clientW(h)) - 550);
			await noOverflow(h);
		});

		test('persisted widths pin; the rest still fill', async ({ h }) => {
			await h.page.evaluate(() => localStorage.setItem('fill-226', JSON.stringify({ name: 200 })));
			await mount(h, { hostW: 900, persist: 'fill-226' });
			const w = await colWidths(h.stage);
			expect(w[1]).toBe(200);
			expect(sum(w)).toBe(await clientW(h));
			await h.page.evaluate(() => localStorage.clear());
		});

		test('virtual and paged tables fill too, and the sticky header follows', async ({ h }) => {
			await mount(h, { hostW: 1000, virtual: true, count: 200 });
			const T = h.stage;
			expect(sum(await colWidths(T))).toBe(await clientW(h));
			await T.locator('.tr-table-wrap').evaluate((e) => (e.scrollTop = 600));
			const th = await T.locator('thead th').first().boundingBox();
			const wrapBox = await T.locator('.tr-table-wrap').boundingBox();
			expect(Math.abs(th!.y - wrapBox!.y)).toBeLessThan(3);
			await noOverflow(h);
			await mount(h, { hostW: 1000, pagination: true });
			expect(sum(await colWidths(h.stage))).toBe(await clientW(h));
		});

		test('an inset that changes at runtime (a theme switch) re-fills the content box (#293)', async ({ h }) => {
			await mount(h, { hostW: 900 });
			const wrap = h.stage.locator('.tr-table-wrap');
			const outer = await wrap.evaluate((e) => e.clientWidth);
			await wrap.evaluate((e) => (e as HTMLElement).style.setProperty('--tr-table-inset', '20px'));
			await expect.poll(async () => sum(await colWidths(h.stage))).toBe(outer - 40);
			expect(await wrap.evaluate((e) => e.clientWidth)).toBe(outer); // the padding alone does not change clientWidth
			await noOverflow(h);
			await wrap.evaluate((e) => (e as HTMLElement).style.removeProperty('--tr-table-inset'));
			await expect.poll(async () => sum(await colWidths(h.stage))).toBe(await clientW(h));
		});

		// no theme inset may push the page sideways at a phone width, in any mode
		for (const combo of [{ fill: true }, { fill: true, selectable: true }, { fill: true, virtual: true, count: 200 }, { wide: true }, { wide: true, virtual: true, count: 200 }, { fill: true, wide: true, pagination: true }])
			test(`a 375px viewport does not overflow the page: ${JSON.stringify(combo)} (#293)`, async ({ h }) => {
				await h.page.setViewportSize({ width: 375, height: 700 });
				try {
					await h.mount('DataTableResize', { count: 30, ...combo }, { width: 343 });
					const wrap = h.stage.locator('.tr-table-wrap');
					await expect(wrap).toBeVisible();
					expect(await h.page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
					const box = (await wrap.boundingBox())!;
					expect(box.x + box.width).toBeLessThanOrEqual(375);
					if (!combo.wide) {
						expect(sum(await colWidths(h.stage))).toBeLessThanOrEqual(Math.max(await clientW(h), 670 + (combo.selectable ? 40 : 0)));
					}
					await wrap.evaluate((e) => (e.scrollTop = 400));
					const th = (await h.stage.locator('thead th').first().boundingBox())!;
					expect(Math.abs(th.y - box.y)).toBeLessThan(3); // the sticky header stays at the frame's top
				} finally {
					await h.page.setViewportSize({ width: 1100, height: 900 });
				}
			});
	});

if (wanted('DataTableGroup'))
	test.describe('DataTable width="fill" with groups (#226)', () => {
		for (const mode of ['header', 'span'] as const)
			for (const detail of ['none', 'always'] as const)
				test(`${mode} / detail ${detail} fills the container`, async ({ h }) => {
					await h.mount('DataTableGroup', { mode, detail, fill: true });
					const T = h.stage;
					const wrap = await T.locator('.tr-table-wrap').evaluate((e) => {
						const s = getComputedStyle(e);
						return { cw: e.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight), sw: e.scrollWidth, ow: e.clientWidth };
					});
					const tw = await T.locator('table').evaluate((e) => e.getBoundingClientRect().width);
					expect(Math.round(tw)).toBe(wrap.cw);
					expect(wrap.sw).toBeLessThanOrEqual(wrap.ow);
					if (detail === 'none' && mode === 'header') {
						const c = await T.locator('tbody tr.group td').first().evaluate((e) => e.getBoundingClientRect().width);
						expect(Math.round(c)).toBe(wrap.cw);
					}
				});
	});

if (wanted('DataTable'))
	test.describe('DataTable inset at a 375px viewport (#293)', () => {
		for (const combo of [{ tree: true }, { tree: true, selectable: true }, { virtual: true, rows: 200 }, { pagination: true, selectable: true }])
			test(`no page overflow: ${JSON.stringify(combo)}`, async ({ h }) => {
				await h.page.setViewportSize({ width: 375, height: 700 });
				try {
					await h.mount('DataTable', { rows: 30, ...combo }, { width: 343 });
					const wrap = h.stage.locator('.tr-table-wrap');
					await expect(wrap).toBeVisible();
					await wrap.evaluate((e) => (e.scrollLeft = e.scrollWidth));
					expect(await h.page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
					const box = (await wrap.boundingBox())!;
					expect(box.x + box.width).toBeLessThanOrEqual(375);
				} finally {
					await h.page.setViewportSize({ width: 1100, height: 900 });
				}
			});
	});
