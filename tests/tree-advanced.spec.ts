import { test, expect } from './fixtures';
import { wanted } from './helpers';

const row = (h: any, id: string) => h.stage.locator(`li[data-id="${id}"]`);

if (wanted('TreeAdvanced') || wanted('Tree'))
	test.describe('Tree advanced', () => {
		test('node menu: right-click, Menu key and Shift+F10', async ({ h }) => {
			await h.mount('TreeAdvanced', { menu: true });
			await row(h, 'f0-0').click({ button: 'right' });
			const menu = h.page.getByRole('menu', { name: 'Node actions' });
			await expect(menu).toBeVisible();
			expect(await h.val('selected')).toBe('f0-0'); // the target is selected first
			await menu.getByRole('menuitem', { name: 'Open f0-0' }).click();
			expect((await h.events('menu')).at(-1)!.args).toEqual(['open', 'f0-0']);
			await expect(menu).toHaveCount(0);

			await row(h, 'f1').focus();
			await h.page.keyboard.press('Shift+F10');
			await expect(menu).toBeVisible();
			await h.page.keyboard.press('Escape');
			await expect(menu).toHaveCount(0);
			await expect(row(h, 'f1')).toBeFocused();
			await h.page.keyboard.press('ContextMenu');
			await expect(menu).toBeVisible();
			await h.page.keyboard.press('Enter'); // the first item is focused
			expect((await h.events('menu')).at(-1)!.args).toEqual(['open', 'f1']);
		});

		test('without nodeMenu the browser menu is kept', async ({ h }) => {
			await h.mount('TreeAdvanced', { menu: false });
			await row(h, 'f0').click({ button: 'right' });
			await expect(h.page.getByRole('menu')).toHaveCount(0);
		});

		test('node actions: revealed on hover/focus, keyboard reachable, do not select the row', async ({ h }) => {
			await h.mount('TreeAdvanced', { actions: true });
			const btn = h.stage.getByRole('button', { name: 'Rename Folder 1', includeHidden: true });
			await expect(btn).toBeHidden();
			await row(h, 'f1').hover();
			await expect(btn).toBeVisible();
			await btn.click();
			expect((await h.events('action')).at(-1)!.args).toEqual(['rename', 'f1']);
			expect(await h.val('selected')).toBeUndefined();
			// keyboard: the row stays the tab stop, Tab enters its action, Shift+Tab returns
			await row(h, 'f2').focus();
			await h.page.keyboard.press('Tab');
			await expect(h.stage.getByRole('button', { name: 'Rename Folder 2' })).toBeFocused();
			await h.page.keyboard.press('Enter');
			expect((await h.events('action')).at(-1)!.args).toEqual(['rename', 'f2']);
			await h.page.keyboard.press('Shift+Tab');
			await expect(row(h, 'f2')).toBeFocused();
			await expect(h.stage.locator('li[tabindex="0"]')).toHaveCount(1);
		});

		test('onactivate on Enter and double-click', async ({ h }) => {
			await h.mount('TreeAdvanced', { activate: true, expandAll: false });
			await row(h, 'f0').focus();
			await h.page.keyboard.press('Enter');
			expect((await h.events('activate')).map((e: any) => e.args[0])).toEqual(['f0']);
			await expect(row(h, 'f0')).toHaveAttribute('aria-expanded', 'false'); // Enter does not toggle
			await row(h, 'f0').dblclick();
			expect((await h.events('activate')).map((e: any) => e.args[0])).toEqual(['f0', 'f0']);
			await expect(row(h, 'f0')).toHaveAttribute('aria-expanded', 'true'); // double-click still expands
		});

		test('multiple selection: click, Ctrl toggle, Shift range, keyboard', async ({ h }) => {
			await h.mount('TreeAdvanced', { multiple: true });
			const tree = h.stage.getByRole('tree', { name: 'Files' });
			await expect(tree).toHaveAttribute('aria-multiselectable', 'true');
			await row(h, 'f0-0').click();
			expect(await h.val('selectedIds')).toEqual(['f0-0']);
			await row(h, 'f0-1').click({ modifiers: ['ControlOrMeta'] });
			expect(await h.val('selectedIds')).toEqual(['f0-0', 'f0-1']);
			await row(h, 'f0-0').click({ modifiers: ['ControlOrMeta'] });
			expect(await h.val('selectedIds')).toEqual(['f0-1']);
			await row(h, 'f0-1').click(); // anchor
			await row(h, 'f1-1').click({ modifiers: ['Shift'] });
			expect(await h.val('selectedIds')).toEqual(['f0-1', 'f1', 'f1-0', 'f1-1']); // f0-2 is disabled and skipped
			await expect(tree.locator('li[aria-selected="true"]')).toHaveCount(4);
			// Shift+Arrow extends from the anchor, plain arrows only move focus
			await row(h, 'f2').click();
			await h.page.keyboard.press('Shift+ArrowDown');
			await h.page.keyboard.press('Shift+ArrowDown');
			expect(await h.val('selectedIds')).toEqual(['f2', 'f2-0', 'f2-1']);
			await h.page.keyboard.press('ArrowDown');
			expect(await h.val('selectedIds')).toEqual(['f2', 'f2-0', 'f2-1']);
			await h.page.keyboard.press('Space'); // toggles the focused row
			expect(await h.val('selectedIds')).toEqual(['f2', 'f2-0', 'f2-1', 'f2-2']);
			await h.page.keyboard.press('ControlOrMeta+a');
			expect((await h.val('selectedIds')).length).toBe(11); // 12 rows minus the disabled one
		});

		test('single selection keeps working with `multiple` off', async ({ h }) => {
			await h.mount('TreeAdvanced', {});
			await row(h, 'f0-0').click();
			await row(h, 'f0-1').click({ modifiers: ['Shift'] });
			await expect(h.stage.getByTestId('selected')).toHaveText('f0-1');
			await expect(h.stage.getByRole('tree')).not.toHaveAttribute('aria-multiselectable');
			await expect(h.stage.locator('li[aria-selected="true"]')).toHaveCount(1);
		});

		test('virtual: 10k nodes render a window, keyboard scrolls it, ARIA stays correct', async ({ h }) => {
			await h.mount('TreeAdvanced', { virtual: true, folders: 100, per: 100 });
			const items = h.stage.getByRole('treeitem');
			const n0 = await items.count();
			expect(n0).toBeGreaterThan(5);
			expect(n0).toBeLessThan(60);
			await expect(h.stage.locator('li[tabindex="0"]')).toHaveCount(1);
			await row(h, 'f0').focus();
			await expect(row(h, 'f0')).toHaveAttribute('aria-setsize', '100');
			await expect(row(h, 'f0-0')).toHaveAttribute('aria-level', '2');
			await expect(row(h, 'f0-5')).toHaveAttribute('aria-posinset', '6');
			await h.page.keyboard.press('End');
			await expect(row(h, 'f99-99')).toBeFocused();
			await expect(row(h, 'f99-99')).toBeInViewport();
			await expect(row(h, 'f99-99')).toHaveAttribute('aria-posinset', '100');
			expect(await items.count()).toBeLessThan(60);
			await h.page.keyboard.press('ArrowUp');
			await expect(row(h, 'f99-98')).toBeFocused();
			await h.page.keyboard.press('Home');
			await expect(row(h, 'f0')).toBeFocused();
			await h.page.keyboard.press('PageDown');
			const id = await h.page.evaluate(() => document.activeElement?.getAttribute('data-id'));
			expect(id).not.toBe('f0');
			await expect(h.page.locator(`li[data-id="${id}"]`)).toBeInViewport();
			// mouse wheel scrolling swaps the window and keeps a tab stop
			const scroll = h.stage.locator('.scroll');
			await scroll.evaluate((el) => (el.scrollTop = 5050 * 28));
			await expect(row(h, 'f50')).toBeVisible();
			await expect(h.stage.locator('li[tabindex="0"]')).toHaveCount(1);
			expect(await h.stage.getByRole('treeitem').count()).toBeLessThan(60);
		});

		test('virtual: rowHeight overrides the density token', async ({ h }) => {
			await h.mount('TreeAdvanced', { virtual: true, folders: 20, per: 20, rowHeight: 40 });
			const box = await row(h, 'f0').boundingBox();
			expect(Math.round(box!.height)).toBe(40);
			await h.stage.locator('.scroll').evaluate((el) => (el.scrollTop = 400));
			await expect(row(h, 'f0')).toHaveCount(0); // 10 rows scrolled away, beyond the overscan
		});

		test('drag and drop: pointer drop positions, vetoes and Escape', async ({ h }) => {
			await h.mount('TreeAdvanced', { draggable: true, multiple: true });
			const drag = async (from: string, to: string, f: number, esc = false) => {
				const a = (await row(h, from).boundingBox())!, b = (await row(h, to).boundingBox())!;
				await h.page.mouse.move(a.x + 60, a.y + a.height / 2);
				await h.page.mouse.down();
				await h.page.mouse.move(a.x + 60, a.y + a.height / 2 + 12, { steps: 3 });
				await h.page.mouse.move(b.x + 60, b.y + b.height * f, { steps: 5 });
				if (esc) { await h.page.keyboard.press('Escape'); }
				await h.page.mouse.up();
			};
			await drag('f0-0', 'f2', 0.5);
			expect((await h.events('drop')).at(-1)!.args).toEqual([['f0-0'], 'f2', 'inside']);
			await drag('f0-0', 'f2', 0.05);
			expect((await h.events('drop')).at(-1)!.args).toEqual([['f0-0'], 'f2', 'before']);
			await drag('f0-0', 'f2', 0.95);
			expect((await h.events('drop')).at(-1)!.args).toEqual([['f0-0'], 'f2', 'after']);
			// canDrop veto on f1/inside falls back to the nearest edge
			await drag('f0-0', 'f1', 0.4);
			expect((await h.events('drop')).at(-1)!.args).toEqual([['f0-0'], 'f1', 'before']);
			// never onto itself or a descendant
			const n = (await h.events('drop')).length;
			await drag('f0', 'f0-1', 0.5);
			expect((await h.events('drop')).length).toBe(n);
			// Escape cancels
			await drag('f0-0', 'f2', 0.5, true);
			expect((await h.events('drop')).length).toBe(n);
			// multi-selection travels together; a click after a drag does not change selection
			await row(h, 'f1-0').click();
			await row(h, 'f1-2').click({ modifiers: ['Shift'] });
			await drag('f1-1', 'f2', 0.5);
			expect((await h.events('drop')).at(-1)!.args).toEqual([['f1-0', 'f1-1', 'f1-2'], 'f2', 'inside']);
			expect(await h.val('selectedIds')).toEqual(['f1-0', 'f1-1', 'f1-2']);
			await expect(h.stage.locator('li[data-drop]')).toHaveCount(0); // indicator is gone
		});

		test('drag indicator shows while dragging', async ({ h }) => {
			await h.mount('TreeAdvanced', { draggable: true });
			const a = (await row(h, 'f0-0').boundingBox())!, b = (await row(h, 'f2').boundingBox())!;
			await h.page.mouse.move(a.x + 60, a.y + 10);
			await h.page.mouse.down();
			await h.page.mouse.move(b.x + 60, b.y + b.height * 0.5, { steps: 6 });
			await expect(row(h, 'f2')).toHaveAttribute('data-drop', 'inside');
			await expect(row(h, 'f0-0')).toHaveAttribute('data-cut', 'true');
			await h.page.mouse.up();
		});

		test('keyboard move: Ctrl+X then Ctrl+V / Ctrl+Shift+V / Ctrl+Alt+V with live announcements', async ({ h }) => {
			await h.mount('TreeAdvanced', { draggable: true });
			const live = h.stage.locator('.sr');
			await row(h, 'f0-0').focus();
			await h.page.keyboard.press('ControlOrMeta+x');
			await expect(row(h, 'f0-0')).toHaveAttribute('data-cut', 'true');
			await expect(live).toContainText('"File 0-0" cut');
			await row(h, 'f2').focus();
			await h.page.keyboard.press('ControlOrMeta+v');
			expect((await h.events('drop')).at(-1)!.args).toEqual([['f0-0'], 'f2', 'inside']);
			await expect(live).toContainText('Moved "File 0-0" into "Folder 2"');
			await expect(row(h, 'f0-0')).not.toHaveAttribute('data-cut');
			// positions
			await row(h, 'f0-1').focus();
			await h.page.keyboard.press('ControlOrMeta+x');
			await row(h, 'f2').focus();
			await h.page.keyboard.press('ControlOrMeta+Shift+v');
			expect((await h.events('drop')).at(-1)!.args).toEqual([['f0-1'], 'f2', 'after']);
			await row(h, 'f0-1').focus();
			await h.page.keyboard.press('ControlOrMeta+x');
			await row(h, 'f2').focus();
			await h.page.keyboard.press('ControlOrMeta+Alt+v');
			expect((await h.events('drop')).at(-1)!.args).toEqual([['f0-1'], 'f2', 'before']);
			// vetoed target: announced, nothing dropped, cut kept until Escape
			const n = (await h.events('drop')).length;
			await row(h, 'f0-1').focus();
			await h.page.keyboard.press('ControlOrMeta+x');
			await row(h, 'f1').focus();
			await h.page.keyboard.press('ControlOrMeta+v');
			await expect(live).toContainText('Cannot move');
			expect((await h.events('drop')).length).toBe(n);
			await h.page.keyboard.press('Escape');
			await expect(live).toContainText('Cut cancelled');
			await expect(row(h, 'f0-1')).not.toHaveAttribute('data-cut');
			// a node cannot be pasted into itself
			await row(h, 'f0').focus();
			await h.page.keyboard.press('ControlOrMeta+x');
			await row(h, 'f0-1').focus();
			await h.page.keyboard.press('ControlOrMeta+v');
			await expect(live).toContainText('Cannot move');
		});

		test('no drag without `draggable`', async ({ h }) => {
			await h.mount('TreeAdvanced', { draggable: false });
			const a = (await row(h, 'f0-0').boundingBox())!, b = (await row(h, 'f2').boundingBox())!;
			await h.page.mouse.move(a.x + 60, a.y + 10);
			await h.page.mouse.down();
			await h.page.mouse.move(b.x + 60, b.y + 10, { steps: 5 });
			await expect(h.stage.locator('li[data-drop]')).toHaveCount(0);
			await h.page.mouse.up();
			await row(h, 'f0-0').focus();
			await h.page.keyboard.press('ControlOrMeta+x');
			await expect(row(h, 'f0-0')).not.toHaveAttribute('data-cut');
		});
	});
