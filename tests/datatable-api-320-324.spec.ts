import { test, expect } from './fixtures';
import type { Harness } from './fixtures';
import { wanted } from './helpers';

// ───────────────────────────── DataTable app API: column visibility (#320), heading menu entries (#321), onfocusrow (#322),
// scroll a selected row into view (#323), quick search (#324)
type Opts = { props?: Record<string, unknown>; fns?: Record<string, string>; bind?: string[]; omit?: string[] };

const COLS = [
	{ key: 'id', header: 'ID', width: 70, type: 'number', sortable: true },
	{ key: 'name', header: 'Name', width: 160, sortable: true, filter: 'text' },
	{ key: 'team', header: 'Team', width: 120, filter: 'select' },
	{ key: 'note', header: 'Note', width: 120, hidden: true }
];
const makeRows = (n: number) =>
	Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `row-${i + 1}`, team: ['red', 'green', 'blue'][i % 3], note: `n${i + 1}` }));

const mount = (h: Harness, n: number, o: Opts = {}) =>
	h.mount('DataTable', { rows: n }, { ...o, props: { columns: COLS, rows: makeRows(n), pagination: false, ...o.props } });
const headers = (h: Harness) => h.stage.locator('thead tr:first-child th').allInnerTexts();
const KEY = 'dt-api-320';
const stored = (h: Harness) => h.page.evaluate((k) => localStorage.getItem(k), KEY);
const put = (h: Harness, v: unknown) => h.page.evaluate(([k, s]) => localStorage.setItem(k, s), [KEY, JSON.stringify(v)] as const);

if (wanted('DataTable'))
	test.describe('DataTable app API (#320-#324)', () => {
		test.beforeEach(async ({ h }) => { await h.page.evaluate(() => localStorage.clear()); });
		test.afterEach(async ({ h }) => { await h.page.evaluate(() => localStorage.clear()); });

		// ── #320 column visibility
		test('#320 Column.hidden starts hidden; bind:hiddenColumns follows the Columns menu and the app', async ({ h }) => {
			await mount(h, 5, { props: { columnMenu: true }, bind: ['hiddenColumns'] });
			expect(await headers(h)).toEqual(['ID', 'Name', 'Team']);
			expect(await h.val('hiddenColumns')).toEqual(['note']); // seeded from Column.hidden and written back
			await h.stage.getByRole('button', { name: 'Columns' }).click();
			const list = h.stage.getByRole('list', { name: 'Visible columns' });
			await expect(list.getByRole('checkbox', { name: 'Note' })).not.toBeChecked();
			await list.getByRole('checkbox', { name: 'Note' }).check();
			await expect.poll(() => h.val('hiddenColumns')).toEqual([]);
			expect(await headers(h)).toEqual(['ID', 'Name', 'Team', 'Note']);
			await list.getByRole('checkbox', { name: 'Team' }).uncheck();
			await expect.poll(() => h.val('hiddenColumns')).toEqual(['team']);
			await h.page.keyboard.press('Escape');

			// the app sets it
			await h.set('hiddenColumns', ['id', 'name', 'team']);
			await expect.poll(() => headers(h)).toEqual(['Note']);
			await h.stage.getByRole('button', { name: 'Columns' }).click();
			await expect(list.getByRole('checkbox', { name: 'Note' })).toBeDisabled(); // the last visible column cannot be hidden
			await h.page.keyboard.press('Escape');
			// hiding every column keeps the first one
			await h.set('hiddenColumns', ['id', 'name', 'team', 'note']);
			await expect.poll(() => headers(h)).toEqual(['ID']);
			await h.stage.getByRole('button', { name: 'Columns' }).click();
			await expect(list.getByRole('checkbox', { name: 'ID' })).toBeChecked();
			await expect(list.getByRole('checkbox', { name: 'ID' })).toBeDisabled();
			expect(h.errors).toEqual([]);
		});

		test('#320 a hiddenColumns passed at mount wins over Column.hidden', async ({ h }) => {
			await mount(h, 3, { props: { hiddenColumns: ['team'] } });
			expect(await headers(h)).toEqual(['ID', 'Name', 'Note']);
		});

		test('#320 persist: visibility round-trips with the widths', async ({ h }) => {
			await mount(h, 5, { props: { columnMenu: true, persist: KEY } });
			expect(await stored(h)).toBeNull(); // default visibility, no widths: nothing written
			await h.stage.getByRole('button', { name: 'Columns' }).click();
			const list = h.stage.getByRole('list', { name: 'Visible columns' });
			await list.getByRole('checkbox', { name: 'Note' }).check();
			await list.getByRole('checkbox', { name: 'Team' }).uncheck();
			await expect.poll(async () => JSON.parse((await stored(h)) ?? '{}')).toEqual({ widths: {}, shown: ['note'], hidden: ['team'] });
			await h.page.keyboard.press('Escape');
			await h.stage.getByRole('separator', { name: 'Resize Name column' }).focus();
			await h.page.keyboard.press('ArrowRight');
			await expect.poll(async () => JSON.parse((await stored(h)) ?? '{}')).toEqual({ widths: { name: 172 }, shown: ['note'], hidden: ['team'] });

			await h.reset();
			await mount(h, 5, { props: { columnMenu: true, persist: KEY }, bind: ['hiddenColumns'] });
			await expect.poll(() => headers(h)).toEqual(['ID', 'Name', 'Note']);
			expect(await h.val('hiddenColumns')).toEqual(['team']);
			expect(await h.stage.locator('colgroup col').nth(1).evaluate((e) => (e as HTMLElement).style.width)).toBe('172px');

			// back to the default visibility is still written (it differs from what is stored)
			await h.stage.getByRole('button', { name: 'Columns' }).click();
			await list.getByRole('checkbox', { name: 'Team' }).check();
			await list.getByRole('checkbox', { name: 'Note' }).uncheck();
			await expect.poll(async () => JSON.parse((await stored(h)) ?? '{}')).toEqual({ widths: { name: 172 }, shown: ['team'], hidden: ['note'] });
		});

		test('#320 persist: the old widths-only format still restores; Column.hidden applies', async ({ h }) => {
			await put(h, { name: 210, team: 'wide' });
			await mount(h, 5, { props: { persist: KEY } });
			await expect.poll(() => h.stage.locator('colgroup col').nth(1).evaluate((e) => (e as HTMLElement).style.width)).toBe('210px');
			expect(await headers(h)).toEqual(['ID', 'Name', 'Team']);
			await expect.poll(async () => JSON.parse((await stored(h)) ?? '{}')).toEqual({ widths: { name: 210 }, shown: [], hidden: [] }); // rewritten in the new format; no visibility choices
		});

		test('#320 persist: unknown keys are dropped, hiding every column keeps the first, a seeded hiddenColumns wins', async ({ h }) => {
			await put(h, { widths: { name: 200 }, hidden: ['gone', 'team', 7] });
			await mount(h, 3, { props: { persist: KEY } });
			await expect.poll(() => headers(h)).toEqual(['ID', 'Name']);
			await put(h, { widths: {}, hidden: ['id', 'name', 'team', 'note'] });
			await mount(h, 3, { props: { persist: KEY } });
			await expect.poll(() => headers(h)).toEqual(['ID']); // the last visible column is never hidden
			await put(h, { widths: {}, hidden: 'team' });
			await mount(h, 3, { props: { persist: KEY } });
			await expect.poll(() => headers(h)).toEqual(['ID', 'Name', 'Team']);
			await put(h, { widths: {}, hidden: ['team'] });
			await mount(h, 3, { props: { persist: KEY, hiddenColumns: ['id'] } });
			await expect.poll(() => headers(h)).toEqual(['Name', 'Team', 'Note']);
			await expect.poll(async () => JSON.parse((await stored(h)) ?? '{}').hidden).toContain('id');
			expect(h.errors).toEqual([]);
		});
			// ── #321 headerMenu
		const HM = `(ev) => (c) => c.key === 'team' ? [] : [{ label: 'Rename ' + c.header, icon: 'edit', onselect: () => ev('rename', c.key) }, { divider: true }, { label: 'Delete column', danger: true, onselect: () => ev('delete', c.key) }]`;
		test('#321 headerMenu entries open from a menu button on columns that have them, without filterable', async ({ h }) => {
			await mount(h, 4, { fns: { headerMenu: HM } });
			const T = h.stage;
			await expect(T.getByRole('button', { name: 'Team column menu' })).toHaveCount(0); // no entries: no button, no menu
			const btn = T.getByRole('button', { name: 'Name column menu' });
			await btn.click();
			const dlg = T.getByRole('dialog', { name: 'Name column menu' });
			await expect(dlg).toBeVisible();
			await expect(dlg.getByRole('menuitem', { name: 'Rename Name' })).toBeFocused();
			await expect(dlg.getByRole('button', { name: 'Sort ascending' })).toHaveCount(0); // no built-in entries without filterable="menu"
			await dlg.getByRole('menuitem', { name: 'Rename Name' }).click();
			await expect(dlg).toHaveCount(0);
			await expect(btn).toBeFocused();
			expect((await h.events('rename')).map((e) => e.args)).toEqual([['name']]);
			// keyboard: Shift+F10 on the heading's sort button, Escape closes
			await T.getByRole('button', { name: 'ID', exact: true }).focus();
			await h.page.keyboard.press('Shift+F10');
			const idm = T.getByRole('dialog', { name: 'ID column menu' });
			await expect(idm.getByRole('menuitem', { name: 'Rename ID' })).toBeFocused();
			await h.page.keyboard.press('ArrowDown');
			await h.page.keyboard.press('Enter');
			await expect(idm).toHaveCount(0);
			expect((await h.events('delete')).map((e) => e.args)).toEqual([['id']]);
			// right-click on a heading with entries opens it; the button toggles it shut
			await T.locator('thead th', { hasText: 'Name' }).first().click({ button: 'right' });
			await expect(T.getByRole('dialog', { name: 'Name column menu' })).toBeVisible();
			await btn.click();
			await expect(T.getByRole('dialog', { name: 'Name column menu' })).toHaveCount(0);
			expect(h.errors).toEqual([]);
		});

		test('#321 headerMenu entries come after the built-in sort, filter and hide entries, below a divider', async ({ h }) => {
			await mount(h, 4, { props: { filterable: 'menu', columnMenu: true }, fns: { headerMenu: HM } });
			const T = h.stage;
			await T.getByRole('button', { name: 'Name column menu' }).click();
			const dlg = T.getByRole('dialog', { name: 'Name column menu' });
			await expect(dlg.getByRole('button', { name: 'Sort ascending' })).toBeVisible();
			const order = await dlg.locator('.hsec').evaluateAll((els) => els.map((e) => (e.querySelector('[role="menu"]') ? 'app' : e.textContent!.trim().slice(0, 4))));
			expect(order).toEqual(['Sort', 'Filt', 'Hide', 'app']);
			const sep = await dlg.locator('.hsec.happ').evaluate((e) => getComputedStyle(e).borderTopStyle);
			expect(sep).toBe('solid'); // the divider between the built-in and the app entries
			await expect(dlg.getByRole('menu', { name: 'Name column menu' }).getByRole('separator')).toHaveCount(1); // the app's own divider
			await dlg.getByRole('menuitem', { name: 'Delete column' }).click();
			expect((await h.events('delete')).map((e) => e.args)).toEqual([['name']]);
			// a column with only built-in entries keeps the funnel; Team (a filter, no app entries) has no app section
			await T.getByRole('button', { name: 'Team column menu' }).click();
			await expect(T.getByRole('dialog', { name: 'Team column menu' }).getByRole('menu')).toHaveCount(0);
		});
			// ── #322 onfocusrow
		const focusIds = async (h: Harness) => (await h.events('focus')).map((e) => e.args[0]);
		test('#322 onfocusrow fires once per change of the focused row: cell clicks, arrows in cell mode, programmatic focus', async ({ h }) => {
			const cols = COLS.map((c) => (c.key === 'name' || c.key === 'team' ? { ...c, editable: true } : c));
			await mount(h, 6, { props: { columns: cols, selectable: true }, fns: { onfocusrow: '(ev) => (r) => ev("focus", r.id)' } });
			const rows = h.stage.locator('tbody tr[data-index]');
			await rows.nth(1).locator('td[data-ci="1"]').click(); // a cell click
			expect(await focusIds(h)).toEqual([2]);
			await rows.nth(1).locator('td[data-ci="2"]').click(); // another cell, same row: no new call
			expect(await focusIds(h)).toEqual([2]);
			await h.page.keyboard.press('ArrowDown'); // cell mode: down to the next row's cell
			await expect(rows.nth(2).locator('td[data-ci="2"]')).toBeFocused();
			expect(await focusIds(h)).toEqual([2, 3]);
			await h.page.keyboard.press('ArrowLeft'); // same row
			await h.page.keyboard.press('ArrowUp');
			await expect(rows.nth(1).locator('td[data-ci="1"]')).toBeFocused();
			expect(await focusIds(h)).toEqual([2, 3, 2]);
			await h.page.keyboard.press('Escape'); // back to the row itself: same row
			await expect(rows.nth(1)).toBeFocused();
			await h.page.keyboard.press('ArrowDown'); // row mode
			expect(await focusIds(h)).toEqual([2, 3, 2, 3]);
			await rows.nth(4).evaluate((el) => (el as HTMLElement).focus()); // programmatic
			expect(await focusIds(h)).toEqual([2, 3, 2, 3, 5]);
			await rows.nth(5).locator('input[type="checkbox"]').focus(); // an inner control is not the row
			expect(await focusIds(h)).toEqual([2, 3, 2, 3, 5]);
			await rows.nth(4).locator('td[data-ci="0"]').focus(); // same row again
			expect(await focusIds(h)).toEqual([2, 3, 2, 3, 5]);
		});
			// ── #323 an app-set `selected` scrolls into view; scrollToRow(key)
		/** Row `id` is rendered and fully inside the scroller, below the sticky header and above the floating pager. */
		const inView = (h: Harness, id: string) =>
			h.stage.locator('.tr-table-wrap').evaluate((w, id) => {
				const tr = [...w.querySelectorAll('tbody tr[data-index]')].find((t) => (t.querySelector('td[data-ci="0"]') as HTMLElement | null)?.innerText.trim() === id);
				if (!tr) return false;
				const r = tr.getBoundingClientRect(), v = w.getBoundingClientRect(), head = w.querySelector('thead')!.getBoundingClientRect().height;
				const pager = w.querySelector(':scope > .pager');
				return r.top >= v.top + head - 1 && r.bottom <= (pager ? pager.getBoundingClientRect().top : v.bottom) + 1;
			}, id);
		const scrollTo = (h: Harness, key: string) => h.page.evaluate((k) => (window as any).__h.call('scrollToRow', k), key) as Promise<boolean>;
		const scrollerTop = (h: Harness) => h.stage.locator('.tr-table-wrap').evaluate((w) => w.scrollTop);

		test('#323 virtual: an app-set selected row is scrolled into view without taking focus', async ({ h }) => {
			await mount(h, 400, { props: { virtual: true }, bind: ['selected'] });
			const copy = h.stage.getByRole('button', { name: 'Copy / Export' });
			await copy.focus();
			await h.set('selected', '300');
			await expect.poll(() => inView(h, '300')).toBe(true);
			await expect(h.stage.locator('tbody tr[data-active="true"]')).toHaveCount(1);
			await expect(copy).toBeFocused();
			// back up the list, then a row already in view does not move the scroller
			await h.set('selected', '12');
			await expect.poll(() => inView(h, '12')).toBe(true);
			const top = await scrollerTop(h);
			await h.set('selected', '13');
			await expect.poll(() => h.stage.locator('tbody tr[data-active="true"]').innerText()).toContain('13');
			expect(await scrollerTop(h)).toBe(top);
			await h.set('selected', undefined); // cleared: nothing to scroll to
			await h.set('selected', 'nope'); // unknown key: ignored
			expect(await scrollerTop(h)).toBe(top);
			expect(h.errors).toEqual([]);
		});

		test('#323 paged: an app-set selected row switches to its page; a selection made in the table does not', async ({ h }) => {
			await mount(h, 60, { props: { pagination: true, pageSize: 10 }, bind: ['selected'] });
			const T = h.stage;
			await h.set('selected', '40'); // the last row of page 4, under the floating pager unless scrolled
			await expect.poll(() => inView(h, '40')).toBe(true);
			await expect(T.locator('tbody tr[data-index="0"] td[data-ci="0"]')).toHaveText('31');
			await h.set('selected', '2');
			await expect.poll(() => inView(h, '2')).toBe(true);
			await expect(T.locator('tbody tr[data-index="0"] td[data-ci="0"]')).toHaveText('1');
			// the user clicks a row, then pages on: the table does not jump back to the selected row
			await T.locator('tbody tr[data-index="3"]').click();
			expect(await h.val('selected')).toBe('4');
			await T.getByRole('button', { name: 'Next page' }).click();
			await h.settle();
			await expect(T.locator('tbody tr[data-index="0"] td[data-ci="0"]')).toHaveText('11');
			// keys select too, and are the table's own
			await T.locator('tbody tr[data-index="2"]').focus();
			await h.page.keyboard.press('Space');
			expect(await h.val('selected')).toBe('13');
			await h.page.keyboard.press('Enter');
			await expect(T.locator('tbody tr[data-index="0"] td[data-ci="0"]')).toHaveText('11');
		});

		test('#323 scrollToRow(key): resolves whether the row exists; opens a collapsed group', async ({ h }) => {
			await mount(h, 60, { props: { groupBy: 'team' } });
			const T = h.stage;
			await T.locator('tbody tr.group', { hasText: 'blue' }).click(); // collapse blue
			await expect(T.locator('tbody tr.group[data-collapsed]')).toHaveCount(1);
			expect(await scrollTo(h, '60')).toBe(true); // 60 is blue
			await expect(T.locator('tbody tr.group[data-collapsed]')).toHaveCount(0);
			await expect.poll(() => inView(h, '60')).toBe(true);
			expect(await scrollTo(h, '1')).toBe(true);
			await expect.poll(() => inView(h, '1')).toBe(true);
			expect(await scrollTo(h, 'missing')).toBe(false);
			// a row the filters hide is not found
			await h.mount('DataTable', { rows: 10 }, { props: { columns: COLS, rows: makeRows(10), pagination: false, filters: { name: 'row-1' } } });
			expect(await scrollTo(h, '5')).toBe(false);
			expect(await scrollTo(h, '10')).toBe(true);
		});

		test('#323 scrollToRow(key) opens the collapsed tree parents of a nested row', async ({ h }) => {
			const rows = makeRows(30).map((r) => (r.id === 30 ? { ...r, kids: [{ id: 31, name: 'child', team: 'red', note: '', kids: [{ id: 32, name: 'grandchild', team: 'red', note: '' }] }] } : r));
			await mount(h, 30, { props: { rows }, fns: { getChildren: '(ev) => (r) => r.kids' }, bind: ['hiddenColumns'] });
			const T = h.stage;
			await expect(T.locator('tbody tr[data-index]')).toHaveCount(30);
			expect(await scrollTo(h, '32')).toBe(true);
			await expect(T.locator('tbody tr[data-index]')).toHaveCount(32);
			await expect.poll(() => inView(h, '32')).toBe(true);
			expect(await scrollTo(h, '99')).toBe(false); // searched the whole tree, not there
			await h.set('hiddenColumns', undefined); // unset: no column is hidden
			await expect.poll(() => headers(h)).toEqual(['ID', 'Name', 'Team', 'Note']);
			expect(await scrollTo(h, '1')).toBe(true);
			await expect.poll(() => inView(h, '1')).toBe(true);
			// a nested row the filters hide is not found, even though it is in the tree
			await mount(h, 30, { props: { rows, filters: { name: 'grandchild' } }, fns: { getChildren: '(ev) => (r) => r.kids' } });
			await expect(T.locator('tbody tr[data-index]')).toHaveCount(3);
			expect(await scrollTo(h, '31')).toBe(true); // the parent of a match stays
			await expect(T.locator('tbody tr[data-index]')).toHaveCount(3);
			expect(await scrollTo(h, '5')).toBe(false);
		});
			// ── #324 quick search
		const SROWS = [
			{ id: 1, name: 'Élodie', team: 'red', note: 'n1' },
			{ id: 2, name: 'elodie', team: 'green', note: 'n2' },
			{ id: 3, name: 'Zoë', team: 'red', note: 'n3' },
			{ id: 1234, name: 'Big', team: 'blue', note: 'n4' },
			{ id: 5, name: 'ELOISE', team: 'red', note: 'hidden-only' }
		];
		const ids = (h: Harness) => h.stage.locator('tbody tr[data-index] td[data-ci="0"]').allInnerTexts();
		test('#324 search matches visible display text, ignoring case and accents', async ({ h }) => {
			await mount(h, 5, { props: { rows: SROWS, locale: 'en-US' , search: '' }, bind: ['search', 'hiddenColumns'] });
			await h.set('search', 'ELO');
			await expect.poll(() => ids(h)).toEqual(['1', '2', '5']);
			await h.set('search', '  zoe ');
			await expect.poll(() => ids(h)).toEqual(['3']);
			await h.set('search', 'élô');
			await expect.poll(() => ids(h)).toEqual(['1', '2', '5']);
			await h.set('search', '1,234'); // the display text (Column.type number, locale), not the raw value
			await expect.poll(() => ids(h)).toEqual(['1,234']);
			await h.set('search', 'hidden-only'); // a hidden column is not searched
			await expect.poll(() => ids(h)).toEqual([]);
			await expect(h.stage.getByText('No matching rows')).toBeVisible();
			await h.set('hiddenColumns', []);
			await expect.poll(() => ids(h)).toEqual(['5']);
			await h.set('search', '');
			await expect.poll(() => ids(h)).toEqual(['1', '2', '3', '1,234', '5']);
		});

		test('#324 search combines with the column filters and the sort, and returns to the first page', async ({ h }) => {
			await mount(h, 5, { props: { rows: SROWS, filters: { team: ['red'] }, sort: { key: 'id', dir: -1 } , search: '' }, bind: ['search'] });
			await expect.poll(() => ids(h)).toEqual(['5', '3', '1']);
			await h.set('search', 'elo');
			await expect.poll(() => ids(h)).toEqual(['5', '1']);
			await h.mount('DataTable', { rows: 60 }, { props: { columns: COLS, rows: makeRows(60), pagination: true, pageSize: 10 , search: '' }, bind: ['search'] });
			const T = h.stage;
			await T.getByRole('button', { name: 'Next page' }).click();
			await T.getByRole('button', { name: 'Next page' }).click();
			await expect(T.locator('tbody tr[data-index="0"] td[data-ci="0"]')).toHaveText('21');
			await h.set('search', 'row-2'); // row-2, row-20…row-29: two pages
			await expect(T.locator('tbody tr[data-index="0"] td[data-ci="0"]')).toHaveText('2');
			await expect(T.locator('tbody tr[data-index]')).toHaveCount(10);
		});

		test('#324 a tree keeps the parents of matching rows; remote only reports the search', async ({ h }) => {
			const rows = [{ id: 1, name: 'parent', team: 'red', note: '', kids: [{ id: 2, name: 'needle', team: 'red', note: '' }] }, { id: 3, name: 'other', team: 'red', note: '' }];
			await mount(h, 2, { props: { rows, search: 'NEEDLE' }, fns: { getChildren: '(ev) => (r) => r.kids' } });
			await expect.poll(() => ids(h)).toEqual(['1', '2']);
			await mount(h, 5, { props: { rows: SROWS, remote: true, searchable: true , search: '' }, bind: ['search'] });
			await h.stage.getByRole('textbox', { name: 'Search rows' }).fill('zoe');
			await h.page.keyboard.press('Enter');
			expect(await h.val('search')).toBe('zoe');
			expect(await ids(h)).toHaveLength(5); // the data source filters
		});

		test('#324 searchable: a toolbar search field, debounced, at once on Enter or clear; follows the prop', async ({ h }) => {
			await mount(h, 5, { props: { rows: SROWS, searchable: true, columnMenu: true, filterDelay: 400 , search: '' }, bind: ['search'] });
			const T = h.stage;
			const field = T.getByRole('textbox', { name: 'Search rows' });
			await expect(field).toHaveAttribute('placeholder', 'Search…');
			expect(await T.locator('.bar').evaluate((b) => !!b.querySelector('.qs') && !!b.querySelector('button[aria-haspopup="true"]'))).toBe(true); // beside the Columns menu
			await field.fill('zoe');
			expect(await h.val('search')).toBe(''); // still debouncing
			await expect.poll(() => h.val('search')).toBe('zoe');
			await expect.poll(() => ids(h)).toEqual(['3']);
			await field.fill('big');
			await h.page.keyboard.press('Enter'); // at once
			expect(await h.val('search')).toBe('big');
			await expect.poll(() => ids(h)).toEqual(['1,234']);
			await T.getByRole('button', { name: 'Clear search' }).click();
			expect(await h.val('search')).toBe('');
			await expect(field).toHaveValue('');
			await expect.poll(() => ids(h)).toHaveLength(5);
			await h.set('search', 'elo'); // the app sets it: the field follows
			await expect(field).toHaveValue('elo');
			await expect.poll(() => ids(h)).toEqual(['1', '2', '5']);
			expect(await h.audit()).toEqual([]);
		});

		test('#324 the search field labels are translatable', async ({ h }) => {
			await h.mount('DataTable', { rows: 7, labels: true, searchable: true, pagination: false });
			const T = h.stage;
			const field = T.getByRole('textbox', { name: 'Rechercher dans les lignes' });
			await expect(field).toHaveAttribute('placeholder', 'Rechercher…');
			await field.fill('row-1');
			await expect(T.getByRole('button', { name: 'Effacer la recherche' })).toBeVisible();
		});
	});
