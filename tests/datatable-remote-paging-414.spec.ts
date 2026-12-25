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
		await h.mount('DataTableRemotePaging', {});
		await expect(info(h)).toContainText('total=95');
		await h.stage.getByTestId('set-page-3').click();
		await expect(pager(h)).toContainText('21–30 of 95');
		await expect.poll(async () => (await queries(h)).at(-1)?.page).toBe(3);
		const before = (await queries(h)).length;

		await h.stage.getByTestId('filter-item-00').click();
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
