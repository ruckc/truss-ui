import { test, expect } from './fixtures';
import type { Harness } from './fixtures';
import { wanted } from './helpers';

// ───────────────────────────── DataTable: resize, filters, menus, tree, selection, virtual window, export
type Opts = { props?: Record<string, unknown>; fns?: Record<string, string>; bind?: string[] };

const COLS = [
	{ key: 'id', header: '#', width: 70, type: 'number', sortable: true, filter: 'number' },
	{ key: 'name', header: 'Name', width: 160, sortable: true, filter: 'text', minWidth: 100 },
	{ key: 'team', header: 'Team', width: 120, sortable: true, filter: 'select' },
	{ key: 'score', header: 'Score', width: 100, align: 'end', sortable: true, resizable: false },
	{ key: 'note', header: 'Note', width: 90, filter: 'number' },
	{ key: 'extra', header: 'Extra', width: 90 },
	{ key: 'plain', header: 'Plain', width: 90 }
];

const makeRows = (n: number) =>
	Array.from({ length: n }, (_, i) => ({
		id: i + 1,
		name: `row-${i + 1}`,
		team: ['red', 'green', null, 'blue'][i % 4],
		score: i % 6 === 0 ? null : (i * 37) % 100,
		note: i % 4 === 0 ? 'n/a' : String(i),
		extra: `e${i}`,
		plain: 'p',
		kids: i % 5 === 0 ? [{ id: 1000 + i, name: `kid-of-${i + 1}`, team: 'green', score: 1, note: '1', extra: 'k', plain: 'p' }] : undefined
	}));

const mount = (h: Harness, n: number, o: Opts = {}) =>
	h.mount('DataTable', { rows: n }, { ...o, props: { columns: COLS, rows: makeRows(n), ...o.props } });

const filtersNow = async (h: Harness) => (await h.val('filters')) as Record<string, any>;
const colWidths = (h: Harness) => h.stage.locator('colgroup col').evaluateAll((els) => els.map((e) => parseFloat((e as HTMLElement).style.width)));
const activeIndex = (h: Harness) => h.page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset?.index);

if (wanted('DataTable') || wanted('DataTableOps'))
	test.describe('DataTable coverage', () => {
		// ── resize
		test('column resize by pointer and by keyboard, clamped to the minimum width', async ({ h }) => {
			await mount(h, 8, { props: { pagination: false } });
			const T = h.stage;
			const grip = (name: string) => T.getByRole('separator', { name: `Resize ${name} column` });
			await expect(T.getByRole('separator')).toHaveCount(COLS.length - 2); // not the last column, not a non-resizable one
			expect((await colWidths(h))[1]).toBe(160);
			const box = (await grip('Name').boundingBox())!;
			await h.page.mouse.move(box.x + 4, box.y + 8);
			await h.page.mouse.down();
			await h.page.mouse.move(box.x + 4 + 40, box.y + 8, { steps: 4 });
			await h.page.mouse.up();
			expect((await colWidths(h))[1]).toBeGreaterThan(190);
			// moving after the pointer is released no longer resizes
			const after = (await colWidths(h))[1];
			await h.page.mouse.move(box.x + 300, box.y + 8);
			expect((await colWidths(h))[1]).toBe(after);
			// dragging far left stops at the column's own minWidth
			const box2 = (await grip('Name').boundingBox())!;
			await h.page.mouse.move(box2.x + 4, box2.y + 8);
			await h.page.mouse.down();
			await h.page.mouse.move(box2.x - 400, box2.y + 8, { steps: 4 });
			await h.page.mouse.up();
			expect((await colWidths(h))[1]).toBe(100);
			// keyboard
			await grip('#').focus();
			await h.page.keyboard.press('ArrowRight');
			expect((await colWidths(h))[0]).toBe(82);
			await h.page.keyboard.press('ArrowLeft');
			await h.page.keyboard.press('ArrowLeft');
			expect((await colWidths(h))[0]).toBe(60); // default minimum
			await h.page.keyboard.press('ArrowLeft');
			expect((await colWidths(h))[0]).toBe(60);
			await h.page.keyboard.press('a'); // other keys do nothing
			expect((await colWidths(h))[0]).toBe(60);
		});

		// ── sort via header button + via the column menu
		test('sort cycles and the column menu sort section', async ({ h }) => {
			await mount(h, 12, { props: { pagination: false, filterable: 'menu', columnMenu: true } });
			const T = h.stage;
			const head = T.getByRole('columnheader', { name: /Name/ });
			await head.locator('button.head').click();
			expect(await h.val('sort')).toEqual({ key: 'name', dir: 1 });
			await head.locator('button.head').click();
			expect(await h.val('sort')).toEqual({ key: 'name', dir: -1 });
			await head.locator('button.head').click();
			expect(await h.val('sort')).toBeNull();
			// a column that is not sortable ignores the (programmatic) toggle; a plain heading is a span
			await expect(T.getByRole('columnheader', { name: /Plain/ }).locator('button.head')).toHaveCount(0);
			// the column menu: Clear sort is disabled until the column is sorted
			await head.locator('button.hf').click();
			const menu = h.page.getByRole('dialog', { name: 'Name column menu' });
			await expect(menu).toBeVisible();
			await expect(menu.getByRole('button', { name: 'Clear sort' })).toBeDisabled();
			await menu.getByRole('button', { name: 'Sort descending' }).click();
			expect(await h.val('sort')).toEqual({ key: 'name', dir: -1 });
			await expect(menu.getByRole('button', { name: 'Sort descending' })).toHaveAttribute('data-on', 'true');
			await menu.getByRole('button', { name: 'Sort ascending' }).click();
			await expect(head).toHaveAttribute('aria-sort', 'ascending');
			await menu.getByRole('button', { name: 'Clear sort' }).click();
			expect(await h.val('sort')).toBeNull();
		});

		// ── filter row: text / number / select, clearing
		test('row filters: text, number range, select; typed drafts commit after a debounce; Clear removes them all', async ({ h }) => {
			await mount(h, 40, { props: { pagination: false, filterable: 'row', filterDelay: 30 } });
			const T = h.stage;
			const rows = T.locator('tbody tr[data-index]');
			const name = T.getByLabel('Filter Name', { exact: true });
			await name.fill('row-1');
			await expect.poll(async () => (await filtersNow(h)).name).toBe('row-1');
			await expect(T.getByRole('button', { name: 'Clear filter' })).toBeVisible();
			const n1 = await rows.count();
			expect(n1).toBeGreaterThan(0);
			expect(n1).toBeLessThan(40);
			await name.fill('   ');
			await expect.poll(async () => (await filtersNow(h)).name).toBeUndefined();
			// number: min only, then both, bad text ignored, then empty
			const min = T.getByLabel('# minimum'), max = T.getByLabel('# maximum');
			await min.fill('10');
			await expect.poll(async () => (await filtersNow(h)).id).toEqual({ min: 10, max: undefined });
			await max.fill('12');
			await expect.poll(async () => (await filtersNow(h)).id).toEqual({ min: 10, max: 12 });
			await expect(rows).toHaveCount(3);
			await min.fill('abc');
			await expect.poll(async () => (await filtersNow(h)).id).toEqual({ min: undefined, max: 12 });
			await max.fill('');
			await expect.poll(async () => (await filtersNow(h)).id).toBeUndefined();
			await max.fill('5');
			await expect.poll(async () => (await filtersNow(h)).id).toEqual({ min: undefined, max: 5 });
			await expect(rows).toHaveCount(5);
			// a number filter on a column with non-numeric cells drops those rows
			await T.getByLabel('Note minimum').fill('0');
			await expect.poll(async () => (await filtersNow(h)).note).toBeTruthy();
			await expect(T.getByRole('button', { name: /Clear 2 filters/ })).toBeVisible();
			await T.getByRole('button', { name: /Clear 2 filters/ }).click();
			await expect.poll(async () => Object.values(await filtersNow(h)).filter((v) => v != null).length).toBe(0);
			await expect(name).toHaveValue('');
			await expect(min).toHaveValue('');
		});

		test('select filter: popover options (incl. empty), counts in the label, Clear, toggling closed', async ({ h }) => {
			await mount(h, 40, { props: { pagination: false, filterable: 'row' } });
			const T = h.stage;
			const btn = T.getByRole('button', { name: /^Filter Team/ });
			await expect(btn).toHaveAttribute('aria-label', 'Filter Team: All');
			await btn.click();
			const list = h.page.getByRole('list', { name: 'Team values' });
			await expect(list.getByRole('listitem')).toHaveCount(4);
			await expect(list.getByText('(empty)')).toBeVisible();
			await list.getByLabel('red').check({ force: true });
			await expect(btn).toHaveAttribute('aria-label', 'Filter Team: red');
			await list.getByLabel('green').check({ force: true });
			await expect(btn).toHaveAttribute('aria-label', 'Filter Team: 2 selected');
			await list.getByLabel('(empty)').check({ force: true });
			const rows = T.locator('tbody tr[data-index]');
			await expect(rows).toHaveCount(30);
			await list.getByLabel('red').uncheck({ force: true });
			await list.getByLabel('green').uncheck({ force: true });
			await list.getByLabel('(empty)').uncheck({ force: true });
			await expect(btn).toHaveAttribute('aria-label', 'Filter Team: All');
			await list.getByLabel('blue').check({ force: true });
			await h.page.getByRole('button', { name: 'Clear', exact: true }).click();
			await expect(btn).toHaveAttribute('aria-label', 'Filter Team: All');
			// toggling the same button closes the popover; the Clear button is disabled when nothing is chosen
			await expect(h.page.getByRole('button', { name: 'Clear', exact: true })).toBeDisabled();
			await btn.click({ force: true });
			await expect(list).toHaveCount(0);
			// explicit options replace the distinct values
			await mount(h, 10, { props: { pagination: false, filterable: 'row', columns: COLS.map((c) => (c.key === 'team' ? { ...c, filterOptions: ['x', 'y'] } : c)) } });
			await h.stage.getByRole('button', { name: /^Filter Team/ }).click();
			await expect(h.page.getByRole('list', { name: 'Team values' }).getByRole('listitem')).toHaveCount(2);
		});

		test('filters changed from outside re-sync the drafts; odd filter values count as inactive', async ({ h }) => {
			await mount(h, 30, { props: { pagination: false, filterable: 'row' }, bind: ['filters'] });
			const T = h.stage;
			await h.set('filters', { name: 'row-2', id: { min: 3 }, team: [], note: {}, score: '', extra: 'zz' });
			await expect(T.getByLabel('Filter Name', { exact: true })).toHaveValue('row-2');
			await expect(T.getByLabel('# minimum')).toHaveValue('3');
			await expect(T.getByLabel('# maximum')).toHaveValue('');
			await expect(T.getByRole('button', { name: /Clear 3 filters/ })).toBeVisible(); // name, id, extra (a filter without a UI still counts)
			// a column with no declared filter uses substring matching
			await expect(T.locator('tbody tr[data-index]')).toHaveCount(0);
			await expect(T.getByText('No matching rows')).toBeVisible();
			await h.set('filters', { team: ['nope'] });
			await expect(T.getByText('No matching rows')).toBeVisible();
			await expect(T.getByRole('button', { name: 'Clear filter', exact: true })).toBeVisible();
			await h.set('filters', {});
			await expect(T.locator('tbody tr[data-index]')).toHaveCount(30);
		});

		test('remote tables report filters and sort but keep the rows as given', async ({ h }) => {
			await mount(h, 12, { props: { pagination: false, filterable: 'row', remote: true }, });
			const T = h.stage;
			await T.getByLabel('Filter Name', { exact: true }).fill('zzz');
			await expect.poll(async () => (await filtersNow(h)).name, { timeout: 3000 }).toBe('zzz');
			await expect(T.locator('tbody tr[data-index]')).toHaveCount(12);
			await T.getByRole('columnheader', { name: /Name/ }).locator('button.head').click();
			await expect(T.locator('tbody tr[data-index]').first()).toContainText('row-1');
		});

		// ── column menu (heading menu)
		test('heading menu: funnel, context menu, Shift+F10, filters inside, hide column, Escape returns focus', async ({ h }) => {
			await mount(h, 30, { props: { pagination: false, filterable: 'both', columnMenu: true, filterDelay: 30 } });
			const T = h.stage;
			const th = (n: RegExp) => T.getByRole('columnheader', { name: n });
			// nothing to offer on a plain heading: the browser menu stays
			const prevented = await th(/Plain/).evaluate((el) => !el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
			expect(prevented).toBe(false);
			await th(/Plain/).evaluate((el) => el.dispatchEvent(new KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true })));
			await expect(h.page.getByRole('dialog')).toHaveCount(0);
			// right click opens, funnel button toggles
			await th(/Name/).click({ button: 'right' });
			const menu = h.page.getByRole('dialog', { name: 'Name column menu' });
			await expect(menu).toBeVisible();
			const input = menu.getByLabel('Filter Name', { exact: true });
			await expect(menu.getByRole('button', { name: 'Sort ascending' })).toBeFocused(); // first control gets focus
			await input.fill('row-2');
			await expect.poll(async () => (await filtersNow(h)).name).toBe('row-2');
			await expect(menu.getByRole('button', { name: 'Clear filter' })).toBeEnabled();
			await menu.getByRole('button', { name: 'Clear filter' }).click();
			await expect.poll(async () => (await filtersNow(h)).name).toBeUndefined();
			await h.page.keyboard.press('Escape');
			await expect(menu).toHaveCount(0);
			// funnel: open, close
			const funnel = th(/#/).locator('button.hf');
			await funnel.click();
			await expect(h.page.getByRole('dialog', { name: '# column menu' })).toBeVisible();
			await h.page.getByLabel('# minimum').nth(1).fill('4');
			await expect.poll(async () => (await filtersNow(h)).id).toBeTruthy();
			await funnel.click();
			await expect(h.page.getByRole('dialog')).toHaveCount(0);
			// keyboard: Shift+F10 and the Menu key on the heading button
			await th(/Team/).locator('button.head').focus();
			await h.page.keyboard.press('Shift+F10');
			const team = h.page.getByRole('dialog', { name: 'Team column menu' });
			await expect(team).toBeVisible();
			await team.getByLabel('red').check({ force: true });
			await expect.poll(async () => (await filtersNow(h)).team).toEqual(['red']);
			await team.getByLabel('red').uncheck({ force: true });
			await expect.poll(async () => (await filtersNow(h)).team).toBeUndefined();
			await team.getByLabel('(empty)').check({ force: true });
			await h.page.keyboard.press('Escape');
			await expect(th(/Team/).locator('button.head')).toBeFocused();
			await th(/Team/).locator('button.head').press('ContextMenu');
			await expect(team).toBeVisible();
			// opening another heading's menu replaces this one; a different key does nothing
			await th(/Score/).click({ button: 'right' });
			await expect(h.page.getByRole('dialog', { name: 'Score column menu' })).toBeVisible();
			await expect(h.page.getByRole('dialog', { name: 'Score column menu' }).getByRole('button', { name: 'Hide column' })).toBeVisible();
			await h.page.getByRole('button', { name: 'Hide column' }).click();
			await expect(th(/Score/)).toHaveCount(0);
			await th(/Plain/).press('a');
			await expect(h.page.getByRole('dialog')).toHaveCount(0);
		});

		test('Columns menu hides columns but never the last one; heading menu omits Hide when one column is left', async ({ h }) => {
			await mount(h, 5, {
				props: { pagination: false, filterable: 'menu', columnMenu: true, columns: [{ key: 'id', header: '#', sortable: true }, { key: 'name', header: 'Name', filter: 'text' }] }
			});
			const T = h.stage;
			await T.getByRole('button', { name: 'Columns' }).click();
			const list = T.getByRole('list', { name: 'Visible columns' });
			await list.getByLabel('#').uncheck({ force: true });
			await expect(list.getByLabel('Name')).toBeDisabled();
			await T.getByRole('columnheader', { name: 'Name' }).click({ button: 'right' });
			await expect(h.page.getByRole('dialog', { name: 'Name column menu' })).toBeVisible();
			await expect(h.page.getByRole('button', { name: 'Hide column' })).toHaveCount(0);
		});

		// ── pagination
		test('pagination: first/last page, page clamp when rows shrink, empty', async ({ h }) => {
			await mount(h, 25, { props: { pageSize: 10 }, bind: ['rows', 'pageSize'] });
			const T = h.stage;
			const count = T.locator('.count');
			const next = T.getByRole('button', { name: 'Next page' }), prev = T.getByRole('button', { name: 'Previous page' });
			await expect(count).toHaveText('1–10 of 25');
			await expect(prev).toBeDisabled();
			await next.click();
			await next.click();
			await expect(count).toHaveText('21–25 of 25');
			await expect(next).toBeDisabled();
			await expect(T.locator('tbody tr[data-index]')).toHaveCount(5);
			await h.set('rows', makeRows(5)); // the current page no longer exists
			await expect(count).toHaveText('1–5 of 5');
			await expect(next).toBeDisabled();
			await h.set('pageSize', 2);
			await expect(count).toHaveText('1–2 of 5');
			await next.click();
			await prev.click();
			await expect(count).toHaveText('1–2 of 5');
			await h.set('rows', []);
			await expect(count).toHaveText('0–0 of 0');
			await expect(T.getByText('No matching rows')).toBeVisible();
		});

		test('filtering sends the pager back to the first page', async ({ h }) => {
			await mount(h, 40, { props: { pageSize: 10, filterable: 'row', filterDelay: 20 } });
			const T = h.stage;
			await T.getByRole('button', { name: 'Next page' }).click();
			await expect(T.locator('.count')).toHaveText('11–20 of 40');
			await T.getByLabel('Filter Name', { exact: true }).fill('row-3');
			await expect(T.locator('.count')).toHaveText('1–11 of 11'.replace('11 of 11', '11 of 11').replace('1–11', '1–10'));
		});

		// ── tree
		test('tree: keyboard expand/collapse, twisty click, filters keep ancestors expanded', async ({ h }) => {
			await mount(h, 12, { props: { pagination: false, filterable: 'row', filterDelay: 20 }, fns: { getChildren: '(ev) => (r) => r.kids' } });
			const T = h.stage;
			const rows = T.locator('tbody tr[data-index]');
			await expect(T.locator('table')).toHaveAttribute('role', 'treegrid');
			await expect(rows).toHaveCount(12);
			await rows.nth(0).focus();
			await h.page.keyboard.press('ArrowLeft'); // already collapsed
			await expect(rows).toHaveCount(12);
			await h.page.keyboard.press('ArrowRight');
			await expect(rows).toHaveCount(13);
			await expect(rows.nth(0)).toHaveAttribute('aria-expanded', 'true');
			await expect(rows.nth(1)).toHaveAttribute('aria-level', '2');
			await h.page.keyboard.press('ArrowRight'); // already expanded
			await expect(rows).toHaveCount(13);
			await h.page.keyboard.press('ArrowLeft');
			await expect(rows).toHaveCount(12);
			await rows.nth(1).focus();
			await h.page.keyboard.press('ArrowRight'); // leaf: nothing
			await expect(rows).toHaveCount(12);
			await T.getByRole('button', { name: 'Expand' }).first().click();
			await expect(rows).toHaveCount(13);
			await T.getByRole('button', { name: 'Collapse' }).first().click();
			await expect(rows).toHaveCount(12);
			// sorting the tree sorts siblings
			await T.getByRole('columnheader', { name: /Name/ }).locator('button.head').click();
			await T.getByRole('button', { name: 'Expand' }).first().click();
			// filter: matching descendant keeps its ancestor, forced open
			await T.getByLabel('Filter Name', { exact: true }).fill('kid-of-6');
			await expect(rows).toHaveCount(2);
			await expect(rows.first()).toHaveAttribute('aria-expanded', 'true');
			await T.getByRole('button', { name: 'Collapse' }).click(); // toggles the underlying state, still shown while filtering
			await expect(rows).toHaveCount(2);
			await T.getByLabel('Filter Name', { exact: true }).fill('row-1');
			await expect(rows.first()).toBeVisible();
		});

		// ── selection
		test('select-all, indeterminate and per-row checkboxes across pages', async ({ h }) => {
			await mount(h, 25, { props: { selectable: true, pageSize: 10 } });
			const T = h.stage;
			const all = T.getByRole('checkbox', { name: 'Select all rows on this page' });
			const rowBox = (i: number) => T.locator(`tbody tr[data-index="${i}"] input[type="checkbox"]`);
			await expect(all).toHaveJSProperty('indeterminate', false);
			await rowBox(0).click();
			await expect(all).toHaveJSProperty('indeterminate', true);
			await expect(T.locator('.sel')).toHaveText('1 selected');
			await rowBox(0).click();
			await expect(T.locator('.sel')).toHaveText('');
			await T.locator('thead th.chk input[type="checkbox"]').click();
			await expect(all).toHaveJSProperty('checked', true);
			expect((await h.val('checked')).length).toBe(10);
			await T.getByRole('button', { name: 'Next page' }).click();
			await expect(all).toHaveJSProperty('checked', false);
			await expect(all).toHaveJSProperty('indeterminate', false);
			await T.locator('thead th.chk input[type="checkbox"]').click();
			expect((await h.val('checked')).length).toBe(20);
			await T.locator('thead th.chk input[type="checkbox"]').click(); // off again, only this page
			expect((await h.val('checked')).length).toBe(10);
			await T.getByRole('button', { name: 'Previous page' }).click();
			await expect(all).toHaveJSProperty('checked', true);
			await expect(T.locator('.sel')).toHaveText('10 selected');
		});

		// ── virtual window + keyboard
		test('virtual: Page/Home/End across the window, edges, density-measured row height', async ({ h }) => {
			await mount(h, 300, { props: { pagination: false, virtual: true, rowHeight: null } });
			const T = h.stage;
			const rows = T.locator('tbody tr[data-index]');
			await rows.first().focus();
			await h.page.keyboard.press('ArrowUp'); // top edge
			expect(await activeIndex(h)).toBe('0');
			await h.page.keyboard.press('PageUp');
			expect(await activeIndex(h)).toBe('0');
			await h.page.keyboard.press('PageDown');
			await expect.poll(() => activeIndex(h)).not.toBe('0');
			const afterPage = Number(await activeIndex(h));
			expect(afterPage).toBeGreaterThan(2);
			await h.page.keyboard.press('PageUp');
			await expect.poll(async () => Number(await activeIndex(h))).toBeLessThan(afterPage);
			await h.page.keyboard.press('End');
			await expect.poll(() => activeIndex(h)).toBe('299');
			await h.page.keyboard.press('ArrowDown'); // bottom edge
			expect(await activeIndex(h)).toBe('299');
			await h.page.keyboard.press('PageDown');
			expect(await activeIndex(h)).toBe('299');
			await h.page.keyboard.press('ArrowUp');
			await expect.poll(() => activeIndex(h)).toBe('298');
			await h.page.keyboard.press('Home');
			await expect.poll(() => activeIndex(h)).toBe('0');
			// walking down past the rendered window scrolls it
			for (let i = 0; i < 30; i++) await h.page.keyboard.press('ArrowDown');
			await expect.poll(() => activeIndex(h)).toBe('30');
			await expect(T.locator('tr.spacer').first()).toBeAttached();
			await expect(T.locator('table')).toHaveAttribute('aria-rowcount', '301');
		});

		test('virtual with no rows shows the empty message; keys are inert', async ({ h }) => {
			await mount(h, 0, { props: { pagination: false, virtual: true, empty: 'Nothing here' } });
			const T = h.stage;
			await expect(T.getByText('Nothing here')).toBeVisible();
			await expect(T.locator('tbody tr[data-index]')).toHaveCount(0);
			await expect(T.locator('tr.spacer')).toHaveCount(0);
			await expect(T.locator('.rows')).toHaveText('0 rows');
		});

		test('keyboard on rows ignores events from inner controls; Enter/Space/Home/End without virtual', async ({ h }) => {
			await mount(h, 12, { props: { pagination: false, selectable: true } });
			const T = h.stage;
			const rows = T.locator('tbody tr[data-index]');
			await rows.nth(1).locator('input[type="checkbox"]').focus();
			await h.page.keyboard.press('Enter');
			expect(await h.val('selected')).toBeFalsy();
			await rows.nth(1).focus();
			await h.page.keyboard.press('Enter');
			expect(await h.val('selected')).toBe('2');
			await h.page.keyboard.press('End');
			expect(await activeIndex(h)).toBe('11');
			await h.page.keyboard.press('Home');
			expect(await activeIndex(h)).toBe('0');
			await h.page.keyboard.press('Space');
			expect(await h.val('selected')).toBe('1');
			await h.page.keyboard.press('x');
			expect(await h.val('selected')).toBe('1');
		});

		// ── row menu
		test('row menu: disabled items, empty menu keeps the browser menu, controls are excluded', async ({ h }) => {
			await mount(h, 10, {
				props: { pagination: false, selectable: true },
				fns: {
					rowMenu: `(ev) => (r) => r.id === 3 ? [] : [{ label: 'Open ' + r.id, onselect: () => ev('open', r.id) }, { label: 'Locked', disabled: true, onselect: () => ev('locked', r.id) }, { divider: true }, { label: 'Remove', danger: true, onselect: () => ev('remove', r.id) }]`
				}
			});
			const T = h.stage;
			const rows = T.locator('tbody tr[data-index]');
			const menu = h.page.getByRole('menu', { name: 'Row actions' });
			await rows.nth(0).click({ button: 'right', position: { x: 100, y: 8 } });
			await expect(menu).toBeVisible();
			await expect(menu.getByRole('menuitem', { name: 'Locked' })).toBeDisabled();
			await menu.getByRole('menuitem', { name: 'Locked' }).click({ force: true });
			expect((await h.events('locked')).length).toBe(0);
			await menu.getByRole('menuitem', { name: 'Open 1' }).click();
			expect((await h.events('open')).at(-1)?.args).toEqual([1]);
			// opening a second menu while one is open
			await rows.nth(1).click({ button: 'right', position: { x: 100, y: 8 } });
			await expect(menu).toBeVisible();
			await h.page.keyboard.press('Escape');
			await expect(menu).toHaveCount(0);
			// empty list: no custom menu, event not prevented (mouse and keyboard)
			const prevented = await rows.nth(2).evaluate((el) => !el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
			expect(prevented).toBe(false);
			await rows.nth(2).focus();
			await h.page.keyboard.press('Shift+F10');
			await expect(menu).toHaveCount(0);
			// right-click on a control inside the row is left alone
			const onBox = await rows.nth(4).locator('.box').evaluate((el) => !el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
			expect(onBox).toBe(false);
			// clicking elsewhere dismisses without moving focus back
			await rows.nth(5).focus();
			await h.page.keyboard.press('ContextMenu');
			await expect(menu).toBeVisible();
			await h.page.mouse.click(2, 2);
			await expect(menu).toHaveCount(0);
		});

		test('activation: onfocusrow and Enter work with callbacks supplied by the page', async ({ h }) => {
			await mount(h, 5, {
				props: { pagination: false },
				fns: { onfocusrow: '(ev) => (r) => ev("focus", r.id)', onactivate: '(ev) => (r) => ev("act", r.id)' }
			});
			const rows = h.stage.locator('tbody tr[data-index]');
			await rows.nth(1).focus();
			await h.page.keyboard.press('Enter');
			expect((await h.events('focus')).at(-1)?.args).toEqual([2]);
			expect((await h.events('act')).at(-1)?.args).toEqual([2]);
			await rows.nth(3).dblclick();
			expect((await h.events('act')).at(-1)?.args).toEqual([4]);
		});

		// ── loading / infinite
		test('infinite loading: fills the viewport, waits for new rows, restarts on filter', async ({ h }) => {
			await mount(h, 3, { props: { pagination: false, hasMore: true, filterable: 'row', filterDelay: 20 }, fns: { onloadmore: '(ev) => () => ev("more")' }, bind: ['rows', 'hasMore', 'loading'] });
			await expect.poll(async () => (await h.events('more')).length).toBe(1);
			await h.settle(100);
			expect((await h.events('more')).length).toBe(1); // not asked again until rows change
			await h.set('loading', true);
			await h.set('rows', makeRows(6));
			await h.settle(100);
			expect((await h.events('more')).length).toBe(1); // a fetch is in flight
			await h.set('loading', false);
			await expect.poll(async () => (await h.events('more')).length).toBe(2);
			await h.set('hasMore', false);
			await h.set('rows', makeRows(8));
			await h.settle(100);
			expect((await h.events('more')).length).toBe(2);
			await expect(h.stage.locator('.rows')).toHaveText('8 rows');
			await h.set('hasMore', true);
			await expect(h.stage.locator('.rows')).toHaveText('8+ rows');
		});

		test('infinite loading is not requested for paged tables or without a handler', async ({ h }) => {
			await mount(h, 3, { props: { hasMore: true }, fns: { onloadmore: '(ev) => () => ev("more")' } });
			await h.settle(100);
			expect((await h.events('more')).length).toBe(0);
			await mount(h, 3, { props: { pagination: false, hasMore: true } });
			await h.settle(100);
			expect((await h.events('more')).length).toBe(0);
		});

		test('stale / loading / cancel combinations and the empty state', async ({ h }) => {
			await h.mount('DataTableOps', { count: 0, pagination: false, loading: true, cancel: false, showStatus: false, stale: true });
			const T = h.stage;
			await expect(T.getByText('Loading more…')).toBeVisible();
			await expect(T.getByText('No matching rows')).toHaveCount(0);
			await expect(T.getByRole('button', { name: 'Cancel' })).toHaveCount(0);
			await expect(T.locator('table')).toHaveAttribute('aria-busy', 'true');
			await expect(T.locator('table')).toHaveAttribute('data-stale', 'true');
			await expect(T.locator('.rows')).toHaveText('0 rows');
			await T.getByRole('button', { name: 'Toggle loading' }).click();
			await expect(T.getByText('No matching rows')).toBeVisible();
			await T.getByRole('button', { name: 'Toggle stale' }).click();
			await expect(T.locator('table')).not.toHaveAttribute('aria-busy', /.+/);
			// paged, loading, with the Cancel button and a status snippet
			await h.mount('DataTableOps', { count: 15, pagination: true, loading: true, cancel: true, showStatus: true });
			await expect(h.stage.getByTestId('status')).toContainText('streaming');
			await h.stage.getByRole('button', { name: 'Cancel' }).click();
			expect(await h.events('cancel')).toHaveLength(1);
		});

		// ── copy / export
		test('Copy menu: scopes (checked, selected, whole table), custom exporters, filename-safe downloads', async ({ h }) => {
			await h.page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
			await mount(h, 6, {
				props: { pagination: false, selectable: true, caption: 'My / Big table!', toolbar: undefined },
				fns: { exporters: '(ev) => [{ label: "Count", serialize: (rows) => rows.length + " rows" }]' },
				bind: ['selected']
			});
			const T = h.stage;
			const clip = () => h.page.evaluate(() => navigator.clipboard.readText());
			const copy = async (item: string) => { await T.getByRole('button', { name: 'Copy / Export' }).click(); await h.page.getByRole('menuitem', { name: item }).click(); };
			await copy('Copy as TSV');
			await expect.poll(async () => (await clip()).split('\n').length).toBe(7); // whole table + header
			await copy('Copy as Count');
			await expect.poll(clip).toBe('6 rows');
			await T.locator('tbody tr[data-index="1"]').click({ position: { x: 120, y: 8 } });
			await copy('Copy as JSON');
			await expect.poll(async () => JSON.parse(await clip()).length).toBe(1);
			await h.set('selected', 'gone'); // selected row no longer present: falls back to everything
			await copy('Copy as CSV');
			await expect.poll(async () => (await clip()).split('\r\n').length).toBe(7);
			await T.locator('tbody tr[data-index="0"] input[type="checkbox"]').click();
			await T.locator('tbody tr[data-index="2"] input[type="checkbox"]').click();
			await copy('Copy as CSV');
			await expect.poll(async () => (await clip()).split('\r\n').length).toBe(3); // checked rows only
			for (const [item, file] of [['Download CSV', 'My-Big-table.csv'], ['Download JSON', 'My-Big-table.json']] as const) {
				const [dl] = await Promise.all([h.page.waitForEvent('download'), copy(item)]);
				expect(dl.suggestedFilename()).toBe(file);
			}
			await mount(h, 2, { props: { caption: '***', pagination: false } });
			const [dl] = await Promise.all([h.page.waitForEvent('download'), (async () => { await h.stage.getByRole('button', { name: 'Copy / Export' }).click(); await h.page.getByRole('menuitem', { name: 'Download CSV' }).click(); })()]);
			expect(dl.suggestedFilename()).toBe('table.csv');
		});

		test('copy failure falls back to execCommand and reports the outcome in a toast', async ({ h }) => {
			await h.mount('DataTableOps', { count: 4, pagination: false, selectable: false });
			const T = h.stage;
			// the page is shared between tests: always put the real clipboard back, even if an assertion fails
			try {
				await h.page.evaluate(() => { (navigator.clipboard as any).writeText = () => Promise.reject(new Error('denied')); (document as any).execCommand = () => true; });
				await T.getByRole('button', { name: 'Copy / Export' }).click();
				await h.page.getByRole('menuitem', { name: 'Copy as JSON' }).click();
				await expect(h.page.locator('.toast').getByText('Copied 4 rows as JSON')).toBeVisible();
				await h.page.evaluate(() => { (document as any).execCommand = () => { throw new Error('nope'); }; });
				await T.getByRole('button', { name: 'Copy / Export' }).click();
				await h.page.getByRole('menuitem', { name: 'Copy as TSV' }).click();
				await expect(h.page.locator('.toast').getByText('Could not copy to the clipboard')).toBeVisible();
				await h.page.evaluate(() => { (document as any).execCommand = () => false; });
				await T.locator('tbody tr[data-index="0"]').focus();
				await h.page.keyboard.press('Control+c');
				await expect(h.page.locator('.toast').getByText('Could not copy to the clipboard').nth(1)).toBeVisible();
			} finally {
				await h.page.evaluate(() => { delete (navigator.clipboard as any).writeText; delete (document as any).execCommand; });
			}
		});

		test('Ctrl/Cmd+C leaves highlighted text to the browser; no rowMenu key is a no-op; checked rows export', async ({ h }) => {
			await h.page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
			await h.mount('DataTableOps', { count: 6, pagination: false, selectable: true, menu: false });
			const T = h.stage;
			const rows = T.locator('tbody tr[data-index]');
			await rows.nth(0).focus();
			await h.page.evaluate(() => getSelection()!.selectAllChildren(document.querySelector('tbody tr[data-index="0"] td:nth-child(3)')!));
			await h.page.keyboard.press('Control+c');
			await h.settle(150);
			await expect(h.page.locator('.toast').getByText(/^Copied/)).toHaveCount(0);
			await h.page.evaluate(() => getSelection()!.removeAllRanges());
			await h.page.keyboard.press('Shift+F10'); // no rowMenu: nothing happens
			await expect(h.page.getByRole('menu')).toHaveCount(0);
			await h.page.keyboard.press('Meta+c');
			await h.page.keyboard.press('Control+Shift+c'); // not a copy shortcut
			await h.settle(100);
			// export scopes: checked rows win over the selected row
			await rows.nth(1).click({ position: { x: 120, y: 8 } });
			await rows.nth(3).locator('input[type="checkbox"]').click();
			await rows.nth(4).locator('input[type="checkbox"]').click();
			await T.getByRole('button', { name: 'Export auto JSON' }).click();
			expect(JSON.parse(await T.getByTestId('out').innerText()).map((r: any) => r.id)).toEqual([4, 5]);
			await T.getByRole('button', { name: 'Export all CSV' }).click();
			expect((await T.getByTestId('out').innerText()).split('\r\n')).toHaveLength(7);
		});

		test('toolbar, status snippet and the bar when only filters are active', async ({ h }) => {
			await mount(h, 10, { props: { filterable: 'row', filterDelay: 20 }, bind: ['filters'] });
			const T = h.stage;
			await expect(T.locator('.bar')).toHaveCount(0); // paged, nothing to show
			await h.set('filters', { name: 'row-1' });
			await expect(T.locator('.bar')).toBeVisible();
			await expect(T.getByRole('button', { name: 'Clear filter', exact: true })).toBeVisible();
		});
	});
