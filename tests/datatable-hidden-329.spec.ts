import { test, expect } from './fixtures';
import type { Harness } from './fixtures';
import { wanted } from './helpers';

// DataTable #329: Column.hidden applies to a column the first time it appears; persist stores per-column user choices
const BASE = [
	{ key: 'id', header: 'ID', width: 70 },
	{ key: 'name', header: 'Name', width: 160 }
];
const LATE = { key: 'note', header: 'Note', width: 120, hidden: true };
const rows = Array.from({ length: 3 }, (_, i) => ({ id: i + 1, name: `row-${i + 1}`, note: `n${i + 1}`, extra: 'x' }));
const KEY = 'dt-hidden-329';
const mount = (h: Harness, columns: unknown[], props: Record<string, unknown> = {}) =>
	h.mount('DataTable', { rows: 3 }, { props: { columns, rows, pagination: false, columnMenu: true, ...props }, bind: ['hiddenColumns', 'columns'] });
const headers = (h: Harness) => h.stage.locator('thead tr:first-child th').allInnerTexts();
const stored = (h: Harness) => h.page.evaluate((k) => localStorage.getItem(k), KEY);
const put = (h: Harness, v: unknown) => h.page.evaluate(([k, s]) => localStorage.setItem(k, s), [KEY, JSON.stringify(v)] as const);
const COLS = [...BASE, LATE];

if (wanted('DataTable'))
	test.describe('DataTable Column.hidden for later columns (#329)', () => {
		test.beforeEach(async ({ h }) => { await h.page.evaluate(() => localStorage.clear()); });
		test.afterEach(async ({ h }) => { await h.page.evaluate(() => localStorage.clear()); });

		test('a column added later with hidden: true starts hidden, and the binding follows', async ({ h }) => {
			await mount(h, BASE, { persist: KEY });
			expect(await h.val('hiddenColumns')).toEqual([]);
			expect(await stored(h)).toBeNull();
			await h.set('columns', COLS);
			await expect.poll(() => h.val('hiddenColumns')).toEqual(['note']);
			expect(await headers(h)).toEqual(['ID', 'Name']);
			expect(await stored(h)).toBeNull(); // still the defaults: storage untouched
			await h.set('columns', [...COLS, { key: 'extra', header: 'Extra', hidden: true }]);
			await expect.poll(() => h.val('hiddenColumns')).toEqual(['note', 'extra']);
		});

		test('a user-shown hidden column stays shown after a remount; untouched columns keep their default', async ({ h }) => {
			await mount(h, COLS, { persist: KEY });
			await h.stage.getByRole('button', { name: 'Columns' }).click();
			await h.stage.getByRole('list', { name: 'Visible columns' }).getByRole('checkbox', { name: 'Note' }).check();
			await expect.poll(async () => JSON.parse((await stored(h)) ?? '{}')).toEqual({ widths: {}, shown: ['note'], hidden: [] });
			await h.reset();
			await mount(h, BASE, { persist: KEY });
			await h.set('columns', [...COLS, { key: 'extra', header: 'Extra', hidden: true }]);
			await expect.poll(() => headers(h)).toEqual(['ID', 'Name', 'Note']);
			expect(await h.val('hiddenColumns')).toEqual(['extra']);
		});

		test('widths-only data (1.61) no longer overrides Column.hidden', async ({ h }) => {
			await put(h, { name: 210 });
			await mount(h, COLS, { persist: KEY });
			await expect.poll(() => h.stage.locator('colgroup col').nth(1).evaluate((e) => (e as HTMLElement).style.width)).toBe('210px');
			expect(await headers(h)).toEqual(['ID', 'Name']);
			expect(await h.val('hiddenColumns')).toEqual(['note']);
		});

		test('the 1.62 { widths, hidden } format restores; absent keys are not user-shown', async ({ h }) => {
			await put(h, { widths: {}, hidden: ['name'] });
			await mount(h, COLS, { persist: KEY });
			await expect.poll(() => headers(h)).toEqual(['ID']);
			expect(await h.val('hiddenColumns')).toEqual(['name', 'note']); // note: not listed, still follows Column.hidden
		});

		test('the app writing hiddenColumns counts as explicit choices', async ({ h }) => {
			await mount(h, COLS, { persist: KEY });
			await h.set('hiddenColumns', []); // removes note: shown
			await expect.poll(() => headers(h)).toEqual(['ID', 'Name', 'Note']);
			await expect.poll(async () => JSON.parse((await stored(h)) ?? '{}')).toEqual({ widths: {}, shown: ['note'], hidden: [] });
			await h.set('hiddenColumns', ['name']);
			await expect.poll(async () => JSON.parse((await stored(h)) ?? '{}')).toEqual({ widths: {}, shown: ['note'], hidden: ['name'] });
			await h.set('columns', COLS.filter((c) => c.key !== 'note'));
			await h.set('columns', COLS);
			expect(await headers(h)).toEqual(['ID', 'Note']);
		});
	});
