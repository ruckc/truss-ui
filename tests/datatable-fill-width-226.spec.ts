import type { Locator } from '@playwright/test';
import { test, expect } from './fixtures';
import type { Harness } from './fixtures';
import { wanted } from './helpers';

// DataTable width="fill" (#226). DataTableResize columns: id(70) name(120, 90..400) team(120) score(120) note(120) extra(120) = 670.
const mount = (h: Harness, combo: Record<string, unknown> = {}) => h.mount('DataTableResize', { count: 30, pagination: false, fill: true, ...combo });
const colWidths = (T: Locator) => T.locator('colgroup col').evaluateAll((els) => els.map((e) => parseFloat((e as HTMLElement).style.width)));
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const clientW = (h: Harness) => h.stage.locator('.tr-table-wrap').evaluate((e) => e.clientWidth);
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
			await mount(h, { hostW: 1072, flex: 'ratio' }); // 1070 inside the wrap border: leftover 400, note 1, extra 3
			let w = await colWidths(h.stage);
			expect(w.slice(0, 4)).toEqual([70, 120, 120, 120]);
			expect(w[4]).toBe(220);
			expect(w[5]).toBe(420);
			await noOverflow(h);
			await mount(h, { hostW: 1070, flex: 'pinned', selectable: true }); // extra capped at 200
			w = await colWidths(h.stage);
			expect(w[w.length - 1]).toBe(200);
			expect(w[0]).toBe(40);
		});

		test('resizing pins the column and the flexible ones give or take', async ({ h }) => {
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

		test('every column pinned: the last one takes the leftover', async ({ h }) => {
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
	});

if (wanted('DataTableGroup'))
	test.describe('DataTable width="fill" with groups (#226)', () => {
		for (const mode of ['header', 'span'] as const)
			for (const detail of ['none', 'always'] as const)
				test(`${mode} / detail ${detail} fills the container`, async ({ h }) => {
					await h.mount('DataTableGroup', { mode, detail, fill: true });
					const T = h.stage;
					const wrap = await T.locator('.tr-table-wrap').evaluate((e) => ({ cw: e.clientWidth, sw: e.scrollWidth }));
					const tw = await T.locator('table').evaluate((e) => e.getBoundingClientRect().width);
					expect(Math.round(tw)).toBe(wrap.cw);
					expect(wrap.sw).toBeLessThanOrEqual(wrap.cw);
					if (detail === 'none' && mode === 'header') {
						const c = await T.locator('tbody tr.group td').first().evaluate((e) => e.getBoundingClientRect().width);
						expect(Math.round(c)).toBe(wrap.cw);
					}
				});
	});
