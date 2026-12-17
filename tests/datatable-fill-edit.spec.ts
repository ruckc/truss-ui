import type { Locator } from '@playwright/test';
import { test, expect } from './fixtures';

// the table's own live region; a mounted Toaster's always-present live regions (#271) are not the table's
const tableStatus = (scope: import('@playwright/test').Locator) => scope.locator('[role="status"]:not([data-toast-live])');
import { wanted, tableMetrics } from './helpers';

const rowAt = (T: Locator, i: number) => T.locator(`tbody tr[data-index="${i}"]`);
const cellAt = (T: Locator, i: number, ci: number) => rowAt(T, i).locator(`td[data-ci="${ci}"]`);
const NAME = 1, QTY = 2, STATUS = 3, NOTE = 4;

if (wanted('DataTableEdit') || wanted('DataTable'))
	test.describe('DataTable: fill height', () => {
		test('maxHeight="100%" does not bound a table whose own height is auto (use height="fill")', async ({ h }) => {
			await h.mount('DataTableEdit', { host: 'flex', fill: 'max', virtual: true, count: 200 });
			const wrapH = (await h.stage.locator('.tr-table-wrap').boundingBox())!.height;
			expect(wrapH).toBeGreaterThan(3000); // every row is rendered: the percentage found nothing to resolve against
			expect(await h.stage.locator('tbody tr[data-index]').count()).toBe(200);
		});

		for (const host of ['flex', 'grid', 'fixed'] as const)
			test(`fill in a ${host} parent: window size, scroll, paging, resize`, async ({ h }) => {
				await h.mount('DataTableEdit', { host, fill: 'height', virtual: true, count: 400 });
				const T = h.stage;
				const hostEl = T.getByTestId('host');
				const wrap = T.locator('.tr-table-wrap');
				const within = async () => {
					const a = (await hostEl.boundingBox())!, b = (await wrap.boundingBox())!;
					return b.y + b.height <= a.y + a.height + 1;
				};
				expect(await within()).toBe(true);
				const rows = T.locator('tbody tr[data-index]');
				const n0 = await rows.count();
				expect(n0).toBeLessThan(40);
				const m = await tableMetrics(T); // measured, not classic's 32px: a theme or density sets its own row height
				// scroll 100 rows down: the window follows
				await wrap.evaluate((el, y) => (el.scrollTop = y), 100 * m.row);
				await expect.poll(async () => Number(await rows.first().getAttribute('data-index'))).toBeGreaterThan(80);
				await wrap.evaluate((el) => (el.scrollTop = 0));
				// keyboard paging stays inside the viewport
				await rowAt(T, 0).focus();
				await h.page.keyboard.press('PageDown');
				const idx = () => h.page.evaluate(() => Number((document.activeElement as HTMLElement).dataset.index));
				// a page is the rows that fit below the header, less one: measured, so a taller theme row pages fewer rows
				const view = await tableMetrics(T);
				const page = Math.max(1, Math.floor((view.view - view.head) / view.row) - 1);
				expect(page).toBeGreaterThan(1);
				await expect.poll(idx).toBe(page);
				expect(await idx()).toBeLessThan(n0);
				await h.page.keyboard.press('End');
				await expect.poll(async () => h.page.evaluate(() => (document.activeElement as HTMLElement).dataset.index)).toBe('399');
				// the parent grows: more rows are windowed in
				await wrap.evaluate((el) => (el.scrollTop = 0));
				await hostEl.evaluate((el) => (el.style.height = '600px'));
				await expect.poll(async () => rows.count()).toBeGreaterThan(n0 + Math.floor(300 / m.row) - 3); // 300px more: classic n0 + 6
				expect(await within()).toBe(true);
				await hostEl.evaluate((el) => (el.style.height = '200px'));
				await expect.poll(async () => rows.count()).toBeLessThan(n0);
				expect(await within()).toBe(true);
			});

		test('fill also fills when the rows are shorter than the parent; maxHeight is ignored', async ({ h }) => {
			await h.mount('DataTableEdit', { host: 'fixed', fill: 'height', virtual: false, count: 3 });
			const T = h.stage;
			const a = (await T.getByTestId('host').boundingBox())!, b = (await T.locator('.tr-table-wrap').boundingBox())!;
			expect(b.height).toBeGreaterThan(200); // not capped at the 320px maxHeight, not shrunk to 3 rows
			expect(b.y + b.height).toBeLessThanOrEqual(a.y + a.height + 1);
			await T.getByTestId('host').evaluate((el) => (el.style.height = '500px'));
			await expect.poll(async () => (await T.locator('.tr-table-wrap').boundingBox())!.height).toBeGreaterThan(400);
		});

		test('default height keeps the table as tall as its rows (up to maxHeight)', async ({ h }) => {
			await h.mount('DataTableEdit', { host: 'fixed', fill: 'none', virtual: false, count: 3 });
			const m = await tableMetrics(h.stage);
			const tall = (await h.stage.locator('.tr-table-wrap').boundingBox())!.height;
			expect(tall).toBeGreaterThanOrEqual(m.head + 3 * m.row - 1);
			expect(tall).toBeLessThan(m.head + 3 * m.row + 26); // classic: under 150px, not the 320px maxHeight
		});
	});

if (wanted('DataTableEdit') || wanted('DataTable'))
	test.describe('DataTable: inline editing', () => {
		const mount = (h: any, extra: Record<string, unknown> = {}) => h.mount('DataTableEdit', { host: 'flex', fill: 'none', virtual: false, count: 8, hostH: 700, ...extra });
		const active = (h: any) => h.page.evaluate(() => { const a = document.activeElement as HTMLElement; return `${a.tagName.toLowerCase()}:${a.dataset.index ?? a.dataset.ci ?? ''}`; });
		const commits = async (h: any) => (await h.events('commit')).map((e: any) => e.args);

		test('cell mode: Right enters the cells, arrows move, Left / Escape go back to the row', async ({ h }) => {
			await mount(h);
			const T = h.stage, k = h.page.keyboard;
			await rowAt(T, 0).focus();
			await k.press('ArrowRight');
			expect(await active(h)).toBe('td:0');
			await k.press('ArrowRight'); await k.press('ArrowRight');
			expect(await active(h)).toBe('td:2');
			await k.press('ArrowDown');
			await expect(cellAt(T, 1, 2)).toBeFocused();
			await k.press('ArrowUp'); await k.press('ArrowUp'); // the first row has nothing above it
			await expect(cellAt(T, 0, 2)).toBeFocused();
			await k.press('ArrowLeft'); await k.press('ArrowLeft'); await k.press('ArrowLeft');
			await expect(rowAt(T, 0)).toBeFocused();
			await k.press('ArrowRight'); await k.press('Escape');
			await expect(rowAt(T, 0)).toBeFocused();
			// row behaviour is unchanged: Enter activates, Space selects, Down moves
			await k.press('Enter');
			expect((await h.events('activate')).length).toBe(1);
			await k.press(' ');
			await expect(rowAt(T, 0)).toHaveAttribute('data-active', 'true');
			await k.press('ArrowDown');
			await expect(rowAt(T, 1)).toBeFocused();
			// a read-only cell: F2 does nothing, Enter activates the row; keys that are not cell keys behave like the row's
			await k.press('ArrowRight');
			for (let i = 0; i < NOTE; i++) await k.press('ArrowRight');
			await expect(cellAt(T, 1, NOTE)).toBeFocused();
			await k.press('ArrowRight'); // last cell: stays
			await k.press('F2');
			await expect(T.locator('td[data-editing]')).toHaveCount(0);
			await k.press('Enter');
			expect((await h.events('activate')).length).toBe(2);
			// a page is the rows that fit below the header, less one (classic's 32px rows reach the last row, a taller theme row less far)
			const m = await tableMetrics(T);
			const page = Math.max(1, Math.floor((m.view - m.head) / m.row) - 1);
			await k.press('PageDown');
			await expect(rowAt(T, Math.min(7, 1 + page))).toBeFocused();
		});

		test('Enter or F2 edits, Enter saves, the table never writes rows itself', async ({ h }) => {
			await mount(h, { apply: false });
			const T = h.stage, k = h.page.keyboard;
			await rowAt(T, 0).focus();
			await k.press('ArrowRight'); await k.press('ArrowRight');
			await k.press('Enter');
			const ed = T.getByRole('textbox', { name: 'Name' });
			await expect(ed).toBeFocused();
			await expect(ed).toHaveValue('row-1');
			expect(await ed.evaluate((el: HTMLInputElement) => el.selectionEnd! - el.selectionStart!)).toBe(5); // text is selected
			await k.type('abc');
			await k.press('Enter');
			expect(await commits(h)).toEqual([[1, 'name', 'abc']]);
			await expect(cellAt(T, 0, NAME)).toBeFocused();
			await expect(T.locator('td[data-editing]')).toHaveCount(0);
			await expect(T.getByTestId('rowjson')).toContainText('row-1'); // rows were not touched
			// F2 on the cell
			await k.press('F2');
			await expect(T.getByRole('textbox', { name: 'Name' })).toBeFocused();
			await k.press('Escape');
			await expect(cellAt(T, 0, NAME)).toBeFocused();
			expect(await commits(h)).toHaveLength(1);
		});

		test('applying the commit updates the cell; an unchanged value is not reported; Escape cancels', async ({ h }) => {
			await mount(h);
			const T = h.stage, k = h.page.keyboard;
			await cellAt(T, 0, NAME).click();
			await k.press('Enter');
			await k.press('Enter'); // unchanged
			expect(await commits(h)).toEqual([]);
			await k.press('F2');
			await k.type('Z');
			await k.press('Escape');
			await expect(cellAt(T, 0, NAME)).toHaveText('row-1');
			expect(await commits(h)).toEqual([]);
			await expect(tableStatus(T)).toHaveText('Edit cancelled');
			await k.press('Enter');
			await k.press('End'); await k.type('!');
			await k.press('Enter');
			await expect(cellAt(T, 0, NAME)).toHaveText('row-1!');
			await expect(tableStatus(T)).toHaveText('Name updated');
			expect(await commits(h)).toEqual([[1, 'name', 'row-1!']]);
		});

		test('F2 on a row edits its first editable cell; a per-row editable function is honoured', async ({ h }) => {
			await mount(h);
			const T = h.stage, k = h.page.keyboard;
			await rowAt(T, 0).focus();
			await k.press('F2');
			await expect(T.getByRole('textbox', { name: 'Name' })).toBeFocused();
			await k.press('Escape');
			await rowAt(T, 1).focus(); // locked: the name is read-only, Qty is the first editable cell
			await k.press('F2');
			await expect(T.getByRole('spinbutton', { name: 'Qty' })).toBeFocused();
			await k.press('Escape');
			await cellAt(T, 1, NAME).focus();
			await k.press('Enter'); // not editable: activates
			await expect(T.locator('td[data-editing]')).toHaveCount(0);
			expect((await h.events('activate')).length).toBe(1);
			await cellAt(T, 1, NOTE).focus();
			await k.press('F2'); // no editable cell here
			await expect(T.locator('td[data-editing]')).toHaveCount(0);
			await rowAt(T, 1).evaluate((el) => (el as HTMLElement).focus());
		});

		test('Tab and Shift+Tab save and move between editable cells', async ({ h }) => {
			await mount(h);
			const T = h.stage, k = h.page.keyboard;
			await cellAt(T, 0, NAME).focus();
			await k.press('F2');
			await k.type('x');
			await k.press('Tab');
			await expect(T.getByRole('spinbutton', { name: 'Qty' })).toBeFocused();
			await k.press('Tab');
			await expect(T.getByRole('combobox', { name: 'Status' })).toBeFocused();
			await expect(T.getByTestId('rowjson')).toContainText('x|1|open');
			await k.press('Tab'); // next row: the locked name is skipped, Qty is next
			await expect(T.getByRole('spinbutton', { name: 'Qty' })).toBeFocused();
			expect(await T.locator('td[data-editing]').evaluate((el) => (el.closest('tr') as HTMLElement).dataset.index)).toBe('1');
			await k.press('Shift+Tab');
			await expect(T.getByRole('combobox', { name: 'Status' })).toBeFocused();
			await k.press('Shift+Tab'); await k.press('Shift+Tab');
			await expect(T.getByRole('textbox', { name: 'Name' })).toBeFocused();
			await k.press('Shift+Tab'); // the very first editable cell: back to the cell
			await expect(cellAt(T, 0, NAME)).toBeFocused();
			await expect(T.locator('td[data-editing]')).toHaveCount(0);
		});

		test('Tab from the last editable cell leaves the editor on that cell', async ({ h }) => {
			await mount(h, { count: 2 });
			const T = h.stage, k = h.page.keyboard;
			await cellAt(T, 1, STATUS).focus();
			await k.press('Enter');
			await expect(T.getByRole('combobox', { name: 'Status' })).toBeFocused();
			await k.press('Tab');
			await expect(cellAt(T, 1, STATUS)).toBeFocused();
		});

		test('number editor: a decimal is saved as typed, and opening a decimal cell does not round it', async ({ h }) => {
			await mount(h);
			const T = h.stage, k = h.page.keyboard;
			const n = T.getByRole('spinbutton', { name: 'Qty' });
			await cellAt(T, 0, QTY).focus();
			await k.press('Enter');
			await expect(n).toHaveValue('1');
			await k.type('2.5');
			await k.press('Enter');
			expect(await commits(h)).toEqual([[1, 'qty', 2.5]]);
			await expect(cellAt(T, 0, QTY)).toHaveText('2.5');
			await cellAt(T, 0, QTY).focus();
			await k.press('Enter');
			await expect(n).toHaveValue('2.5');
			await k.press('Enter');
			await expect(n).toHaveCount(0);
			for (const c of await commits(h)) expect(c).toEqual([1, 'qty', 2.5]);
		});

		test('number editor: typed text is saved as a number, clearing saves null', async ({ h }) => {
			await mount(h);
			const T = h.stage, k = h.page.keyboard;
			await cellAt(T, 0, QTY).focus();
			await k.press('Enter');
			const n = T.getByRole('spinbutton', { name: 'Qty' });
			await expect(n).toHaveValue('1');
			await k.type('2');
			await k.press('Tab'); // pending text is flushed before saving
			expect(await commits(h)).toEqual([[1, 'qty', 2]]); // the text was selected, so typing replaced it
			await expect(cellAt(T, 0, QTY)).toHaveText('2');
			await cellAt(T, 1, QTY).focus();
			await k.press('Enter');
			await k.press('ArrowUp'); // stepping with the keyboard
			await k.press('Enter');
			expect((await commits(h))[1]).toEqual([2, 'qty', 3]);
			await cellAt(T, 3, QTY).focus();
			await k.press('Enter');
			await k.press('Control+a'); await k.press('Backspace');
			await k.press('Enter');
			expect((await commits(h))[2]).toEqual([4, 'qty', null]);
			await cellAt(T, 2, QTY).focus(); // starts from null
			await k.press('Enter');
			await expect(n).toHaveValue('');
			await k.press('Escape');
		});

		test('select editor: labelled by the header, saves on pick, Escape closes the list first', async ({ h }) => {
			await mount(h);
			const T = h.stage, k = h.page.keyboard;
			await cellAt(T, 0, STATUS).focus();
			await k.press('Enter');
			const sel = T.getByRole('combobox', { name: 'Status' });
			await expect(sel).toBeFocused();
			await k.press('Enter'); // opens the list
			await expect(T.getByRole('listbox')).toBeVisible();
			await k.press('Escape'); // closes the list, the edit stays
			await expect(T.getByRole('listbox')).toHaveCount(0);
			await expect(sel).toBeVisible();
			await k.press('Enter');
			await T.getByRole('option', { name: 'In progress' }).click();
			expect(await commits(h)).toEqual([[1, 'status', 'wip']]);
			await expect(cellAt(T, 0, STATUS)).toBeFocused();
			await expect(T.locator('td[data-editing]')).toHaveCount(0);
			await expect(cellAt(T, 0, STATUS)).toHaveText('wip');
			await k.press('Enter');
			await k.press('Escape'); // closed list: cancels the edit
			await expect(T.locator('td[data-editing]')).toHaveCount(0);
			expect(await commits(h)).toHaveLength(1);
		});

		test('mouse: double-click edits, click outside saves, clicking inside the editor keeps it open', async ({ h }) => {
			await mount(h);
			const T = h.stage;
			await cellAt(T, 2, NAME).dblclick();
			const ed = T.getByRole('textbox', { name: 'Name' });
			await expect(ed).toBeFocused();
			await ed.fill('mouse');
			await ed.click();
			await expect(ed).toBeVisible();
			await T.getByTestId('before').click();
			await expect(T.locator('td[data-editing]')).toHaveCount(0);
			expect(await commits(h)).toEqual([[3, 'name', 'mouse']]);
			await cellAt(T, 2, NOTE).dblclick(); // read-only cell: double-click activates the row
			expect((await h.events('activate')).length).toBe(1);
			await cellAt(T, 3, STATUS).dblclick();
			await T.getByRole('combobox', { name: 'Status' }).click(); // opens the list: pointer events inside the cell are not "outside"
			await T.getByRole('option', { name: 'open' }).click();
			expect(await commits(h)).toContainEqual([4, 'status', 'open']);
			await T.getByTestId('before').click(); // nothing is being edited: no-op
		});

		test('a row that disappears while editing is dropped without a commit', async ({ h }) => {
			await mount(h);
			const T = h.stage;
			await cellAt(T, 0, NAME).dblclick();
			await T.getByRole('textbox', { name: 'Name' }).fill('gone');
			await T.getByTestId('drop').evaluate((el) => (el as HTMLElement).click()); // no pointerdown: the row simply disappears
			await expect(T.locator('td[data-editing]')).toHaveCount(0);
			await T.getByTestId('before').click();
			expect(await commits(h)).toEqual([]);
		});

		test('virtual: editing follows Tab and Shift+Tab across the window', async ({ h }) => {
			await h.mount('DataTableEdit', { host: 'fixed', fill: 'height', virtual: true, count: 300 });
			const T = h.stage, k = h.page.keyboard;
			await rowAt(T, 0).focus();
			await k.press('End');
			await expect(rowAt(T, 299)).toBeFocused();
			await k.press('ArrowRight'); await k.press('ArrowRight');
			await k.press('F2');
			await expect(T.getByRole('textbox', { name: 'Name' })).toBeFocused();
			await k.press('Shift+Tab'); // previous row's Status, scrolled back into the window
			await expect(T.getByRole('combobox', { name: 'Status' })).toBeFocused();
			await k.press('Escape');
			await expect(cellAt(T, 298, STATUS)).toBeFocused();
			await k.press('ArrowUp');
			await k.press('Home'); // not a cell key: behaves like the row's
			await expect(rowAt(T, 0)).toBeFocused();
			await k.press('ArrowRight'); await k.press('ArrowRight'); await k.press('F2');
			for (let i = 0; i < 100; i++) await k.press('Tab');
			await expect(T.locator('td[data-editing]')).toHaveCount(1);
			expect(await T.locator('td[data-editing]').evaluate((el) => Number((el.closest('tr') as HTMLElement).dataset.index))).toBeGreaterThan(30);
		});

		test('custom editCell: set feeds Enter, commit(value) saves at once, cancel discards', async ({ h }) => {
			await mount(h, { custom: true });
			const T = h.stage, k = h.page.keyboard;
			await cellAt(T, 0, NAME).focus();
			await k.press('Enter');
			const ed = T.getByTestId('custom-editor');
			await expect(ed).toBeFocused();
			await ed.fill('shout');
			await k.press('Enter');
			expect(await commits(h)).toEqual([[1, 'name', 'SHOUT']]);
			await cellAt(T, 0, QTY).focus(); await k.press('Enter');
			await T.getByTestId('custom-ok').click();
			expect((await commits(h))[1]).toEqual([1, 'qty', 'FIXED']);
			await cellAt(T, 0, NAME).focus(); await k.press('Enter');
			await T.getByTestId('custom-editor').fill('nope');
			await T.getByTestId('custom-no').click();
			await expect(T.locator('td[data-editing]')).toHaveCount(0);
			expect(await commits(h)).toHaveLength(2);
		});

		test('accessibility: the grid announces editing, editors are labelled, plain tables are untouched', async ({ h }) => {
			await mount(h);
			const T = h.stage, k = h.page.keyboard;
			const table = T.getByRole('grid', { name: 'Edit table' });
			const hint = await table.getAttribute('aria-describedby');
			expect(hint).toBeTruthy();
			await expect(T.locator(`[id="${hint}"]`)).toContainText('Enter or F2');
			await cellAt(T, 0, NAME).focus();
			await k.press('F2');
			await expect(tableStatus(T)).toHaveText(/Editing Name\. Enter saves, Escape cancels/);
			expect(await h.audit()).toEqual([]);
			await h.mount('DataTable', { rows: 7, pagination: true });
			await expect(h.stage.getByRole('grid')).not.toHaveAttribute('aria-describedby', /.+/);
			await expect(tableStatus(h.stage)).toHaveCount(0);
			await expect(h.stage.locator('tbody td[tabindex]').first()).toHaveCount(0);
		});

		test('tree rows: Right expands first, then enters the cells; copy and activate keep working', async ({ h }) => {
			await mount(h, { tree: true, selectable: true });
			const T = h.stage, k = h.page.keyboard;
			await rowAt(T, 0).focus();
			await k.press('ArrowRight'); // expands
			await expect(rowAt(T, 1)).toBeVisible();
			expect(await active(h)).toBe('tr:0');
			await k.press('ArrowRight'); // now cell mode
			expect(await active(h)).toBe('td:0');
			await k.press('Control+c');
			await expect(h.page.locator('.toast').getByText(/Copied 1 row as TSV/)).toBeVisible(); // the visible toast, not its live-region copy (#271)
			await k.press('ArrowRight');
			await k.press('F2');
			await k.type('t');
			await k.press('Enter');
			expect((await commits(h))[0].slice(0, 2)).toEqual([1, 'name']);
		});
	});
