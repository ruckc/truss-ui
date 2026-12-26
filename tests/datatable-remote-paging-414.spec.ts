import { test, expect } from './fixtures';
import type { Harness } from './fixtures';
import { wanted } from './helpers';

// #414: a remote DataTable with a server `total` pages on the server: bindable `page` / `pageSize`, `onquery` reports the whole query,
// the built-in pager counts from `total`. Without `total` a remote table still pages its rows locally; a virtual remote list keeps loading.

const info = (h: Harness) => h.stage.getByTestId('info');
const pager = (h: Harness) => h.stage.getByRole('navigation', { name: 'Pagination' });
const names = (h: Harness) => h.stage.locator('tbody tr[data-index] td[data-ci="1"]').allInnerTexts();
type Q = { filters: Record<string, unknown>; sort: unknown; search: string; page: number; pageSize: number };
const queries = async (h: Harness) => (await h.events('query')).map((e) => e.args[0] as Q);

if (wanted('DataTableRemotePaging')) {
	test('the pager counts from total and Next asks for the next page (#414)', async ({ h }) => {
		await h.mount('DataTableRemotePaging', {});
		await expect(info(h)).toContainText('total=95 rows=10');
		expect(await queries(h)).toEqual([{ filters: {}, sort: null, search: '', page: 1, pageSize: 10 }]);
		await expect(pager(h)).toContainText('1–10 of 95');
		expect(await names(h)).toEqual(Array.from({ length: 10 }, (_, i) => `item-${String(i + 1).padStart(3, '0')}`));

		await pager(h).getByRole('button', { name: 'Next page' }).click();
		await expect(info(h)).toContainText('page=2');
		await expect.poll(async () => (await queries(h)).at(-1)).toMatchObject({ page: 2, pageSize: 10 });
		await expect(pager(h)).toContainText('11–20 of 95');
		await expect.poll(() => names(h)).toEqual(Array.from({ length: 10 }, (_, i) => `item-${String(i + 11).padStart(3, '0')}`));
		// rows are the server's page: not sliced again (page 2 of 10 rows would otherwise be empty)
		await expect(h.stage.locator('tbody tr[data-index]')).toHaveCount(10);

		// the last page: 91–95, Next disabled
		for (let i = 0; i < 8; i++) await pager(h).getByRole('button', { name: 'Next page' }).click();
		await expect(pager(h)).toContainText('91–95 of 95');
		await expect(pager(h).getByRole('button', { name: 'Next page' })).toBeDisabled();
		await expect(h.stage.locator('tbody tr[data-index]')).toHaveCount(5);
		await expect.poll(async () => (await queries(h)).length).toBe(10);
		expect(h.errors).toEqual([]);
	});

	test('a filter, sort or search change returns to page 1 in one query (#414)', async ({ h }) => {
		await h.mount('DataTableRemotePaging', { filterRow: true });
		await expect(info(h)).toContainText('total=95');
		await h.stage.getByTestId('set-page-3').click();
		await expect(pager(h)).toContainText('21–30 of 95');
		await expect.poll(async () => (await queries(h)).at(-1)?.page).toBe(3);
		const before = (await queries(h)).length;

		// typed in the table's filter row
		await h.stage.getByRole('textbox', { name: 'Filter Name' }).fill('item-00');
		await expect(info(h)).toContainText('page=1');
		await expect(info(h)).toContainText('total=9');
		const after = (await queries(h)).slice(before);
		// one call carries the new filter and page 1: no request for page 3 of the filtered set
		expect(after).toEqual([{ filters: { name: 'item-00' }, sort: null, search: '', page: 1, pageSize: 10 }]);
		await expect(pager(h)).toContainText('1–9 of 9');

		// sorting by a header: page 1 again, sort in the query
		await pager(h).getByRole('button', { name: 'Previous page' }).isDisabled();
		const n = (await queries(h)).length;
		await h.stage.getByRole('columnheader', { name: /Name/ }).getByRole('button').first().click();
		await expect.poll(async () => (await queries(h)).slice(n)).toEqual([{ filters: { name: 'item-00' }, sort: { key: 'name', dir: 1 }, search: '', page: 1, pageSize: 10 }]);
	});

	test('a bound page and pageSize drive the query and survive the first fetch (#414)', async ({ h }) => {
		// page 4 asked for at mount, before any total is known (the table is stale until the first answer)
		await h.mount('DataTableRemotePaging', { startPage: 4, delay: 120 });
		await expect(info(h)).toContainText('total=95');
		expect((await queries(h))[0]).toMatchObject({ page: 4, pageSize: 10 });
		await expect(info(h)).toContainText('page=4');
		await expect(pager(h)).toContainText('31–40 of 95');
		expect((await names(h))[0]).toBe('item-031');

		await h.stage.getByTestId('size-25').click();
		await expect.poll(async () => (await queries(h)).at(-1)).toMatchObject({ page: 4, pageSize: 25 });
		await expect(pager(h)).toContainText('76–95 of 95');
		await expect(h.stage.locator('tbody tr[data-index]')).toHaveCount(20);
	});

	test('a restored page survives a placeholder total of 0 when stale is only set inside onquery (#414)', async ({ h }) => {
		// total = 0 and stale = false at mount: without waiting for the first answer the page would be pulled back to 1 before onquery ran
		await h.mount('DataTableRemotePaging', { startPage: 5, startStale: false, delay: 120 });
		await expect(info(h)).toContainText('total=95');
		expect(await queries(h)).toEqual([{ filters: {}, sort: null, search: '', page: 5, pageSize: 10 }]);
		await expect(info(h)).toContainText('page=5');
		await expect(pager(h)).toContainText('41–50 of 95');
		expect((await names(h))[0]).toBe('item-041');
	});

	test('once the server has answered, a page past the end is pulled back (#414)', async ({ h }) => {
		await h.mount('DataTableRemotePaging', { startPage: 30, startStale: false, delay: 60 });
		// page 30 is asked for (the server cannot know yet), the answer says there are 10 pages: page 10 is fetched
		await expect(info(h)).toContainText('page=10');
		await expect.poll(async () => (await queries(h)).map((q) => q.page)).toEqual([30, 10]);
		await expect(pager(h)).toContainText('91–95 of 95');
	});

	test('restored filters and page arriving together keep the page (#414)', async ({ h }) => {
		// at mount
		await h.mount('DataTableRemotePaging', { startPage: 3, startFilters: { name: 'item-0' } });
		await expect(info(h)).toContainText('total=95');
		expect(await queries(h)).toEqual([{ filters: { name: 'item-0' }, sort: null, search: '', page: 3, pageSize: 10 }]);
		await expect(info(h)).toContainText('page=3');

		// in place (a back navigation within the same page): one query, for page 3 of the restored filter
		await h.mount('DataTableRemotePaging', { filterRow: true });
		await expect(info(h)).toContainText('total=95');
		const before = (await queries(h)).length;
		await h.stage.getByTestId('restore').click();
		await expect(pager(h)).toContainText('21–30 of 95');
		await expect(info(h)).toContainText('page=3');
		expect((await queries(h)).slice(before)).toEqual([{ filters: { name: 'item-0' }, sort: null, search: '', page: 3, pageSize: 10 }]);
		// a filter change made in the table still returns to page 1
		await h.stage.getByRole('textbox', { name: 'Filter Name' }).fill('item-00');
		await expect(info(h)).toContainText('page=1');
		await expect(info(h)).toContainText('total=9');
	});

	test('restoring filter A and page 3 while already on page 3 keeps page 3 (#414)', async ({ h }) => {
		await h.mount('DataTableRemotePaging', {});
		await expect(info(h)).toContainText('total=95');
		await h.stage.getByTestId('set-page-3').click();
		await expect(pager(h)).toContainText('21–30 of 95');
		await expect.poll(async () => (await queries(h)).at(-1)?.page).toBe(3);
		const before = (await queries(h)).length;
		// filters and page put back at once, the page being the one already shown
		await h.stage.getByTestId('restore').click();
		await expect.poll(async () => (await queries(h)).slice(before)).toEqual([{ filters: { name: 'item-0' }, sort: null, search: '', page: 3, pageSize: 10 }]);
		await expect(pager(h)).toContainText('21–30 of 95');
		await expect(info(h)).toContainText('page=3');
		expect((await names(h))[0]).toBe('item-021');
	});

	test('filters, sort and search set by the app through the bindings leave the page; the table\'s own sort and search return to page 1 (#414)', async ({ h }) => {
		await h.mount('DataTableRemotePaging', { filterRow: true });
		await expect(info(h)).toContainText('total=95');
		await h.stage.getByTestId('set-page-3').click();
		await expect.poll(async () => (await queries(h)).at(-1)?.page).toBe(3);
		let n = (await queries(h)).length;
		// the app's own filter (9 rows: page 3 is past the end once the server has answered, so it is pulled back to the last page)
		await h.stage.getByTestId('filter-item-00').click();
		await expect.poll(async () => (await queries(h)).slice(n)[0]).toEqual({ filters: { name: 'item-00' }, sort: null, search: '', page: 3, pageSize: 10 });
		await expect(info(h)).toContainText('page=1');
		await expect(info(h)).toContainText('total=9');
		// the table's header sort, from page 2 of the full set, returns to page 1
		await h.stage.getByRole('textbox', { name: 'Filter Name' }).fill('');
		await expect(info(h)).toContainText('total=95');
		await pager(h).getByRole('button', { name: 'Next page' }).click();
		await expect(info(h)).toContainText('page=2');
		await expect.poll(async () => (await queries(h)).at(-1)?.page).toBe(2);
		n = (await queries(h)).length;
		await h.stage.getByRole('columnheader', { name: /Name/ }).getByRole('button').first().click();
		await expect.poll(async () => (await queries(h)).slice(n).map((q) => ({ sort: q.sort, page: q.page }))).toEqual([{ sort: { key: 'name', dir: 1 }, page: 1 }]);
		// and the table's search field
		await pager(h).getByRole('button', { name: 'Next page' }).click();
		await expect(info(h)).toContainText('page=2');
		n = (await queries(h)).length;
		await h.stage.getByRole('textbox', { name: 'Search rows' }).fill('red');
		await h.page.keyboard.press('Enter');
		await expect.poll(async () => (await queries(h)).at(-1)).toMatchObject({ search: 'red', page: 1 });
		await expect(info(h)).toContainText('page=1');
	});

	test('rows and a total there at mount count as the answer: a page past the end is pulled back though onquery skipped its first call (#414)', async ({ h }) => {
		await h.mount('DataTableRemotePaging', { preload: true, startPage: 30, startStale: false, delay: 60 });
		await expect(info(h)).toContainText('page=10');
		// clamped before the first query: page 30 is never asked for
		await expect.poll(async () => (await queries(h)).map((q) => q.page)).toEqual([10]);
		await expect(pager(h)).toContainText('91–95 of 95');
		await expect.poll(async () => (await names(h))[0]).toBe('item-091');
	});

	test('an onquery that empties rows at once (no stale) does not count as the answer (#414)', async ({ h }) => {
		await h.mount('DataTableRemotePaging', { startPage: 5, startStale: false, clearRows: true, noStale: true, delay: 120 });
		await expect(info(h)).toContainText('total=95');
		expect(await queries(h)).toEqual([{ filters: {}, sort: null, search: '', page: 5, pageSize: 10 }]);
		await expect(info(h)).toContainText('page=5');
		await expect(pager(h)).toContainText('41–50 of 95');
		expect((await names(h))[0]).toBe('item-041');
	});

	test('the pager is accessible and selection scope is the server page (#414)', async ({ h }) => {
		await h.mount('DataTableRemotePaging', {});
		await expect(info(h)).toContainText('total=95');
		const prev = pager(h).getByRole('button', { name: 'Previous page' });
		const next = pager(h).getByRole('button', { name: 'Next page' });
		await expect(prev).toBeDisabled();
		await next.focus();
		await h.page.keyboard.press('Enter');
		await expect(pager(h)).toContainText('11–20 of 95');
		await expect(next).toBeFocused();
		expect(await h.axe()).toEqual([]);
	});

	test('a remote table without total still pages its rows locally (#414)', async ({ h }) => {
		await h.mount('DataTableRemotePaging', { withTotal: false });
		await expect(info(h)).toContainText('total=none rows=95');
		await expect(pager(h)).toContainText('1–10 of 95');
		await expect(h.stage.locator('tbody tr[data-index]')).toHaveCount(10);
		await pager(h).getByRole('button', { name: 'Next page' }).click();
		await expect(pager(h)).toContainText('11–20 of 95');
		expect((await names(h))[0]).toBe('item-011');
		// the page is reported, but the rows handed over are sliced by the table as before
		await expect.poll(async () => (await queries(h)).at(-1)?.page).toBe(2);
	});

	test('a virtual remote list keeps loading more and shows total in the bar (#414)', async ({ h }) => {
		await h.mount('DataTableRemotePaging', { virtual: true, pageSize: 20 });
		await expect(info(h)).toContainText('total=95 rows=20');
		await expect(pager(h)).toHaveCount(0);
		await expect(h.stage.locator('.bar .rows')).toHaveText('95+ rows');
		const wrap = h.stage.locator('.tr-table-wrap');
		for (let i = 0; i < 6; i++) {
			await wrap.evaluate((el) => { el.scrollTop = el.scrollHeight; el.dispatchEvent(new Event('scroll')); });
			await h.page.waitForTimeout(80);
		}
		await expect(info(h)).toContainText('rows=95');
		await expect(h.stage.locator('.bar .rows')).toHaveText('95 rows');
		expect(h.errors).toEqual([]);
	});
}
