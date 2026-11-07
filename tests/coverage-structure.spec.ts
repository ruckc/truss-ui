import { test, expect } from './fixtures';
import { wanted } from './helpers';

// Edge cases of the structural components (Tree, Tabs, GridLayout, SplitPane, Button) and helpers
// (roving, table-export, grid-layout) that the matrix and the feature specs do not reach.
const row = (h: any, id: string) => h.stage.locator(`li[data-id="${id}"]`);
const focused = (h: any, id: string) => expect(row(h, id)).toBeFocused();

if (wanted('CoverageStructure'))
	test.describe('Tree: structure edge cases', () => {
		test('the measured row height survives the tree being hidden', async ({ h }) => {
			await h.mount('TreeAdvanced', {});
			const before = (await row(h, 'f0').boundingBox())!.height;
			await h.page.evaluate(() => { document.getElementById('stage')!.style.display = 'none'; });
			await h.settle(150);
			await h.page.evaluate(() => { document.getElementById('stage')!.style.display = ''; });
			await h.settle(150);
			expect((await row(h, 'f0').boundingBox())!.height).toBe(before);
		});

		test('height accepts a CSS string, a number, or defaults to 20rem when virtual', async ({ h }) => {
			const scroll = h.stage.locator('.scroll');
			await h.mount('TreeAdvanced', { height: '200px' });
			await expect(scroll).toHaveCSS('height', '200px');
			await h.mount('TreeAdvanced', { height: 150 });
			await expect(scroll).toHaveCSS('height', '150px');
			await h.mount('TreeAdvanced', { virtual: true, height: 'auto' });
			const rem = await h.page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
			await expect(scroll).toHaveCSS('height', `${20 * rem}px`);
			// a plain tree has no fixed height and does not scroll
			await h.mount('TreeAdvanced', {});
			await expect(scroll).not.toHaveAttribute('data-scroll');
		});

		test('a non-virtual tree with a height scrolls without dropping rows', async ({ h }) => {
			await h.mount('TreeAdvanced', { height: 120 });
			await scrollTo(h, 80);
			expect(await h.stage.getByRole('treeitem').count()).toBe(12);
		});

		test('a zero-height virtual tree pages by the default viewport', async ({ h }) => {
			await h.mount('TreeAdvanced', { virtual: true, height: 0 });
			const ids: string[] = await h.stage.locator('li').evaluateAll((els: HTMLElement[]) => els.map((e) => e.dataset.id!));
			const rowH = (await row(h, 'f0').boundingBox())!.height;
			await row(h, 'f0').focus();
			await h.page.keyboard.press('PageDown');
			await focused(h, ids[Math.floor(280 / rowH) - 1]);
			await h.page.keyboard.press('PageUp');
			await focused(h, 'f0');
		});

		test('arrow keys move between parents and children', async ({ h }) => {
			await h.mount('TreeAdvanced', {});
			await row(h, 'f0').focus();
			await h.page.keyboard.press('ArrowRight'); // open: step into the first child
			await focused(h, 'f0-0');
			await h.page.keyboard.press('ArrowRight'); // a leaf has nowhere to go
			await focused(h, 'f0-0');
			await h.page.keyboard.press('ArrowLeft'); // back to the parent
			await focused(h, 'f0');
			await h.page.keyboard.press('ArrowLeft'); // collapse
			await expect(row(h, 'f0')).toHaveAttribute('aria-expanded', 'false');
			await h.page.keyboard.press('ArrowLeft'); // a closed root has no parent
			await focused(h, 'f0');
			await h.page.keyboard.press('ArrowRight');
			await expect(row(h, 'f0')).toHaveAttribute('aria-expanded', 'true');
			// PageDown / PageUp move by a screenful, clamped to the ends
			await h.settle(100); // the viewport height follows the expanded rows
			await h.page.keyboard.press('PageDown');
			await focused(h, 'f2-2');
			await h.page.keyboard.press('PageUp');
			await focused(h, 'f0');
		});

		test('unhandled keys are left to the browser', async ({ h }) => {
			await h.mount('TreeAdvanced', {});
			const handled = await row(h, 'f1').evaluate((el: HTMLElement) => !el.dispatchEvent(new KeyboardEvent('keydown', { key: 'x', bubbles: true, cancelable: true })));
			expect(handled).toBe(false);
			const arrow = await row(h, 'f1').evaluate((el: HTMLElement) => !el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })));
			expect(arrow).toBe(true);
		});

		test('Space selects in single mode and toggles a checkbox in checkable mode', async ({ h }) => {
			await h.mount('TreeAdvanced', {});
			await row(h, 'f1').focus();
			await h.page.keyboard.press('Space');
			expect(await h.val('selected')).toBe('f1');
			await h.mount('Tree', { checkable: true, expanded: ['a'] });
			await row(h, 'a1').focus();
			await h.page.keyboard.press('Space');
			await expect(h.stage.getByRole('checkbox', { name: 'Select Alpha 1' })).toBeChecked();
			await h.page.keyboard.press('Space');
			await expect(h.stage.getByRole('checkbox', { name: 'Select Alpha 1' })).not.toBeChecked();
		});

		test('lazy children that fail to load collapse the node again', async ({ h }) => {
			await h.mount('Tree', { lazy: 'fail', expanded: [] });
			await row(h, 'b').locator('.tw').click();
			await expect(row(h, 'b')).toHaveAttribute('aria-expanded', 'false');
		});

		test('the twisty collapses an open node; double-click on a leaf only activates', async ({ h }) => {
			await h.mount('TreeAdvanced', { activate: true });
			await row(h, 'f0').locator('.tw').click();
			await expect(row(h, 'f0')).toHaveAttribute('aria-expanded', 'false');
			await row(h, 'f1-0').dblclick();
			expect((await h.events('activate')).map((e: any) => e.args[0])).toEqual(['f1-0']);
		});

		test('disabled nodes cannot be activated, selected or cut', async ({ h }) => {
			await h.mount('TreeAdvanced', { activate: true, draggable: true });
			await row(h, 'f0-2').focus();
			await h.page.keyboard.press('Enter');
			await h.page.keyboard.press('ControlOrMeta+x');
			await row(h, 'f0-2').dblclick({ force: true }); // aria-disabled rows fail Playwright's actionability check
			expect(await h.events('activate')).toHaveLength(0);
			expect(await h.val('selected')).toBeUndefined();
			await expect(row(h, 'f0-2')).not.toHaveAttribute('data-cut');
			await expect(h.stage.locator('.sr')).toHaveText('');
		});

		test('Enter on a node inside a multi-selection keeps the selection', async ({ h }) => {
			await h.mount('TreeAdvanced', { activate: true, multiple: true });
			await row(h, 'f0-0').click();
			await row(h, 'f0-1').click({ modifiers: ['ControlOrMeta'] });
			await row(h, 'f0-0').focus();
			await h.page.keyboard.press('Enter');
			expect((await h.events('activate')).map((e: any) => e.args[0])).toEqual(['f0-0']);
			expect(await h.val('selectedIds')).toEqual(['f0-0', 'f0-1']);
			await row(h, 'f1').focus(); // outside the selection: Enter selects it first
			await h.page.keyboard.press('Enter');
			expect(await h.val('selectedIds')).toEqual(['f1']);
		});

		test('range anchors: initial selection, none at all, and an anchor that was collapsed away', async ({ h }) => {
			await h.mount('TreeAdvanced', { multiple: true, selected0: 'f1-0' });
			await expect(row(h, 'f1-0')).toHaveAttribute('aria-selected', 'true');
			await row(h, 'f1-2').click({ modifiers: ['Shift'] }); // no anchor yet: the bound `selected` is the start
			expect(await h.val('selectedIds')).toEqual(['f1-0', 'f1-1', 'f1-2']);

			await h.mount('TreeAdvanced', { multiple: true });
			await row(h, 'f1').click({ modifiers: ['Shift'] }); // nothing selected: a range of one
			expect(await h.val('selectedIds')).toEqual(['f1']);

			await h.mount('TreeAdvanced', { multiple: true });
			await row(h, 'f0-1').click();
			await row(h, 'f0').focus();
			await h.page.keyboard.press('ArrowLeft'); // collapse: the anchor row disappears
			await expect(row(h, 'f0-1')).toHaveCount(0);
			await row(h, 'f1').click({ modifiers: ['Shift'] });
			expect(await h.val('selectedIds')).toEqual(['f1']);
		});

		test('a node menu that offers nothing keeps the browser menu', async ({ h }) => {
			await h.mount('TreeAdvanced', { menuEmpty: true });
			const left = (loc: any) => loc.evaluate((el: HTMLElement) => el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
			expect(await left(row(h, 'f0'))).toBe(true); // not prevented
			await row(h, 'f1').focus();
			await h.page.keyboard.press('ContextMenu');
			await h.page.keyboard.press('Shift+F10');
			await expect(h.page.getByRole('menu')).toHaveCount(0);
			await h.mount('TreeAdvanced', { menu: true });
			expect(await left(row(h, 'f0'))).toBe(false); // the tree's own menu replaces it
			await h.page.keyboard.press('Escape');
			await h.mount('TreeAdvanced', {});
			await row(h, 'f1').focus();
			await h.page.keyboard.press('ContextMenu'); // no nodeMenu at all
			await expect(h.page.getByRole('menu')).toHaveCount(0);
		});

		test('right-click inside the node actions is left alone; clicking away closes the menu', async ({ h }) => {
			await h.mount('TreeAdvanced', { menu: true, actions: true });
			await row(h, 'f1').hover();
			await h.stage.getByRole('button', { name: 'Rename Folder 1' }).click({ button: 'right' });
			await expect(h.page.getByRole('menu')).toHaveCount(0);
			await row(h, 'f2').click({ button: 'right' });
			await expect(h.page.getByRole('menu', { name: 'Node actions' })).toBeVisible();
			await h.page.mouse.click(2, 2);
			await expect(h.page.getByRole('menu')).toHaveCount(0);
		});

		test('without canDrop every drop target is allowed', async ({ h }) => {
			await h.mount('TreeAdvanced', { draggable: true, canDropAll: true });
			await dragRow(h, 'f0-0', 'f1', 0.5);
			expect((await h.events('drop')).at(-1)!.args).toEqual([['f0-0'], 'f1', 'inside']);
			// a disabled node is never a target
			const n = (await h.events('drop')).length;
			await dragRow(h, 'f1-0', 'f0-2', 0.5);
			expect((await h.events('drop')).length).toBe(n);
		});

		test('dragging near the edges auto-scrolls a virtual tree', async ({ h }) => {
			await h.mount('TreeAdvanced', { draggable: true, virtual: true, folders: 20, per: 20 });
			const box = (await h.stage.locator('.scroll').boundingBox())!;
			const a = (await row(h, 'f0').boundingBox())!;
			await h.page.mouse.move(a.x + 60, a.y + a.height / 2);
			await h.page.mouse.down();
			await h.page.mouse.move(a.x + 60, a.y + a.height / 2 + 20, { steps: 3 });
			for (let i = 0; i < 10; i++) await h.page.mouse.move(a.x + 60, box.y + box.height - 8 - (i % 2));
			const down = await h.stage.locator('.scroll').evaluate((el) => el.scrollTop);
			expect(down).toBeGreaterThan(40);
			for (let i = 0; i < 20; i++) await h.page.mouse.move(a.x + 60, box.y + 6 + (i % 2));
			expect(await h.stage.locator('.scroll').evaluate((el) => el.scrollTop)).toBeLessThan(down);
			await h.page.keyboard.press('Escape');
			await h.page.mouse.up();
			expect(await h.events('drop')).toHaveLength(0);
			await expect(h.stage.locator('.sr')).toHaveText(/Move cancelled/);
		});

		test('Escape before the drag starts is a no-op, and the click after a drag is swallowed', async ({ h }) => {
			await h.mount('TreeAdvanced', { draggable: true });
			const a = (await row(h, 'f0-0').boundingBox())!;
			await h.page.mouse.move(a.x + 60, a.y + a.height / 2);
			await h.page.mouse.down();
			await h.page.keyboard.press('Escape');
			await h.page.mouse.up(); // an ordinary click
			expect(await h.val('selected')).toBe('f0-0');
			await expect(h.stage.locator('.sr')).toHaveText('');

			await row(h, 'f1').click();
			await h.page.mouse.move(a.x + 60, a.y + a.height / 2);
			await h.page.mouse.down();
			await h.page.mouse.move(a.x + 60, a.y + a.height / 2 + 30, { steps: 4 });
			await h.page.mouse.move(a.x + 60, a.y + a.height / 2, { steps: 4 });
			await h.page.mouse.up(); // released on the row it started from: no drop, no selection change
			expect(await h.val('selected')).toBe('f1');
			expect(await h.events('drop')).toHaveLength(0);
		});
	});

async function dragRow(h: any, from: string, to: string, f: number) {
	const a = (await row(h, from).boundingBox())!, b = (await row(h, to).boundingBox())!;
	await h.page.mouse.move(a.x + 60, a.y + a.height / 2);
	await h.page.mouse.down();
	await h.page.mouse.move(a.x + 60, a.y + a.height / 2 + 12, { steps: 3 });
	await h.page.mouse.move(b.x + 60, b.y + b.height * f, { steps: 5 });
	await h.page.mouse.up();
}
async function scrollTo(h: any, top: number) {
	await h.stage.locator('.scroll').evaluate((el: HTMLElement, t: number) => { el.scrollTop = t; el.dispatchEvent(new Event('scroll')); }, top);
}

// ───────────────────────────── Tabs
if (wanted('CoverageStructure'))
	test.describe('Tabs: edge cases', () => {
		const doc = { variant: 'document', count: 4, closable: true, dirty: true, value: 'none' };
		const order = (h: any) => h.stage.locator('[role="tab"]').evaluateAll((els: HTMLElement[]) => els.map((e) => e.dataset.id));
		const tab = (h: any, name: string) => h.stage.locator(`[role="tab"][data-id="${name.slice(-1).toLowerCase()}"]`);

		test('line variant: Home, End and wrapping arrows activate the tab; other keys are ignored', async ({ h }) => {
			await h.mount('Tabs', { variant: 'line', count: 4, value: 'none' });
			await tab(h, 'Tab A').focus();
			await h.page.keyboard.press('End');
			expect(await h.val('value')).toBe('d');
			await h.page.keyboard.press('Home');
			expect(await h.val('value')).toBe('a');
			await h.page.keyboard.press('ArrowLeft'); // wraps to the last
			expect(await h.val('value')).toBe('d');
			await h.page.keyboard.press('ArrowRight'); // and back to the first
			expect(await h.val('value')).toBe('a');
			await h.page.keyboard.press('ArrowDown');
			await h.page.keyboard.press('x');
			expect(await h.val('value')).toBe('a');
			await expect(tab(h, 'Tab A')).toBeFocused();
		});

		for (const variant of ['line', 'document']) {
			test(`${variant}: no tabs, no panel`, async ({ h }) => {
				await h.mount('Tabs', { variant, count: 0, value: 'none' });
				await expect(h.stage.getByRole('tab')).toHaveCount(0);
				await expect(h.stage.getByRole('tabpanel')).toHaveCount(0);
			});
		}

		test('closing a group where the host removes every tab at once tolerates stale ids', async ({ h }) => {
			await h.mount('Tabs', { ...doc, closeAll: true });
			await tab(h, 'Tab B').click({ button: 'right' });
			await h.page.getByRole('menuitem', { name: 'Close others' }).click();
			expect((await h.events('close')).map((e: any) => e.args[0])).toEqual(['a']); // the rest were already gone
			await expect(h.stage.getByRole('tab')).toHaveCount(0);
			await expect(h.stage.getByRole('tabpanel')).toHaveCount(0);
		});

		test('keys pressed on a close button do not act on the tab', async ({ h }) => {
			await h.mount('Tabs', doc);
			await h.stage.getByRole('button', { name: 'Close Tab B' }).focus();
			await h.page.keyboard.press('Delete');
			await h.page.keyboard.press('ArrowRight');
			expect(await h.events('close')).toHaveLength(0);
			await expect(h.stage.getByRole('tab')).toHaveCount(4);
		});

		test('reordering left, at the ends, and with a tiny pointer move', async ({ h }) => {
			await h.mount('Tabs', doc);
			await tab(h, 'Tab C').focus();
			await h.page.keyboard.press('Control+Shift+ArrowLeft');
			expect(await order(h)).toEqual(['a', 'c', 'b', 'd']);
			await h.page.keyboard.press('Control+Shift+Home');
			await h.page.keyboard.press('Control+Shift+ArrowLeft'); // already first
			expect(await order(h)).toEqual(['c', 'a', 'b', 'd']);
			expect(await h.events('reorder')).toHaveLength(2);
			// a 2px wobble is a click, not a drag
			const b = (await tab(h, 'Tab B').boundingBox())!;
			await h.page.mouse.move(b.x + 10, b.y + 10);
			await h.page.mouse.down();
			await h.page.mouse.move(b.x + 12, b.y + 10);
			await h.page.mouse.up();
			expect(await h.events('reorder')).toHaveLength(2);
		});

		test('pointer drag to the left and past the last tab', async ({ h }) => {
			await h.mount('Tabs', doc);
			const c = (await tab(h, 'Tab C').boundingBox())!, a = (await tab(h, 'Tab A').boundingBox())!;
			await h.page.mouse.move(c.x + 10, c.y + 10);
			await h.page.mouse.down();
			await h.page.mouse.move(a.x + 4, a.y + 10, { steps: 8 });
			await expect(h.stage.locator('.tab[data-id="a"]')).toHaveAttribute('data-drop', 'before');
			await h.page.mouse.up();
			expect(await order(h)).toEqual(['c', 'a', 'b', 'd']);
			const d = (await tab(h, 'Tab D').boundingBox())!, first = (await tab(h, 'Tab C').boundingBox())!;
			await h.page.mouse.move(first.x + 10, first.y + 10);
			await h.page.mouse.down();
			await h.page.mouse.move(d.x + d.width + 30, d.y + 10, { steps: 8 });
			await expect(h.stage.locator('.tab[data-id="d"]')).toHaveAttribute('data-drop', 'after');
			await h.page.mouse.up();
			expect(await order(h)).toEqual(['a', 'b', 'd', 'c']);
		});

		test('overflow menu with link tabs, a disabled tab and unsaved markers', async ({ h }) => {
			await h.mount('Tabs', { ...doc, href: true, disabledTab: true });
			await h.page.evaluate(() => { document.getElementById('stage')!.style.width = '240px'; });
			await h.stage.getByRole('button', { name: 'All tabs' }).click();
			await expect(h.page.getByRole('menuitem', { name: 'Tab A (unsaved)' })).toHaveAttribute('href', '#tab-a');
			await expect(h.page.getByRole('menuitem', { name: 'Tab B' })).toBeDisabled();
			await expect(h.page.getByRole('menuitem', { name: 'Tab C' })).toHaveAttribute('href', '#tab-c');
		});

		test('link tabs: a disabled one is a button, modifier clicks do not select', async ({ h }) => {
			await h.mount('Tabs', { ...doc, href: true, disabledTab: true });
			expect(await tab(h, 'Tab B').evaluate((e: HTMLElement) => e.tagName)).toBe('BUTTON');
			await expect(tab(h, 'Tab B')).toBeDisabled();
			const c = tab(h, 'Tab C');
			expect(await c.evaluate((e: HTMLElement) => e.tagName)).toBe('A');
			for (const mod of ['ctrlKey', 'metaKey', 'shiftKey'])
				await c.evaluate((el: HTMLElement, m: string) => { el.addEventListener('click', (e) => e.preventDefault(), { once: true }); el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, [m]: true })); }, mod);
			await expect(h.stage.getByRole('tab', { selected: true })).toHaveAttribute('data-id', 'a');
			await c.evaluate((el: HTMLElement) => { el.addEventListener('click', (e) => e.preventDefault(), { once: true }); el.click(); });
			expect(await h.val('value')).toBe('c');
		});

		test('an active tab that goes away falls back to the first enabled one', async ({ h }) => {
			await h.mount('Tabs', { ...doc, value: 'b' });
			await expect(h.stage.getByRole('tab', { selected: true })).toHaveAttribute('data-id', 'b');
			await h.stage.getByRole('button', { name: 'Close Tab B' }).click();
			await expect(h.stage.getByRole('tab', { selected: true })).toHaveAttribute('data-id', 'a');
			await expect(h.stage.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', /-tab-a$/);
		});
	});

// ───────────────────────────── GridLayout
if (wanted('CoverageStructure'))
	test.describe('GridLayout: edge cases', () => {
		const base = { cols: 12, editable: true, handle: false, breakpoints: false, withStatic: false };
		const tile = (h: any, id: string) => h.stage.locator(`.tile[data-id="${id}"]`);
		const live = (h: any) => h.stage.locator('[role="status"]');
		const cell = (h: any, id: string) => tile(h, id).evaluate((el: HTMLElement) => [el.dataset.x, el.dataset.y, el.dataset.w, el.dataset.h].map(Number));
		const centre = async (loc: any) => { const b = (await loc.boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };

		test('default row height and gap follow the density tokens', async ({ h }) => {
			await h.mount('GridLayout', { ...base, defaults: true });
			await expect(h.stage.locator('.gl')).toHaveAttribute('style', /var\(--tr-gap\)/);
			await expect(h.stage.locator('.gl')).toHaveAttribute('style', /var\(--tr-row-h\) \* 2/);
			await expect(h.stage.locator('.tile')).toHaveCount(4);
		});

		test('keyboard: edges refuse further moves and resizes, a no-op drop commits nothing', async ({ h }) => {
			await h.mount('GridLayout', base);
			const a = tile(h, 'a');
			await a.focus();
			await a.press('Enter');
			await a.press('ArrowLeft'); // already in column 0
			await expect(live(h)).toContainText('Cannot move further');
			await a.press('ArrowUp');
			await expect(live(h)).toContainText('Cannot move further');
			await a.press('Shift+ArrowUp'); // h 2 -> 1
			await expect(live(h)).toContainText('Resized');
			await a.press('Shift+ArrowUp'); // min height is 1
			await expect(live(h)).toContainText('Cannot resize further');
			await a.press('Shift+ArrowDown'); // back to the original size
			await a.press('Enter');
			expect(await h.events('change')).toHaveLength(0); // nothing differs from the start
			await expect(live(h)).toContainText('Dropped Tile a');
		});

		test('keyboard: other keys do nothing while picked up, static and nested targets are ignored', async ({ h }) => {
			await h.mount('GridLayout', { ...base, withStatic: true, interactive: true });
			const a = tile(h, 'a');
			await a.focus();
			await a.press('x'); // not picked up: nothing
			await a.press('Enter');
			await a.press('x'); // picked up: unknown key
			await expect(a).toHaveAttribute('data-picked', 'true');
			await a.press('Escape');
			await expect(a).not.toHaveAttribute('data-picked');
			await h.stage.getByTestId('btn-a').focus();
			await h.page.keyboard.press('Enter'); // from a child: the button, not the tile, handles it
			await expect(a).not.toHaveAttribute('data-picked');
			await expect(tile(h, 'b')).not.toHaveAttribute('tabindex', /.*/);
			expect(await h.events('change')).toHaveLength(0);
		});

		test('moving focus away cancels a pick-up; focus leaving a child does not', async ({ h }) => {
			await h.mount('GridLayout', { ...base, interactive: true });
			const a = tile(h, 'a');
			await a.focus();
			await a.press('Enter');
			await a.press('ArrowRight');
			await h.stage.getByTestId('btn-a').evaluate((el: HTMLElement) => el.dispatchEvent(new FocusEvent('focusout', { bubbles: true })));
			await expect(a).toHaveAttribute('data-picked', 'true');
			await tile(h, 'd').focus();
			await expect(a).not.toHaveAttribute('data-picked');
			await expect(live(h)).toHaveText('Move cancelled.');
			expect(await cell(h, 'a')).toEqual([0, 0, 4, 2]);
		});

		test('pointer: interactive content and non-handle areas do not start a drag; a wobble is not a drag', async ({ h }) => {
			await h.mount('GridLayout', { ...base, interactive: true });
			const btn = await centre(h.stage.getByTestId('btn-a'));
			await h.page.mouse.move(btn.x, btn.y);
			await h.page.mouse.down();
			await h.page.mouse.move(btn.x, btn.y + 200, { steps: 4 });
			await h.page.mouse.up();
			expect(await cell(h, 'a')).toEqual([0, 0, 4, 2]);
			const body = await centre(h.stage.getByTestId('in-a'));
			await h.page.mouse.move(body.x, body.y);
			await h.page.mouse.down();
			await h.page.mouse.move(body.x + 1, body.y + 1);
			await h.page.mouse.up();
			expect(await cell(h, 'a')).toEqual([0, 0, 4, 2]);
			expect(await h.events('change')).toHaveLength(0);

			await h.mount('GridLayout', { ...base, interactive: true, handle: true });
			const grip = await centre(h.stage.getByTestId('btn-a')); // inside the tile but outside the handle
			await h.page.mouse.move(grip.x, grip.y);
			await h.page.mouse.down();
			await h.page.mouse.move(grip.x, grip.y + 200, { steps: 4 });
			await h.page.mouse.up();
			expect(await h.events('change')).toHaveLength(0);
		});

		test('pointer: a cancelled drag restores the layout; a resize is announced', async ({ h }) => {
			await h.mount('GridLayout', base);
			const p = await centre(h.stage.getByTestId('in-d'));
			await h.page.mouse.move(p.x, p.y);
			await h.page.mouse.down();
			await h.page.mouse.move(p.x, p.y + 150, { steps: 5 });
			await expect(tile(h, 'd')).toHaveAttribute('data-active', 'true');
			await tile(h, 'd').evaluate((el: HTMLElement) => el.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1, bubbles: true })));
			await expect(tile(h, 'd')).not.toHaveAttribute('data-active');
			await h.page.mouse.up();
			expect(await cell(h, 'd')).toEqual([0, 2, 6, 2]);
			expect(await h.events('change')).toHaveLength(0);

			await tile(h, 'd').hover();
			const bb = (await tile(h, 'd').boundingBox())!;
			await h.page.mouse.move(bb.x + bb.width - 6, bb.y + bb.height - 6);
			await h.page.mouse.down();
			await h.page.mouse.move(bb.x + bb.width - 6 + 90, bb.y + bb.height - 6 + 70, { steps: 5 });
			await h.page.mouse.up();
			await expect(live(h)).toContainText('Resized Tile d');
		});

		test('a layout with no change from a drag commits nothing', async ({ h }) => {
			await h.mount('GridLayout', base);
			const p = await centre(h.stage.getByTestId('in-a'));
			await h.page.mouse.move(p.x, p.y);
			await h.page.mouse.down();
			await h.page.mouse.move(p.x + 10, p.y + 6, { steps: 3 }); // moved, but less than half a cell
			await h.page.mouse.up();
			expect(await h.events('change')).toHaveLength(0);
			expect(await cell(h, 'a')).toEqual([0, 0, 4, 2]);
		});
	});

// ───────────────────────────── SplitPane
if (wanted('CoverageStructure'))
	test.describe('SplitPane: edge cases', () => {
		test('Shift+arrow takes a bigger step; Enter and double-click reset; other keys are not handled', async ({ h }) => {
			await h.mount('SplitPane', { orientation: 'horizontal', size: 50, minFirst: 0, defaultSize: 25 });
			const bar = h.stage.getByRole('separator');
			await bar.focus();
			await bar.press('Shift+ArrowRight');
			expect(Number(await bar.getAttribute('aria-valuenow'))).toBe(60);
			await bar.press('Shift+ArrowLeft');
			await bar.press('Shift+ArrowLeft');
			expect(Number(await bar.getAttribute('aria-valuenow'))).toBe(40);
			const handled = await bar.evaluate((el: HTMLElement) => !el.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true })));
			expect(handled).toBe(false);
			expect(Number(await bar.getAttribute('aria-valuenow'))).toBe(40);
			await bar.press('Enter');
			expect(Number(await bar.getAttribute('aria-valuenow'))).toBe(25);
			await bar.press('End');
			await bar.dblclick();
			expect(Number(await bar.getAttribute('aria-valuenow'))).toBe(25);
			await h.page.mouse.move(0, 0);
			await bar.press('ArrowLeft');
			expect(Number(await bar.getAttribute('aria-valuenow'))).toBe(23);
		});

		test('a hidden pane keeps its bound size until it can be measured', async ({ h }) => {
			await h.page.evaluate(() => { document.getElementById('stage')!.style.display = 'none'; });
			await h.mount('SplitPane', { orientation: 'horizontal', size: 30, minFirst: 120, defaultSize: 50 }, { width: 300 });
			await h.settle(80);
			expect(await h.val('size')).toBe(30);
			await h.page.evaluate(() => { document.getElementById('stage')!.style.display = ''; });
			await h.settle(120);
			expect(await h.val('size')).toBeGreaterThanOrEqual(39.9); // 120px of 300px
			const total = (await h.stage.locator('.split').boundingBox())!.width;
			const first = (await h.stage.getByTestId('first').evaluate((el) => el.parentElement!.getBoundingClientRect())).width;
			expect(first).toBeGreaterThanOrEqual(119); // the minimum is enforced once the container has a size
			expect(first).toBeLessThan(total);
		});
	});

// ───────────────────────────── Button
if (wanted('CoverageStructure'))
	test.describe('Button: shortcut tooltip and disabled anchors', () => {
		const btn = (h: any) => h.stage.locator('.tr-btn');
		const tip = (h: any) => h.page.getByRole('tooltip');

		test('hover shows the shortcut after a delay and hides it on leave', async ({ h }) => {
			await h.mount('Button', { shortcut: 'mod+s', label: true });
			await expect(btn(h)).toHaveAttribute('aria-keyshortcuts', /S/i);
			await btn(h).hover();
			await expect(tip(h)).toBeVisible();
			await expect(tip(h)).toContainText('Label');
			await expect(btn(h)).toHaveAttribute('aria-describedby', /-tip$/);
			await h.page.mouse.move(0, 0);
			await expect(tip(h)).toHaveCount(0);
			await expect(btn(h)).not.toHaveAttribute('aria-describedby');
		});

		test('focus shows it at once; Escape and a press hide it; an existing description is kept', async ({ h }) => {
			await h.mount('Button', { shortcut: 'mod+s', label: true, describedby: 'desc' });
			await btn(h).focus();
			await expect(tip(h)).toBeVisible();
			await expect(btn(h)).toHaveAttribute('aria-describedby', /^desc .+-tip$/);
			await h.page.keyboard.press('Escape');
			await expect(tip(h)).toHaveCount(0);
			await expect(btn(h)).toHaveAttribute('aria-describedby', 'desc');
			await h.page.keyboard.press('Escape'); // nothing left to hide
			await btn(h).blur();
			await btn(h).focus();
			await expect(tip(h)).toBeVisible();
			await btn(h).dispatchEvent('pointerdown');
			await expect(tip(h)).toHaveCount(0);
			await btn(h).blur();
		});

		test('inside a dialog the tooltip mounts into the dialog', async ({ h }) => {
			await h.mount('Button', { shortcut: 'mod+s', label: true });
			await h.page.evaluate(() => {
				const d = document.createElement('dialog');
				d.id = 'tmp-dialog';
				document.getElementById('stage')!.append(d);
				d.show();
				d.append(document.querySelector('#stage .tr-btn')!);
			});
			await btn(h).focus();
			await expect(h.page.locator('#tmp-dialog [role="tooltip"]')).toBeVisible();
			await btn(h).blur();
			await h.page.evaluate(() => { const d = document.getElementById('tmp-dialog')!; document.getElementById('stage')!.append(...d.children); d.remove(); });
		});

		test('link buttons expose the shortcut; disabled or loading links become real buttons', async ({ h }) => {
			await h.mount('Button', { href: true, shortcut: 'mod+k', label: true });
			expect(await btn(h).evaluate((e: HTMLElement) => e.tagName)).toBe('A');
			await expect(btn(h)).toHaveAttribute('aria-keyshortcuts', /K/i);
			await h.mount('Button', { href: true, loading: true, anchor: 'blank', label: true });
			expect(await btn(h).evaluate((e: HTMLElement) => e.tagName)).toBe('BUTTON');
			await expect(btn(h)).toBeDisabled();
			await expect(btn(h)).toHaveAttribute('aria-busy', 'true');
			await expect(btn(h)).not.toHaveAttribute('target');
			await expect(btn(h)).not.toHaveAttribute('href');
			await h.mount('Button', { href: true, disabled: true, anchor: 'download', label: true });
			await expect(btn(h)).toBeDisabled();
			await expect(btn(h)).not.toHaveAttribute('download');
		});
	});

// ───────────────────────────── roving
if (wanted('CoverageStructure'))
	test.describe('roving: nested composites, text fields, direction', () => {
		const get = (h: any, name: string, role = 'button') => h.stage.getByTestId('rv').getByRole(role, { name, exact: true });
		const press = (h: any, key: string) => h.page.keyboard.press(key);

		test('items skip disabled / hidden / opted-out controls and one member of a radio group', async ({ h }) => {
			await h.mount('Roving', {});
			await get(h, 'One').focus();
			await press(h, 'ArrowRight');
			await expect(get(h, 'R2', 'radio')).toBeFocused(); // Two, Three, Skip and Hidden are passed over; the group counts once
			await expect(get(h, 'R2', 'radio')).toHaveAttribute('tabindex', '0');
			await expect(get(h, 'R1', 'radio')).toHaveAttribute('tabindex', '-1');
			await expect(get(h, 'One')).toHaveAttribute('tabindex', '-1');
			await press(h, 'Shift+ArrowRight'); // modified arrows are not ours
			await expect(get(h, 'R2', 'radio')).toBeFocused();
			await press(h, 'ArrowRight');
			await expect(get(h, 'Text', 'textbox')).toBeFocused();
		});

		test('text fields keep their caret movement until the caret is at the edge', async ({ h }) => {
			await h.mount('Roving', {});
			const text = get(h, 'Text', 'textbox');
			await text.focus();
			await text.evaluate((el: HTMLInputElement) => el.setSelectionRange(0, 3));
			await press(h, 'ArrowRight'); // a selection: the key collapses it
			await expect(text).toBeFocused();
			await text.evaluate((el: HTMLInputElement) => el.setSelectionRange(2, 2));
			await press(h, 'ArrowRight'); // caret in the middle
			await expect(text).toBeFocused();
			await press(h, 'End');
			await press(h, 'Home');
			await expect(text).toBeFocused();
			await text.evaluate((el: HTMLInputElement) => el.setSelectionRange(0, 0));
			await press(h, 'ArrowLeft'); // caret at the start leaves backwards
			await expect(get(h, 'R2', 'radio')).toBeFocused();
			await text.focus();
			await text.evaluate((el: HTMLInputElement) => el.setSelectionRange(5, 5));
			await press(h, 'ArrowRight'); // caret at the end leaves forwards
			await expect(get(h, 'Number', 'spinbutton')).toBeFocused();
		});

		test('number inputs and rich text never give an arrow key up', async ({ h }) => {
			await h.mount('Roving', {});
			const num = get(h, 'Number', 'spinbutton');
			await num.focus();
			await press(h, 'ArrowLeft');
			await press(h, 'ArrowRight');
			await expect(num).toBeFocused();
			const rich = get(h, 'Rich', 'textbox');
			await rich.focus();
			await press(h, 'ArrowRight');
			await press(h, 'ArrowLeft');
			await expect(rich).toBeFocused();
			await get(h, 'Last').focus();
			await press(h, 'ArrowRight'); // wraps
			await expect(get(h, 'One')).toBeFocused();
		});

		test('an opted-out control that has focus is not an item, so keys pass through', async ({ h }) => {
			await h.mount('Roving', {});
			await get(h, 'Skip').focus();
			await press(h, 'ArrowRight');
			await expect(get(h, 'Skip')).toBeFocused();
		});

		test('the tab stop follows disabling of the active item', async ({ h }) => {
			await h.mount('Roving', {});
			await expect(get(h, 'One')).toHaveAttribute('tabindex', '0');
			await get(h, 'One').evaluate((el: HTMLButtonElement) => { el.disabled = true; });
			await expect(get(h, 'R2', 'radio')).toHaveAttribute('tabindex', '0');
		});

		test('right-to-left mirrors the horizontal arrows', async ({ h }) => {
			await h.mount('Roving', { rtl: true });
			await get(h, 'One').focus();
			await press(h, 'ArrowLeft');
			await expect(get(h, 'R2', 'radio')).toBeFocused();
			await press(h, 'ArrowRight');
			await expect(get(h, 'One')).toBeFocused();
		});

		test('vertical containers use Up and Down', async ({ h }) => {
			await h.mount('Roving', { orientation: 'vertical' });
			await get(h, 'One').focus();
			await press(h, 'ArrowRight');
			await expect(get(h, 'One')).toBeFocused();
			await press(h, 'ArrowDown');
			await expect(get(h, 'R2', 'radio')).toBeFocused();
			await press(h, 'ArrowUp');
			await expect(get(h, 'One')).toBeFocused();
		});

		test('wrap: false stops at the ends', async ({ h }) => {
			await h.mount('Roving', { wrap: false });
			await get(h, 'One').focus();
			await press(h, 'ArrowLeft');
			await expect(get(h, 'One')).toBeFocused();
			await press(h, 'End');
			await expect(get(h, 'Last')).toBeFocused();
			await press(h, 'ArrowRight');
			await expect(get(h, 'Last')).toBeFocused();
			await press(h, 'Home');
			await expect(get(h, 'One')).toBeFocused();
		});

		test('an explicit selector picks the items and keeps nested groups out of it', async ({ h }) => {
			await h.mount('Roving', { selector: true });
			await get(h, 'One').focus();
			await press(h, 'ArrowRight'); // Three is aria-disabled, the radios are not items
			await expect(get(h, 'Text', 'textbox')).toBeFocused();
			await get(h, 'Last').focus();
			await expect(get(h, 'Last')).toHaveAttribute('tabindex', '0');
			await expect(get(h, 'One')).toHaveAttribute('tabindex', '-1');
		});
	});

// ───────────────────────────── table-export (pure)
if (wanted('CoverageStructure'))
	test.describe('table-export: values and quoting', () => {
		type Fn = (m: any) => unknown;
		const run = <T>(h: any, f: Fn): Promise<T> => h.page.evaluate((src: string) => new Function('m', `return (${src})(m)`)((window as any).__h.lib.tableExport), f.toString());

		test('displayValue: numbers, bigints, odd values and the formatter cache', async ({ h }) => {
			const out = await run<any>(h, (m) => {
				const c = { key: 'v', header: 'V', type: 'number' } as any;
				return [
					m.displayValue({ v: 1234.5 }, c, 'en-US'), m.displayValue({ v: 9876.5 }, c, 'en-US'), // second call reuses the formatter
					m.displayValue({ v: 10n ** 20n }, c, 'en-US'), m.displayValue({ v: NaN }, c, 'en-US'), m.displayValue({ v: Infinity }, c, 'en-US'),
					m.displayValue({ v: 'abc' }, c, 'en-US'), m.displayValue({ v: null }, c, 'en-US'), m.displayValue({}, c, 'en-US'),
					m.displayValue({ v: 1234 }, c).length > 0, m.displayValue({ v: '2024-03-01' }, { key: 'v', header: 'V', type: 'date' }).length > 0,
					m.displayValue({ v: 3 }, { key: 'v', header: 'V', format: (x: number, r: any) => `<${x}:${Object.keys(r)}>` }, 'en-US')
				];
			});
			expect(out).toEqual(['1,234.5', '9,876.5', '100,000,000,000,000,000,000', 'NaN', 'Infinity', 'abc', '', '', true, true, '<3:v>']);
		});

		test('displayValue: dates keep date-only values on their day and fall back for junk', async ({ h }) => {
			const out = await run<any>(h, (m) => {
				const d = { key: 'v', header: 'V', type: 'date' } as any, dt = { key: 'v', header: 'V', type: 'datetime' } as any;
				return [
					m.displayValue({ v: '2024-03-01' }, d, 'en-US'), m.displayValue({ v: '2024-03-02' }, d, 'en-US'),
					m.displayValue({ v: '2024-03-01T00:00:00Z' }, d, 'en-US'), // midnight is still just a date
					m.displayValue({ v: '2024-03-05T14:30:00' }, d, 'en-US').includes('Mar'),
					m.displayValue({ v: new Date(2024, 2, 5, 14, 30) }, dt, 'en-US'), m.displayValue({ v: new Date(2024, 2, 6, 9, 5) }, dt, 'en-US'),
					m.displayValue({ v: '2024-03-01' }, dt, 'en-US').includes('2024'),
					m.displayValue({ v: 'not a date' }, d, 'en-US'), m.displayValue({ v: 'nope' }, dt, 'en-US')
				];
			});
			expect(out[0]).toBe('Mar 1, 2024');
			expect(out[1]).toBe('Mar 2, 2024');
			expect(out[2]).toBe('Mar 1, 2024');
			expect(out[3]).toBe(true);
			expect(out[4]).toMatch(/^Mar 5, 2024, 2:30\sPM$/);
			expect(out[5]).toMatch(/^Mar 6, 2024, 9:05\sAM$/);
			expect(out[6]).toBe(true);
			expect(out.slice(7)).toEqual(['not a date', 'nope']);
		});

		test('displayValue: json, objects and unrepresentable values', async ({ h }) => {
			const out = await run<any>(h, (m) => {
				const j = { key: 'v', header: 'V', type: 'json' } as any, t = { key: 'v', header: 'V' } as any;
				const circ: any = {}; circ.self = circ;
				return [
					m.displayValue({ v: 'raw' }, j), m.displayValue({ v: { a: 1 } }, j), m.displayValue({ v: undefined }, j), m.displayValue({ v: circ }, j),
					m.displayValue({ v: 5n }, j), m.displayValue({ v: [1, 2] }, t), m.displayValue({ v: new Date(0) }, t) === String(new Date(0)), m.displayValue({ v: true }, t)
				];
			});
			expect(out).toEqual(['raw', '{"a":1}', '', '[object Object]', '5', '[1,2]', true, 'true']);
		});

		test('isoValue and titleValue', async ({ h }) => {
			const out = await run<any>(h, (m) => [
				m.isoValue(null, 'date'), m.isoValue('', 'datetime'), m.isoValue('garbage', 'date'),
				m.isoValue('2024-03-01', 'datetime'), // date-only stays date-only
				m.isoValue('2024-03-01T00:00:00Z', 'datetime'),
				m.isoValue(new Date(2024, 2, 5, 23, 30), 'date'), // local calendar day
				m.isoValue(Date.UTC(2024, 2, 5, 14, 30), 'datetime'),
				m.titleValue({ v: '2024-03-01' }, { key: 'v', header: 'V', type: 'date' }), m.titleValue({ v: '2024-03-01' }, { key: 'v', header: 'V', type: 'text' })
			]);
			expect(out).toEqual([undefined, undefined, undefined, '2024-03-01', '2024-03-01T00:00:00.000Z', '2024-03-05', '2024-03-05T14:30:00.000Z', '2024-03-01', undefined]);
		});

		test('CSV / TSV quoting and untyped values', async ({ h }) => {
			const out = await run<any>(h, (m) => {
				const cols = [{ key: 'a', header: 'Has, comma' }, { key: 'b', header: 'B' }, { key: 'c', header: 'C', format: (v: any) => `#${v}` }, { key: 'd', header: 'D', type: 'date' }] as any;
				const rows = [
					{ a: 'plain', b: 'say "hi"', c: 1, d: 'junk' },
					{ a: 'line\r\nbreak', b: new Date(Date.UTC(2020, 0, 2)), c: 2, d: null },
					{ a: { k: [1] }, b: 'tab\there', c: 3, d: '2024-03-01T12:00:00Z' }
				];
				return [m.toCsv(rows, cols), m.toTsv(rows, cols, { header: false }), m.serializeRows(rows, cols, 'csv', { header: false }), m.serializeRows(rows, cols, 'tsv'), m.serializeRows(rows, cols, (r: any[], c: any[]) => `${r.length}x${c.length}`), m.serializeRows(rows, cols, 'json')];
			});
			expect(out[0]).toBe('"Has, comma",B,C,D\r\nplain,"say ""hi""",#1,junk\r\n"line\r\nbreak",2020-01-02T00:00:00.000Z,#2,\r\n"{""k"":[1]}",tab\there,#3,2024-03-01');
			expect(out[1]).toBe('plain\t"say ""hi"""\t#1\tjunk\n"line\r\nbreak"\t2020-01-02T00:00:00.000Z\t#2\t\n"{""k"":[1]}"\t"tab\there"\t#3\t2024-03-01');
			expect(out[2]).toBe((out[0] as string).slice((out[0] as string).indexOf('\r\n') + 2));
			expect((out[3] as string).split('\n')[0]).toBe('Has, comma\tB\tC\tD');
			expect(out[4]).toBe('3x4');
			expect(JSON.parse(out[5] as string)[0]).toEqual({ a: 'plain', b: 'say "hi"', c: 1, d: 'junk' });
			expect(JSON.parse(out[5] as string)[1].d).toBeNull();
		});

		test('toJson keeps types, nulls missing values and passes unparsable dates through', async ({ h }) => {
			const out = await run<any>(h, (m) => JSON.parse(m.toJson([{ n: 1, d: '2024-03-01T10:00:00Z', e: 'x' }, { n: undefined, d: null, e: undefined }], [{ key: 'n', header: 'N' }, { key: 'd', header: 'D', type: 'datetime' }, { key: 'e', header: 'E', type: 'date' }] as any)));
			expect(out).toEqual([{ n: 1, d: '2024-03-01T10:00:00.000Z', e: 'x' }, { n: null, d: null, e: null }]);
		});

		test('clampItem treats maxH 0 as unbounded', async ({ h }) => {
			const out = await h.lib('gridLayout.clampItem', { id: 'a', x: 0, y: 0, w: 2, h: 9, maxH: 0 }, 12);
			expect(out.h).toBe(9);
		});
	});
