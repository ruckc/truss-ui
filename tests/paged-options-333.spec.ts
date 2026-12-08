import { test, expect, type Harness } from './fixtures';

const KINDS = ['Combobox', 'MultiSelect'] as const;
type Kind = (typeof KINDS)[number];

const list = (h: Harness) => h.stage.getByRole('listbox');
const input = (h: Harness) => h.stage.getByRole('combobox');
const scroller = (h: Harness) => h.stage.locator('[role="listbox"]');

// ───── the wheel-scroll regression: hovering a row of a virtualized list must not pull the list back to it
// rows with a description are taller than the estimate, so they are measured as they render (what re-aimed the list at the hovered row)
const many = Array.from({ length: 400 }, (_, i) => ({ value: `s${i}`, label: `Static ${i + 1}`, description: `Row ${i + 1}` }));
for (const kind of KINDS) {
	test(`${kind}: on a virtualized static list, scrollTop sticks after hovering a row`, async ({ h }) => {
		await h.mount(kind, {}, { props: { options: many, ...(kind === 'MultiSelect' ? { value: [] } : {}) } });
		await input(h).click();
		await expect(list(h)).toBeVisible();
		await h.settle(500); // past the opening scroll's settle window
		const row = h.stage.getByRole('option', { name: 'Static 3', exact: true });
		await row.hover();
		await row.hover({ position: { x: 20, y: 10 } });
		await expect(row).toHaveAttribute('data-active', 'true');
		// right after the hover, setting scrollTop sticks (the hover used to aim the list at the row and pull it back)
		await scroller(h).evaluate((el) => { el.scrollTop = 3000; });
		await h.settle(250);
		expect(await scroller(h).evaluate((el) => el.scrollTop)).toBeGreaterThan(2900); // rows measured above the viewport may nudge it a little, never back
		// the wheel, with the pointer drifting onto the rows that pass under it, scrolls on and stays
		await h.page.mouse.wheel(0, 1500);
		await expect.poll(() => scroller(h).evaluate((el) => el.scrollTop)).toBeGreaterThan(4000);
		const box = (await scroller(h).boundingBox())!;
		await h.page.mouse.move(box.x + 30, box.y + 60);
		await scroller(h).evaluate((el) => { el.scrollTop += 2000; });
		await h.settle(250);
		expect(await scroller(h).evaluate((el) => el.scrollTop)).toBeGreaterThan(6000);
		// the keyboard still brings the active option into view
		await scroller(h).evaluate((el) => { el.scrollTop = 0; });
		await h.settle(100);
		await input(h).press('ArrowDown');
		const active = h.stage.locator('[role="option"][data-active="true"]');
		await expect(active).toBeInViewport();
	});
}

// ───── #333: paged loadOptions. The harness `paged` loader serves 1,240 items ("Item 0001"…) in pages of 50, steered by window.__paged.
type Ctl = { delay?: number; delays?: Record<string, number>; fail?: boolean; mode?: 'cursor' | 'offset' | 'bare' };
type Call = { query: string; cursor?: string; offset: number; aborted: boolean };
const ctl = (h: Harness, c: Ctl = {}) =>
	h.page.evaluate((c) => { (window as any).__paged = { delay: 0, delays: {}, fail: false, mode: 'cursor', calls: [], resolved: [], ...c }; }, c);
const tune = (h: Harness, c: Ctl) => h.page.evaluate((c) => Object.assign((window as any).__paged, c), c);
const calls = (h: Harness): Promise<Call[]> => h.page.evaluate(() => (window as any).__paged.calls);
const resolved = (h: Harness): Promise<string[][]> => h.page.evaluate(() => (window as any).__paged.resolved);
const count = (h: Harness) => h.stage.locator('.tr-option-count');
const moreRow = (h: Harness) => h.stage.locator('.more');
const retryRow = (h: Harness) => h.stage.getByRole('option', { name: /Couldn’t load options\. Retry/ });
const activeRow = (h: Harness) => h.stage.locator('[role="option"][data-active="true"]');
const toEnd = (h: Harness) => scroller(h).evaluate((el) => { el.scrollTop = el.scrollHeight; });
const empty = (kind: Kind) => (kind === 'MultiSelect' ? { value: [] } : {});
const mountPaged = async (h: Harness, kind: Kind, c: Ctl = {}, combo: Record<string, unknown> = {}) => {
	await ctl(h, c);
	await h.mount(kind, { async: true, loader: 'paged', ...empty(kind), ...combo });
};
const openList = async (h: Harness) => { await input(h).click(); await expect(list(h)).toBeVisible(); };

for (const kind of KINDS) {
	test.describe(`${kind} · paged loadOptions (#333)`, () => {
		test('the first page loads with offset 0 and the count reads the total', async ({ h }) => {
			await mountPaged(h, kind);
			await openList(h);
			await expect(count(h)).toHaveText('Showing 50 of 1,240');
			expect((await calls(h)).map(({ query, cursor, offset }) => ({ query, cursor, offset }))).toEqual([{ query: '', cursor: undefined, offset: 0 }]);
			// a paged list is virtualized from the first page, and its rows count the whole result
			await expect(h.stage.getByRole('option').first()).toHaveAttribute('aria-setsize', '1240');
			await expect(moreRow(h)).toHaveCount(0);
			expect(h.errors).toEqual([]);
		});

		test('wheel-scrolling to the end loads the next page with the cursor and the count follows', async ({ h }) => {
			await mountPaged(h, kind);
			await openList(h);
			await expect(count(h)).toHaveText('Showing 50 of 1,240');
			await scroller(h).hover();
			await expect(async () => {
				await h.page.mouse.wheel(0, 2000);
				await expect(count(h)).toHaveText('Showing 100 of 1,240', { timeout: 500 });
			}).toPass();
			expect((await calls(h))[1]).toMatchObject({ query: '', cursor: '50', offset: 50 });
			// further down, further pages
			await expect(async () => {
				await h.page.mouse.wheel(0, 2000);
				await expect(count(h)).toHaveText('Showing 150 of 1,240', { timeout: 500 });
			}).toPass();
			expect((await calls(h))[2]).toMatchObject({ cursor: '100', offset: 100 });
		});

		test('offset paging (a total, no cursor) and cursor paging without a total', async ({ h }) => {
			await mountPaged(h, kind, { mode: 'offset' });
			await openList(h);
			await expect(count(h)).toHaveText('Showing 50 of 1,240');
			await toEnd(h);
			await expect(count(h)).toHaveText('Showing 100 of 1,240');
			expect((await calls(h))[1]).toEqual({ query: '', offset: 50, aborted: false });
			await h.reset();
			await mountPaged(h, kind, { mode: 'bare' });
			await openList(h);
			await expect(count(h)).toHaveText('50 options');
			await toEnd(h);
			await expect(count(h)).toHaveText('100 options');
			expect((await calls(h))[1]).toMatchObject({ cursor: '50', offset: 50 });
		});

		test('ArrowDown onto the last loaded option, or End, loads the next page', async ({ h }) => {
			await mountPaged(h, kind);
			await openList(h);
			await expect(count(h)).toHaveText('Showing 50 of 1,240');
			for (let i = 0; i < 49; i++) await input(h).press('ArrowDown');
			await expect(activeRow(h)).toHaveText('Item 0050');
			await expect(count(h)).toHaveText('Showing 100 of 1,240');
			await input(h).press('ArrowDown');
			await expect(activeRow(h)).toHaveText('Item 0051');
			await expect(input(h)).toHaveAttribute('aria-activedescendant', /-list-opt-50$/);
			// End jumps to the last loaded option and loads on; while a page loads, ArrowDown waits on the last option
			await tune(h, { delay: 300 });
			await input(h).press('End');
			await expect(activeRow(h)).toHaveText('Item 0100');
			await expect(moreRow(h)).toBeVisible();
			await input(h).press('ArrowDown');
			await expect(activeRow(h)).toHaveText('Item 0100');
			await expect(count(h)).toHaveText('Showing 150 of 1,240');
			await input(h).press('ArrowDown');
			await expect(activeRow(h)).toHaveText('Item 0101');
			await input(h).press('ArrowUp');
			await expect(activeRow(h)).toHaveText('Item 0100');
		});

		test('a loading row ends the list while a page loads', async ({ h }) => {
			await mountPaged(h, kind);
			await openList(h);
			await expect(count(h)).toHaveText('Showing 50 of 1,240');
			await tune(h, { delay: 400 });
			await toEnd(h);
			await expect(moreRow(h)).toHaveText('Loading more…');
			await expect(moreRow(h)).toHaveAttribute('role', 'presentation');
			await expect(list(h)).toHaveAttribute('aria-busy', 'true');
			// the list still counts what is loaded while the next page is on its way
			await expect(count(h)).toHaveText('Showing 50 of 1,240');
			await expect(moreRow(h)).toHaveCount(0);
			await expect(count(h)).toHaveText('Showing 100 of 1,240');
			await expect(list(h)).not.toHaveAttribute('aria-busy', 'true');
		});

		test('a new query aborts the page in flight; late answers for old queries are dropped', async ({ h }) => {
			await mountPaged(h, kind);
			await openList(h);
			await expect(count(h)).toHaveText('Showing 50 of 1,240');
			// page 2 of "" is slow; typing "item 01" (fast) aborts it
			await tune(h, { delay: 500, delays: { 'item 01': 0, 'item 1': 500, 'item 12': 0 } });
			await toEnd(h);
			await expect(moreRow(h)).toBeVisible();
			await input(h).fill('item 01');
			await expect(count(h)).toHaveText('Showing 50 of 100');
			await expect(moreRow(h)).toHaveCount(0);
			await h.settle(700); // the old page answers now, and must not be appended
			await expect(count(h)).toHaveText('Showing 50 of 100');
			await expect(h.stage.getByRole('option', { name: 'Item 0051', exact: true })).toHaveCount(0);
			let c = await calls(h);
			expect(c.find((x) => x.query === '' && x.offset === 50)?.aborted).toBe(true);
			// the new query started again from the first page
			expect(c.find((x) => x.query === 'item 01')).toMatchObject({ offset: 0 });
			expect(c.find((x) => x.query === 'item 01')?.cursor).toBeUndefined();
			// a slow first page for an old query loses to a newer one
			await input(h).fill('item 1');
			await h.settle(80);
			await input(h).fill('item 12');
			await expect(count(h)).toHaveText('41 matches');
			await h.settle(600);
			await expect(count(h)).toHaveText('41 matches');
			await expect(h.stage.getByRole('option').first()).toHaveText('Item 1200');
			c = await calls(h);
			expect(c.find((x) => x.query === 'item 1')?.aborted).toBe(true);
		});

		test('a failed page shows a retry row; the pointer or the keyboard retries it', async ({ h }) => {
			await mountPaged(h, kind);
			await openList(h);
			await expect(count(h)).toHaveText('Showing 50 of 1,240');
			await tune(h, { fail: true });
			await toEnd(h);
			await expect(retryRow(h)).toBeVisible();
			await expect(moreRow(h)).toHaveCount(0);
			// scrolling on does not hammer a failing source
			const n = (await calls(h)).length;
			await scroller(h).evaluate((el) => { el.scrollTop -= 100; el.scrollTop = el.scrollHeight; });
			await h.settle(100);
			expect((await calls(h)).length).toBe(n);
			await tune(h, { fail: false });
			await retryRow(h).click();
			await expect(count(h)).toHaveText('Showing 100 of 1,240');
			await expect(retryRow(h)).toHaveCount(0);
			// again, by keyboard: End, ArrowDown onto the retry row, Enter
			await tune(h, { fail: true });
			await input(h).press('End');
			await expect(retryRow(h)).toBeVisible();
			await input(h).press('ArrowDown');
			await expect(retryRow(h)).toHaveAttribute('data-active', 'true');
			await expect(input(h)).toHaveAttribute('aria-activedescendant', /-list-opt-100$/);
			await tune(h, { fail: false });
			await input(h).press('Enter');
			await expect(count(h)).toHaveText('Showing 150 of 1,240');
			await expect(activeRow(h)).toHaveText('Item 0101');
			expect(await h.val('value')).toEqual(kind === 'MultiSelect' ? [] : undefined);
		});

		test('a failed first page shows only the retry row', async ({ h }) => {
			await mountPaged(h, kind, { fail: true });
			await openList(h);
			await expect(retryRow(h)).toBeVisible();
			await expect(h.stage.getByText('No matches')).toHaveCount(0);
			await expect(h.stage.getByRole('option')).toHaveCount(1);
			await expect(h.stage.locator('[role="status"]')).toHaveText('Couldn’t load options.');
			await tune(h, { fail: false });
			await input(h).press('ArrowDown');
			await expect(input(h)).toHaveAttribute('aria-activedescendant', /-list-opt-0$/);
			await input(h).press('Enter');
			await expect(count(h)).toHaveText('Showing 50 of 1,240');
			await expect(h.stage.getByRole('option').first()).toHaveText('Item 0001');
		});

		test('the end of the data stops loading', async ({ h }) => {
			await mountPaged(h, kind);
			await openList(h);
			await input(h).fill('item 11'); // Item 1100 to Item 1199: two pages
			await expect(count(h)).toHaveText('Showing 50 of 100');
			await toEnd(h);
			await expect(count(h)).toHaveText('100 matches');
			await toEnd(h);
			await input(h).press('End');
			await input(h).press('ArrowDown');
			await h.settle(150);
			expect((await calls(h)).filter((x) => x.query === 'item 11').length).toBe(2);
			await expect(moreRow(h)).toHaveCount(0);
			// a single short page never pages
			await input(h).fill('item 12');
			await expect(count(h)).toHaveText('41 matches');
			await toEnd(h);
			await h.settle(150);
			expect((await calls(h)).filter((x) => x.query === 'item 12').length).toBe(1);
		});

		test('French labels for the loading and retry rows', async ({ h }) => {
			await mountPaged(h, kind, {}, { labels: true });
			await openList(h);
			await expect(count(h)).toHaveText('50 sur 1 240');
			// the loading row only lives while the page loads: long enough that a slow runner still sees it
			await tune(h, { delay: 2000 });
			await toEnd(h);
			await expect(moreRow(h)).toHaveText('Chargement de la suite…');
			await expect(count(h)).toHaveText('100 sur 1 240');
			await tune(h, { delay: 0, fail: true });
			await toEnd(h);
			await expect(h.stage.getByRole('option', { name: 'Impossible de charger les options. Réessayer' })).toBeVisible();
		});

		test('a two-argument loader works as before: one page, no paging', async ({ h }) => {
			// the stock harness loader takes (query) only and returns a plain array
			await h.mount(kind, { async: true, ...empty(kind) });
			await openList(h);
			await expect(h.stage.getByRole('option')).toHaveCount(4);
			await toEnd(h);
			await input(h).press('End');
			await h.settle(100);
			await expect(h.stage.getByRole('option')).toHaveCount(4);
			await h.reset();
			// (query, signal) returning a total above what it sent ("keep typing"): it ignores the page, so the repeat adds nothing and paging stops
			await h.mount(kind, { async: true, ...empty(kind) }, {
				fns: { loadOptions: `(ev) => async (q, signal) => { ev('load', q, signal instanceof AbortSignal); return { options: [{ value: 'x', label: 'X' }, { value: 'y', label: 'Y' }], total: 300 }; }` }
			});
			await openList(h);
			await expect(count(h)).toHaveText('Showing 2 of 300');
			await h.settle(150);
			await expect(h.stage.getByRole('option')).toHaveCount(2);
			expect((await h.events('load')).length).toBeLessThanOrEqual(2);
			expect((await h.events('load'))[0].args).toEqual(['', true]);
		});
	});
}

test.describe('resolveLabels (#333)', () => {
	test('MultiSelect: chips of values outside the loaded pages show their labels, asked once in a batch', async ({ h }) => {
		await mountPaged(h, 'MultiSelect', {}, { value: ['p900', 'p1200', 'zzz'], resolve: true });
		await expect(h.stage.getByRole('button', { name: 'Remove Item 0900' })).toBeVisible();
		await expect(h.stage.getByRole('button', { name: 'Remove Item 1200' })).toBeVisible();
		// a value the lookup does not know keeps its raw text
		await expect(h.stage.getByRole('button', { name: 'Remove zzz' })).toBeVisible();
		expect(await resolved(h)).toEqual([['p900', 'p1200', 'zzz']]);
		// a value set from outside is resolved on its own; a value picked from a page is already known
		await h.set('value', ['p900', 'p1200', 'zzz', 'p1100']);
		await expect(h.stage.getByRole('button', { name: 'Remove Item 1100' })).toBeVisible();
		await openList(h);
		await h.stage.getByRole('option', { name: 'Item 0002', exact: true }).click();
		await expect(h.stage.getByRole('button', { name: 'Remove Item 0002' })).toBeVisible();
		await h.settle(50);
		expect(await resolved(h)).toEqual([['p900', 'p1200', 'zzz'], ['p1100']]);
	});

	test('Combobox: the input shows the label of a value outside the loaded pages', async ({ h }) => {
		await mountPaged(h, 'Combobox', {}, { value: 'p1000', resolve: true });
		await expect(input(h)).toHaveValue('Item 1000');
		expect(await resolved(h)).toEqual([['p1000']]);
		await h.set('value', 'p1001');
		await expect(input(h)).toHaveValue('Item 1001');
		await h.set('value', 'p1000'); // cached
		await expect(input(h)).toHaveValue('Item 1000');
		expect(await resolved(h)).toEqual([['p1000'], ['p1001']]);
		await h.set('value', undefined);
		await expect(input(h)).toHaveValue('');
		// a failing lookup leaves the raw value
		await h.page.evaluate(() => { (window as any).__paged.resolved = null; });
		await h.set('value', 'p5');
		await expect(input(h)).toHaveValue('p5');
	});
});

test('MultiSelect keepQuery keeps every loaded page after a pick', async ({ h }) => {
	await mountPaged(h, 'MultiSelect', {}, { keepQuery: true });
	await openList(h);
	await input(h).fill('item 0');
	await expect(count(h)).toHaveText('Showing 50 of 999');
	await h.settle(450); // past the new list's scroll-to-active settle window, which a programmatic scroll does not end (a wheel does)
	await toEnd(h);
	await expect(count(h)).toHaveText('Showing 100 of 999');
	const before = (await calls(h)).length;
	const top = await scroller(h).evaluate((el) => el.scrollTop);
	await h.stage.getByRole('option', { name: 'Item 0045', exact: true }).click();
	expect(await h.val('value')).toEqual(['p45']);
	await expect(input(h)).toHaveValue('item 0');
	await expect(count(h)).toHaveText('Showing 100 of 999');
	expect(Math.abs((await scroller(h).evaluate((el) => el.scrollTop)) - top)).toBeLessThan(40);
	expect((await calls(h)).length).toBe(before);
	// and the next page still follows on
	await toEnd(h);
	await expect(count(h)).toHaveText('Showing 150 of 999');
});

test('axe: a paged list with its loading row and its retry row', async ({ h }) => {
	for (const kind of KINDS) {
		await mountPaged(h, kind);
		await openList(h);
		await expect(count(h)).toHaveText('Showing 50 of 1,240');
		await tune(h, { delay: 3000 });
		await toEnd(h);
		await expect(moreRow(h)).toBeVisible();
		expect(await h.axe()).toEqual([]);
		await h.reset();
		await mountPaged(h, kind, { fail: true });
		await openList(h);
		await expect(retryRow(h)).toBeVisible();
		expect(await h.axe()).toEqual([]);
		await h.reset();
	}
});
