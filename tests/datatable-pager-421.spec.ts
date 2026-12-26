import { test, expect } from './fixtures';
import type { Harness } from './fixtures';
import { wanted } from './helpers';

// #421: the pager has its own space under the table instead of floating over the scroller, where it covered the last visible rows.

/** Where the pager sits against the scroller and every row the scroller shows (in viewport pixels). */
const layout = (h: Harness) =>
	h.stage.evaluate((st) => {
		const wrap = st.querySelector('.tr-table-wrap')!, pager = st.querySelector('nav.pager')!;
		const v = wrap.getBoundingClientRect(), p = pager.getBoundingClientRect();
		const shown = [...wrap.querySelectorAll('tbody tr[data-index]')].map((tr) => tr.getBoundingClientRect()).filter((r) => r.bottom > v.top && r.top < v.bottom);
		// a row is seen only inside the scroller: clip it to the scroller before testing it against the pager
		const hit = (r: DOMRect) => { const t = Math.max(r.top, v.top), b = Math.min(r.bottom, v.bottom); return r.left < p.right && p.left < r.right && t < p.bottom && p.top < b; };
		return { inScroller: wrap.contains(pager), below: p.top >= v.bottom - 0.5, shown: shown.length, covered: shown.filter(hit).length };
	});

if (wanted('DataTableRemotePaging')) {
	test('server paging: the pager sits under the scroller and covers none of the rows, scrolled or not (#421)', async ({ h }) => {
		await h.mount('DataTableRemotePaging', {});
		await expect(h.stage.getByTestId('info')).toContainText('total=95 rows=10');
		// the harness's 320px scroller is shorter than a page of 10 rows: there are rows under its bottom edge
		const top = await layout(h);
		expect(top).toMatchObject({ inScroller: false, below: true, covered: 0 });
		expect(top.shown).toBeGreaterThan(0);
		await h.stage.locator('.tr-table-wrap').evaluate((el) => { el.scrollTop = el.scrollHeight; });
		expect(await layout(h)).toMatchObject({ inScroller: false, below: true, covered: 0 });
		// and from a point on the last visible row, the row is what is hit, not the pager
		const hit = await h.stage.evaluate((st) => {
			const wrap = st.querySelector('.tr-table-wrap')!, v = wrap.getBoundingClientRect();
			const last = [...wrap.querySelectorAll('tbody tr[data-index]')].map((tr) => tr.getBoundingClientRect()).filter((r) => r.top < v.bottom).at(-1)!;
			return !!document.elementFromPoint(last.left + 20, Math.min(last.bottom, v.bottom) - 4)?.closest('tbody tr');
		});
		expect(hit).toBe(true);
		expect(await h.axe()).toEqual([]);
	});

	test('local paging keeps the pager out of the rows too (#421)', async ({ h }) => {
		await h.mount('DataTableRemotePaging', { withTotal: false });
		await expect(h.stage.getByTestId('info')).toContainText('rows=95');
		expect(await layout(h)).toMatchObject({ inScroller: false, below: true, covered: 0 });
	});
}

if (wanted('DataTable')) {
	/** The table's own height and how its parts fit inside it, with how many shown rows the pager covers. */
	const measure = (h: Harness) =>
		h.stage.evaluate((st) => {
			const root = st.querySelector<HTMLElement>('.tr-table')!, wrap = root.querySelector('.tr-table-wrap')!, pager = root.querySelector('nav.pager')!;
			const t = root.getBoundingClientRect(), v = wrap.getBoundingClientRect(), p = pager.getBoundingClientRect();
			const shown = [...wrap.querySelectorAll('tbody tr[data-index]')].map((tr) => tr.getBoundingClientRect()).filter((r) => r.bottom > v.top && r.top < v.bottom);
			const hit = (r: DOMRect) => { const top = Math.max(r.top, v.top), bottom = Math.min(r.bottom, v.bottom); return top < p.bottom && p.top < bottom && r.left < p.right && p.left < r.right; };
			return { total: t.height, pagerInside: p.bottom <= t.bottom + 0.5, below: p.top >= v.bottom - 0.5, scrolls: wrap.scrollHeight > wrap.clientHeight, covered: shown.filter(hit).length, shown: shown.length };
		});

	test('maxHeight caps the whole paginated table, pager included, and the pager covers no row (review of #421)', async ({ h }) => {
		await h.mount('DataTable', { rows: 120 }, { props: { pagination: true, pageSize: 50, maxHeight: '420px' } });
		const m = await measure(h);
		expect(m.total).toBeLessThanOrEqual(420.5);
		expect(m.total).toBeGreaterThan(400); // 50 rows are far taller: the cap is what limits it
		expect(m).toMatchObject({ pagerInside: true, below: true, scrolls: true, covered: 0 });
		expect(m.shown).toBeGreaterThan(5);
		// with a toolbar the scroller gives up the toolbar's room too
		await h.mount('DataTable', { rows: 120, toolbar: true }, { props: { pagination: true, pageSize: 50, maxHeight: '420px' } });
		expect((await measure(h)).total).toBeLessThanOrEqual(420.5);
		// a short page is as tall as its rows
		await h.mount('DataTable', { rows: 3 }, { props: { pagination: true, pageSize: 50, maxHeight: '420px' } });
		const short = await measure(h);
		expect(short.total).toBeLessThan(300);
		expect(short).toMatchObject({ pagerInside: true, below: true, scrolls: false, covered: 0 });
		expect(await h.axe()).toEqual([]);
	});
}

if (wanted('DataTableEdit')) {
	test('height="fill" with a pager still fills its parent and keeps the pager inside it (review of #421)', async ({ h }) => {
		await h.mount('DataTableEdit', { host: 'fixed', fill: 'height', virtual: false, pagination: true, count: 200, hostH: 500 });
		const m = await h.stage.evaluate((st) => {
			const root = st.querySelector<HTMLElement>('.tr-table')!, host = root.parentElement!, pager = root.querySelector('nav.pager')!, wrap = root.querySelector('.tr-table-wrap')!;
			return { root: root.getBoundingClientRect().height, host: host.getBoundingClientRect().height, pagerBottom: pager.getBoundingClientRect().bottom, rootBottom: root.getBoundingClientRect().bottom, below: pager.getBoundingClientRect().top >= wrap.getBoundingClientRect().bottom - 0.5 };
		});
		expect(Math.abs(m.root - m.host)).toBeLessThan(1);
		expect(m.pagerBottom).toBeLessThanOrEqual(m.rootBottom + 0.5);
		expect(m.below).toBe(true);
	});
}
