import { test, expect } from './fixtures';

// Table: sticky first column and header snippets (#170).
const wrap = (h: any) => h.stage.locator('.wrap');
const scroll = (h: any, left: number, top = 0) => wrap(h).evaluate((el: HTMLElement, [l, t]: number[]) => { el.scrollLeft = l; el.scrollTop = t; }, [left, top]);
const x = async (loc: any) => Math.round((await loc.boundingBox()).x);
const onTop = (loc: any, dx?: number) =>
	loc.evaluate((el: HTMLElement, off: number | undefined) => { const r = el.getBoundingClientRect(); return !!el.contains(document.elementFromPoint(r.x + (off ?? r.width / 2), r.y + r.height / 2)); }, dx);

test.describe('Table sticky first column and header snippets', () => {
	test('the first column keeps its x position after a horizontal scroll, with an opaque background and an edge when scrolled', async ({ h }) => {
		await h.mount('Table', { rows: 4 }, { width: 400, props: { matrix: true, stickyFirstColumn: true } });
		const cell = h.stage.locator('tbody tr').nth(1).locator('th');
		const next = h.stage.locator('tbody tr').nth(1).locator('td').first();
		const x0 = await x(cell);
		await expect(wrap(h)).toHaveAttribute('data-scrolled', 'false');
		await expect(cell).toHaveCSS('position', 'sticky');
		await expect(cell).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
		await expect(cell).toHaveCSS('box-shadow', 'none');
		await scroll(h, 300);
		await expect(wrap(h)).toHaveAttribute('data-scrolled', 'true');
		expect(await x(cell)).toBe(x0);
		expect(await x(next)).toBeLessThan(x0);
		await expect(cell).not.toHaveCSS('box-shadow', 'none');
		await scroll(h, 0);
		await expect(wrap(h)).toHaveAttribute('data-scrolled', 'false');
	});

	test('without the prop the first column scrolls away', async ({ h }) => {
		await h.mount('Table', { rows: 3 }, { width: 400, props: { matrix: true } });
		const cell = h.stage.locator('tbody tr').first().locator('th');
		const x0 = await x(cell);
		await scroll(h, 300);
		expect(await x(cell)).toBeLessThan(x0);
		await expect(wrap(h)).toHaveAttribute('data-scrolled', 'false');
	});

	test('with stickyHeader the corner stays pinned on both axes and above the other cells', async ({ h }) => {
		await h.mount('Table', { rows: 20 }, { width: 400, props: { matrix: true, stickyFirstColumn: true, stickyHeader: true, maxHeight: '200px' } });
		const corner = h.stage.locator('thead th').first();
		const box0 = (await corner.boundingBox())!;
		const top0 = (await wrap(h).boundingBox())!.y;
		await scroll(h, 300, 150);
		const box1 = (await corner.boundingBox())!;
		expect(Math.round(box1.x)).toBe(Math.round(box0.x));
		expect(Math.round(box1.y)).toBe(Math.round(top0)); // pinned to the scroll box's top edge, not scrolled away with the caption
		expect(await onTop(corner)).toBe(true);
		await expect(corner).toHaveCSS('z-index', '3');
		await scroll(h, 0, 150);
		expect(await onTop(h.stage.locator('thead th').nth(1))).toBe(true); // body rows pass under the header row
		expect(await onTop(corner)).toBe(true);
	});

	test('no content shows through the pinned column, in light and dark, with striped and hover', async ({ h }) => {
		for (const theme of ['light', 'dark'] as const) {
			await h.mount('Table', { rows: 6 }, { width: 400, props: { matrix: true, stickyFirstColumn: true, striped: true, hover: true } });
			await h.page.evaluate((t) => (window as any).__h.theme(t), theme);
			await scroll(h, 300);
			const opaque = async (loc: any) => expect(await loc.evaluate((el: HTMLElement) => { const m = getComputedStyle(el).backgroundColor.match(/[\d.]+/g)!; return m.length < 4 || Number(m[3]) === 1; })).toBe(true);
			for (const n of [0, 1, 2]) {
				const th = h.stage.locator('tbody tr').nth(n).locator('th');
				await opaque(th);
				expect(await onTop(th, 6)).toBe(true);
			}
			await opaque(h.stage.locator('thead th').first());
			await h.stage.locator('tbody tr').nth(1).hover();
			const hov = await h.stage.locator('tbody tr').nth(1).locator('th').evaluate((el) => getComputedStyle(el).backgroundColor);
			const even = await h.stage.locator('tbody tr').nth(0).locator('th').evaluate((el) => getComputedStyle(el).backgroundColor);
			expect(hov).not.toBe(even);
			const odd = await h.stage.locator('tbody tr').nth(3).locator('th').evaluate((el) => getComputedStyle(el).backgroundColor);
			expect(odd).not.toBe(even);
		}
		await h.page.evaluate(() => (window as any).__h.theme('system'));
	});

	test('a header snippet renders markup, and the cell stays a th scope=col with its alignment', async ({ h }) => {
		await h.mount('Table', { rows: 2 }, { props: { matrix: true } });
		const th = h.stage.getByRole('columnheader').nth(1);
		await expect(th).toHaveJSProperty('tagName', 'TH');
		await expect(th).toHaveAttribute('scope', 'col');
		await expect(th.getByTestId('hs-1')).toHaveAttribute('href', '#run-1');
		await expect(th).toHaveCSS('text-align', 'end');
		await expect(h.stage.getByRole('columnheader').nth(2)).toHaveCSS('text-align', 'center');
		await expect(h.stage.getByRole('columnheader').first()).toHaveText('Step');
		await expect(h.stage.locator('thead th[scope="col"]')).toHaveCount(15);
	});

	test('the head snippet renders every header cell with the column and index', async ({ h }) => {
		await h.mount('Table', { rows: 1 }, { props: { matrix: true, useHead: true } });
		await expect(h.stage.getByTestId('head-0')).toHaveText('Step');
		await expect(h.stage.getByTestId('head-1')).toHaveText('col1');
		await expect(h.stage.locator('thead th[scope="col"]')).toHaveCount(15);
	});

	test('at phone width the pinned column fits and the rest scrolls', async ({ h }) => {
		await h.page.setViewportSize({ width: 375, height: 700 });
		await h.mount('Table', { rows: 5 }, { width: 340, props: { matrix: true, stickyFirstColumn: true } });
		const w = await wrap(h).evaluate((el: HTMLElement) => ({ c: el.clientWidth, s: el.scrollWidth }));
		expect(w.s).toBeGreaterThan(w.c);
		const cell = h.stage.locator('tbody tr').first().locator('th');
		const x0 = await x(cell);
		await scroll(h, 400);
		expect(await x(cell)).toBe(x0);
		expect((await cell.boundingBox())!.width).toBeLessThan(w.c / 2);
		expect(await h.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
	});
});
