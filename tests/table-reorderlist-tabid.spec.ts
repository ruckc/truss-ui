import { test, expect } from './fixtures';
import { sample, title, wanted } from './helpers';

// Table (static), ReorderList (pick + reorder) and the headless Tabs `tabId`.
const ids = (h: any) => h.stage.locator('[data-pick]').evaluateAll((els: HTMLElement[]) => els.map((e) => e.dataset.pick));
const pick = (h: any, id: string) => h.stage.locator(`[data-pick="${id}"]`);

if (wanted('Table'))
	test.describe('Table', () => {
		for (const [i, c] of sample('Table').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Table', c);
				const table = h.stage.locator('table');
				await expect(table.locator('tbody tr')).toHaveCount(c.rows as number);
				await expect(table).toHaveAttribute('data-borders', c.borders as string);
				await expect(table.locator('caption')).toHaveCount(c.caption ? 1 : 0);
				await expect(table.locator('thead th')).toHaveCount(c.columns === 'none' ? 0 : 3);
				await expect(h.stage.getByRole('region')).toHaveAttribute('tabindex', '0');
				if (c.caption) {
					await expect(h.stage.getByRole('region', { name: 'API keys' })).toHaveCount(1);
					await expect(h.stage.getByRole('table', { name: 'API keys' })).toHaveCount(1);
				}
				if (c.columns === 'aligned') {
					await expect(table.locator('thead th').nth(1)).toHaveCSS('text-align', 'end');
					await expect(table.locator('thead th').nth(2)).toHaveCSS('text-align', 'center');
					await expect(table.locator('tbody tr').nth(1).locator('td').nth(1)).toHaveCSS('text-align', 'end');
					await expect(table.locator('tbody tr').nth(1).locator('td').nth(2)).toHaveCSS('text-align', 'center');
					// a cell's own data-align wins over the column
					await expect(table.locator('tbody tr').first().locator('td').nth(2)).toHaveCSS('text-align', 'end');
				} else {
					await expect(table.locator('tbody tr').nth(1).locator('td').nth(1)).toHaveCSS('text-align', 'start');
				}
				if (c.columns !== 'none') await expect(table.locator('thead th').first()).toHaveCSS('position', c.sticky ? 'sticky' : 'static');
				if (c.sticky) await expect(h.stage.getByRole('region')).toHaveCSS('max-height', '90px');
				if (c.hover) {
					await table.locator('tbody tr').nth(1).hover();
					await expect(table.locator('tbody tr').nth(1)).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
				}
				expect(await h.audit()).toEqual([]);
			});
		}

		test('striped shades alternate rows; dense shortens rows; borders=all adds column lines', async ({ h }) => {
			await h.mount('Table', { columns: 'simple', rows: 4, borders: 'all', striped: true, dense: false });
			const row = (n: number) => h.stage.locator('tbody tr').nth(n);
			await expect(row(1)).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
			await expect(row(0)).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
			await expect(row(0).locator('td').nth(1)).toHaveCSS('border-inline-start-width', '1px');
			const tall = (await row(0).locator('td').first().boundingBox())!.height;
			await h.mount('Table', { columns: 'simple', rows: 4, borders: 'none', dense: true });
			expect((await row(0).locator('td').first().boundingBox())!.height).toBeLessThan(tall);
			await expect(row(1).locator('td').first()).toHaveCSS('border-top-width', '0px');
		});

		test('without children or columns it is an empty table; class and attributes reach the right elements', async ({ h }) => {
			await h.mount('Table', { columns: 'none', rows: 0 }, { props: { bare: true, class: 'mine', 'data-testid': 'tbl' } });
			await expect(h.stage.locator('.wrap.mine')).toHaveCount(1);
			await expect(h.stage.getByTestId('tbl')).toHaveJSProperty('tagName', 'TABLE');
			await expect(h.stage.locator('tbody tr')).toHaveCount(0);
			await expect(h.stage.getByRole('region')).not.toHaveAttribute('aria-label');
		});

		test('more than 12 columns: the first 12 align via the column, the rest need data-align', async ({ h }) => {
			const columns = Array.from({ length: 14 }, (_, i) => ({ header: `C${i}`, align: 'end' }));
			await h.mount('Table', { columns: 'none', rows: 3 }, { props: { columns, maxHeight: '40px', 'data-testid': 'tbl' } });
			await expect(h.stage.locator('thead th')).toHaveCount(14);
			await expect(h.stage.locator('thead th').nth(13)).toHaveAttribute('data-align', 'end');
			await expect(h.stage.getByTestId('tbl')).toBeVisible();
		});
	});

if (wanted('ReorderList'))
	test.describe('ReorderList', () => {
		for (const [i, c] of sample('ReorderList').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('ReorderList', c);
				const n = c.count as number;
				await expect(h.stage.getByRole('list', { name: 'Modes' })).toHaveCount(1);
				await expect(h.stage.locator('.pick')).toHaveCount(n);
				await expect(h.stage.locator('.grip')).toHaveCount(c.handles && c.reorderable ? n : 0);
				await expect(h.stage.locator('.mv')).toHaveCount(c.buttons && c.reorderable ? n * 2 : 0);
				await expect(h.stage.locator('.acts')).toHaveCount(c.actions ? n : 0);
				if (c.selected === 'b') await expect(pick(h, 'b')).toHaveAttribute('aria-current', 'true');
				else await expect(h.stage.locator('[aria-current]')).toHaveCount(0);
				await pick(h, 'a').click();
				await expect(pick(h, 'a')).toHaveAttribute('aria-current', 'true');
				expect(await h.val('selected')).toBe('a');
				expect((await h.events('select'))[0].args[0]).toBe('a');
				expect(await h.audit()).toEqual([]);
			});
		}

		test('Alt+Up / Alt+Down reorder, keep focus on the row, announce, and stop at the ends', async ({ h }) => {
			await h.mount('ReorderList', { buttons: true, handles: true, selected: 'none', count: 3 });
			await pick(h, 'b').focus();
			await h.page.keyboard.press('Alt+ArrowUp');
			await expect.poll(() => ids(h)).toEqual(['b', 'a', 'c']);
			await expect(pick(h, 'b')).toBeFocused();
			await expect(h.stage.getByRole('status')).toHaveText('Mode B, moved to position 1 of 3');
			await h.page.keyboard.press('Alt+ArrowUp'); // already first
			expect(await h.events('reorder')).toHaveLength(1);
			await h.page.keyboard.press('Alt+ArrowDown');
			await expect.poll(() => ids(h)).toEqual(['a', 'b', 'c']);
			expect((await h.events('reorder')).map((e) => e.args)).toEqual([[1, 0], [0, 1]]);
			await pick(h, 'c').focus();
			await h.page.keyboard.press('Alt+ArrowDown'); // already last
			expect(await h.events('reorder')).toHaveLength(2);
		});

		test('plain arrows move focus between rows; other keys are ignored', async ({ h }) => {
			await h.mount('ReorderList', { buttons: false, handles: false, selected: 'none', count: 3 });
			await pick(h, 'a').focus();
			await h.page.keyboard.press('ArrowUp'); // nothing above
			await expect(pick(h, 'a')).toBeFocused();
			await h.page.keyboard.press('ArrowDown');
			await expect(pick(h, 'b')).toBeFocused();
			await h.page.keyboard.press('ArrowUp');
			await expect(pick(h, 'a')).toBeFocused();
			await h.page.keyboard.press('Shift+ArrowDown');
			await expect(pick(h, 'a')).toBeFocused();
			await h.page.keyboard.press('x');
			expect(await h.events('reorder')).toHaveLength(0);
		});

		test('the move buttons reorder and are disabled at the ends', async ({ h }) => {
			await h.mount('ReorderList', { buttons: true, handles: false, selected: 'none', count: 3 });
			await expect(h.stage.getByRole('button', { name: 'Move Mode A up' })).toBeDisabled();
			await expect(h.stage.getByRole('button', { name: 'Move Mode C down' })).toBeDisabled();
			await h.stage.getByRole('button', { name: 'Move Mode A down' }).click();
			await expect.poll(() => ids(h)).toEqual(['b', 'a', 'c']);
			await h.stage.getByRole('button', { name: 'Move Mode C up' }).click();
			await expect.poll(() => ids(h)).toEqual(['b', 'c', 'a']);
			await expect(h.stage.getByRole('status')).toHaveText('Mode C, moved to position 2 of 3');
		});

		test('dragging a handle reorders; a tiny movement does not; dropping past the end puts the row last', async ({ h }) => {
			await h.mount('ReorderList', { buttons: false, handles: true, selected: 'none', count: 3 });
			const grip = (n: number) => h.stage.locator('.grip').nth(n);
			const box = async (loc: any) => (await loc.boundingBox())!;
			const g0 = await box(grip(0));
			await h.page.mouse.move(g0.x + 5, g0.y + 5);
			await h.page.mouse.down();
			await h.page.mouse.move(g0.x + 5, g0.y + 6);
			await h.page.mouse.up();
			expect(await h.events('reorder')).toHaveLength(0);
			// drag A past the last row
			const last = await box(h.stage.locator('li').nth(2));
			await h.page.mouse.move(g0.x + 5, g0.y + 5);
			await h.page.mouse.down();
			await h.page.mouse.move(g0.x + 5, g0.y + 15, { steps: 2 });
			await h.page.mouse.move(g0.x + 5, last.y + last.height + 10, { steps: 4 });
			await expect(h.stage.locator('li[data-drop="after"]')).toHaveCount(1);
			await expect(h.stage.locator('li[data-dragging="true"]')).toHaveCount(1);
			await h.page.mouse.up();
			await expect.poll(() => ids(h)).toEqual(['b', 'c', 'a']);
			// drag the last row to the top
			const top = await box(h.stage.locator('li').first());
			const g2 = await box(grip(2));
			await h.page.mouse.move(g2.x + 5, g2.y + 5);
			await h.page.mouse.down();
			await h.page.mouse.move(g2.x + 5, g2.y - 10, { steps: 2 });
			await h.page.mouse.move(g2.x + 5, top.y + 1, { steps: 4 });
			await expect(h.stage.locator('li[data-drop="before"]')).toHaveCount(1);
			await h.page.mouse.up();
			await expect.poll(() => ids(h)).toEqual(['a', 'b', 'c']);
			// a pointer that is not the primary button does not start a drag
			await h.page.mouse.move(g0.x + 5, g0.y + 5);
			await h.page.mouse.down({ button: 'right' });
			await h.page.mouse.move(g0.x + 5, g0.y + 60, { steps: 3 });
			await h.page.mouse.up({ button: 'right' });
			expect(await h.events('reorder')).toHaveLength(2);
		});

		const sel = { buttons: false, handles: false, selected: 'none', count: 3, reorderable: false, details: true, actions: true, actionsOn: 'always' };

		test('selectable rows: click and keyboard select with aria-current; actions never select; names include the row', async ({ h }) => {
			await h.mount('ReorderList', sel);
			await expect(h.stage.locator('.grip, .mv')).toHaveCount(0);
			await expect(h.stage.getByRole('status')).toHaveCount(0);
			await expect(pick(h, 'a')).not.toHaveAttribute('aria-keyshortcuts');
			// a pick button never contains the action buttons
			await expect(h.stage.locator('.pick button')).toHaveCount(0);
			await expect(h.stage.getByRole('button', { name: 'Delete Mode B' })).toHaveCount(1);
			await h.stage.getByRole('button', { name: 'Delete Mode B' }).click();
			expect((await h.events('delete')).map((e) => e.args)).toEqual([['b']]);
			await expect(h.stage.locator('[aria-current]')).toHaveCount(0);
			expect(await h.events('select')).toHaveLength(0);
			await pick(h, 'a').click();
			await expect(pick(h, 'a')).toHaveAttribute('aria-current', 'true');
			await h.stage.getByRole('button', { name: 'Delete Mode C' }).click();
			await expect(pick(h, 'a')).toHaveAttribute('aria-current', 'true');
			await expect(pick(h, 'c')).not.toHaveAttribute('aria-current');
			// keyboard: arrows move, Enter and Space select, Tab reaches the action, Alt+Arrow does not reorder
			await pick(h, 'a').focus();
			await h.page.keyboard.press('ArrowDown');
			await expect(pick(h, 'b')).toBeFocused();
			await h.page.keyboard.press('Enter');
			await expect(pick(h, 'b')).toHaveAttribute('aria-current', 'true');
			await h.page.keyboard.press('ArrowDown');
			await h.page.keyboard.press('Space');
			await expect(pick(h, 'c')).toHaveAttribute('aria-current', 'true');
			await h.page.keyboard.press('Alt+ArrowUp');
			expect(await h.events('reorder')).toHaveLength(0);
			await h.page.keyboard.press('Tab');
			await expect(h.stage.getByRole('button', { name: 'Delete Mode C' })).toBeFocused();
			await h.page.keyboard.press('Enter');
			expect((await h.events('delete')).map((e) => e.args)).toEqual([['b'], ['c'], ['c']]);
			await expect(pick(h, 'c')).toHaveAttribute('aria-current', 'true');
			expect(await h.audit()).toEqual([]);
		});

		test('default row shows label, description and meta; long text truncates and actions stay visible at 320px', async ({ h }) => {
			await h.mount('ReorderList', sel, { width: 320, props: { items: [{ id: 'a', label: 'A very long conversation title that cannot possibly fit on one line at this width' }, { id: 'b', label: 'Short' }] } });
			const row = h.stage.locator('li').first();
			await expect(row.locator('.lbl')).toHaveCSS('text-overflow', 'ellipsis');
			await expect(row.locator('.desc')).toHaveCSS('text-overflow', 'ellipsis');
			await expect(row.locator('.meta')).toHaveText('2h ago');
			const over = (sel: string) => row.locator(sel).evaluate((e) => e.scrollWidth > e.clientWidth);
			expect(await over('.lbl')).toBe(true);
			expect(await over('.desc')).toBe(true);
			const li = (await row.boundingBox())!;
			const del = (await h.stage.getByTestId('del-a').boundingBox())!;
			expect(del.x + del.width).toBeLessThanOrEqual(li.x + li.width + 0.5);
			expect(del.x).toBeGreaterThanOrEqual(li.x);
			await expect(h.stage.getByTestId('del-a')).toBeVisible();
			expect(await h.stage.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
			expect(await h.audit()).toEqual([]);
		});

		test('the selected row is highlighted in light and dark themes, with a visible focus ring', async ({ h }) => {
			await h.mount('ReorderList', { ...sel, selected: 'b' });
			for (const t of ['light', 'dark'] as const) {
				await h.theme(t);
				const bg = (n: string) => h.stage.locator(`li:has([data-pick="${n}"])`).evaluate((e) => getComputedStyle(e).backgroundColor);
				expect(await bg('b')).not.toBe(await bg('a'));
				await pick(h, 'a').focus();
				await h.page.keyboard.press('Shift+Tab');
				await h.page.keyboard.press('Tab');
				await expect(pick(h, 'a')).toHaveCSS('box-shadow', /rgb/);
				expect(await h.audit()).toEqual([]);
			}
			await h.theme('system');
		});

		test('actionsOn="hover" hides actions until hover or focus, keyboard stays reachable', async ({ h }) => {
			await h.mount('ReorderList', { ...sel, actionsOn: 'hover' });
			const acts = h.stage.locator('.acts').first();
			await expect(acts).toHaveCSS('opacity', '0');
			await h.stage.locator('li').first().hover();
			await expect(acts).toHaveCSS('opacity', '1');
			await h.page.mouse.move(0, 0);
			await expect(acts).toHaveCSS('opacity', '0');
			await pick(h, 'a').focus();
			await h.page.keyboard.press('Tab');
			await expect(h.stage.getByTestId('del-a')).toBeFocused();
			await expect(acts).toHaveCSS('opacity', '1');
			// the default is always visible
			await h.mount('ReorderList', sel);
			await expect(h.stage.locator('.acts').first()).toHaveCSS('opacity', '1');
		});

		test('actionsOn="hover" still shows actions on touch screens', async ({ browser }) => {
			const ctx = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 500, height: 700 } });
			const page = await ctx.newPage();
			await page.goto(`http://localhost:${process.env.PW_PORT ?? 5199}/__harness`);
			await page.locator('#stage[data-ready="true"]').waitFor();
			await page.evaluate((c) => (window as any).__h.mount('ReorderList', c, {}), { ...sel, actionsOn: 'hover' });
			await expect(page.locator('.acts').first()).toHaveCSS('opacity', '1');
			await ctx.close();
		});

		test('default key and label: items without id or label fall back to name, then to the item itself', async ({ h }) => {
			await h.mount('ReorderList', { buttons: true, handles: false, selected: 'none', count: 2 }, {
				props: { items: [{ name: 'Alpha' }, 'plain'] }
			});
			await expect(h.stage.getByRole('button', { name: 'Move Alpha down' })).toBeVisible();
			await expect(h.stage.getByRole('button', { name: 'Move plain up' })).toBeVisible();
			await expect(h.stage.locator('[data-pick="plain"]')).toHaveCount(1);
		});
	});

if (wanted('Tabs'))
	test.describe('Tabs: tabId for headless panels', () => {
		const doc = { variant: 'line', count: 3, closable: false, disabledTab: false, icons: false, dirty: false };
		for (const variant of ['line', 'pill', 'document'] as const)
			test(`${variant}: tabId(id) sets the tab's DOM id so an app panel can use aria-labelledby`, async ({ h }) => {
				await h.mount('Tabs', { ...doc, variant }, { omit: ['panel'], fns: { tabId: `(ev) => (id) => 'tab-' + id`, controls: `(ev) => (id) => 'view-' + id` } });
				for (const id of ['a', 'b', 'c']) {
					await expect(h.stage.locator(`[role="tab"][data-id="${id}"]`)).toHaveAttribute('id', `tab-${id}`);
					await expect(h.stage.locator(`#tab-${id}`)).toHaveAttribute('aria-controls', `view-${id}`);
				}
				// returning undefined keeps the generated id
				await h.mount('Tabs', { ...doc, variant }, { omit: ['panel'], fns: { tabId: `(ev) => (id) => id === 'a' ? 'tab-a' : undefined` } });
				await expect(h.stage.locator('[role="tab"][data-id="a"]')).toHaveAttribute('id', 'tab-a');
				await expect(h.stage.locator('[role="tab"][data-id="b"]')).toHaveAttribute('id', /-tab-b$/);
				// the built-in panel is labelled by the tab, whatever its id
				await h.mount('Tabs', { ...doc, variant }, { fns: { tabId: `(ev) => (id) => 'tab-' + id` } });
				await expect(h.stage.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', 'tab-a');
				await expect(h.stage.getByRole('tabpanel', { name: 'Tab A' })).toHaveCount(1);
			});
	});
