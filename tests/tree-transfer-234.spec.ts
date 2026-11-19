import { test, expect, type Harness } from './fixtures';

// TreeSelect (a cascader: combobox trigger + Tree in a Popover) and TransferList (a dual list box) (#234).

const trigger = (h: Harness) => h.stage.getByRole('combobox', { name: 'Place' });
const tree = (h: Harness) => h.page.getByRole('tree');
const ids: Record<string, string> = { Paris: 'paris', Lyon: 'lyon', Europe: 'eu', France: 'fr', Germany: 'de', Antarctica: 'aq', Bravo: 'b', 'Bravo kid': 'b-x' };
const row = (h: Harness, name: string) => h.page.locator(`[role=treeitem][data-id="${ids[name]}"]`);
const onchange = { onchange: '(ev) => (v) => ev("change", v)' };

test.describe('TreeSelect', () => {
	test('the trigger is a combobox that opens a labelled tree', async ({ h }) => {
		await h.mount('TreeSelect', { label: true, value: 'none' });
		const t = trigger(h);
		await expect(t).toHaveAttribute('aria-haspopup', 'tree');
		await expect(t).toHaveAttribute('aria-expanded', 'false');
		await expect(t).toHaveText('Select…');
		await t.click();
		await expect(t).toHaveAttribute('aria-expanded', 'true');
		const id = await t.getAttribute('aria-controls');
		await expect(h.page.locator(`[id="${id}"]`)).toHaveAttribute('role', 'tree');
		await expect(tree(h)).toHaveAccessibleName('Place');
		await expect(h.page.getByRole('treeitem').first()).toBeFocused();
		expect(await h.audit()).toEqual([]);
	});

	test('picks a node with the keyboard, shows its path, closes and refocuses the trigger', async ({ h }) => {
		await h.mount('TreeSelect', { label: true, value: 'none' }, { fns: onchange });
		const t = trigger(h);
		await t.focus();
		await t.press('ArrowDown');
		await expect(tree(h)).toBeVisible();
		await h.page.keyboard.press('ArrowRight');
		await h.page.keyboard.press('ArrowDown');
		await h.page.keyboard.press('ArrowRight');
		await h.page.keyboard.press('ArrowDown');
		await h.page.keyboard.press('Enter');
		await expect(tree(h)).toBeHidden();
		await expect(t).toBeFocused();
		await expect(t).toHaveText('Europe / France / Paris');
		expect(await h.val('value')).toBe('paris');
		expect((await h.events('change')).map((e) => e.args[0])).toEqual(['paris']);
	});

	test('opens with the chosen node revealed and selected; fullPath off shows just its label', async ({ h }) => {
		await h.mount('TreeSelect', { label: true, value: 'paris' });
		await expect(trigger(h)).toHaveText('Europe / France / Paris');
		await trigger(h).click();
		await expect(row(h, 'Paris')).toHaveAttribute('aria-selected', 'true');
		await expect(row(h, 'Paris')).toBeFocused();
		await h.page.keyboard.press('Escape');
		await expect(tree(h)).toBeHidden();
		await expect(trigger(h)).toBeFocused();
		await h.mount('TreeSelect', { label: true, value: 'paris', fullPath: false });
		await expect(trigger(h)).toHaveText('Paris');
	});

	test('a click picks; choosing the same node again changes nothing; Tab closes', async ({ h }) => {
		await h.mount('TreeSelect', { label: true, value: 'paris' }, { fns: onchange });
		await trigger(h).click();
		await row(h, 'Paris').click();
		await expect(tree(h)).toBeHidden();
		expect(await h.events('change')).toHaveLength(0);
		await trigger(h).click();
		await row(h, 'Lyon').click();
		expect(await h.val('value')).toBe('lyon');
		await trigger(h).click();
		await expect(tree(h)).toBeVisible();
		await h.page.keyboard.press('Tab');
		await expect(tree(h)).toBeHidden();
		await trigger(h).click();
		await trigger(h).click();
		await expect(tree(h)).toBeHidden();
	});

	test('leafOnly turns a click on a branch into expand and collapse', async ({ h }) => {
		await h.mount('TreeSelect', { label: true, value: 'none', leafOnly: true });
		await trigger(h).click();
		await row(h, 'Europe').click();
		await expect(tree(h)).toBeVisible();
		await expect(row(h, 'France')).toBeVisible();
		expect(await h.val('value')).toBeUndefined();
		await row(h, 'Europe').click();
		await expect(row(h, 'France')).toHaveCount(0);
		await row(h, 'Antarctica').click();
		expect(await h.val('value')).toBe('aq');
		await expect(trigger(h)).toHaveText('Antarctica');
	});

	test('a clear button empties a single choice', async ({ h }) => {
		await h.mount('TreeSelect', { label: true, value: 'paris', clearable: true });
		await h.stage.getByRole('button', { name: 'Clear' }).click();
		await expect(trigger(h)).toHaveText('Select…');
		await expect(trigger(h)).toBeFocused();
		expect(await h.val('value')).toBeUndefined();
		await expect(h.stage.getByRole('button', { name: 'Clear' })).toHaveCount(0);
		await h.mount('TreeSelect', { label: true, value: 'paris', clearable: false });
		await expect(h.stage.getByRole('button', { name: 'Clear' })).toHaveCount(0);
	});

	test('multiple: checkboxes choose leaves, a branch chooses all of its leaves, and the list stays open', async ({ h }) => {
		await h.mount('TreeSelect', { label: true, multiple: true, value: 'paris' }, { fns: onchange });
		await expect(trigger(h)).toHaveText('Paris');
		await trigger(h).click();
		await expect(tree(h)).toHaveAttribute('aria-multiselectable', 'true');
		await row(h, 'Lyon').click();
		await expect(tree(h)).toBeVisible();
		expect(await h.val('value')).toEqual(['paris', 'lyon']);
		await expect(trigger(h)).toHaveText('Paris, Lyon');
		await row(h, 'Germany').click();
		expect(await h.val('value')).toEqual(['paris', 'lyon', 'berlin']);
		await row(h, 'Germany').click();
		expect(await h.val('value')).toEqual(['paris', 'lyon']);
		await row(h, 'Lyon').focus();
		await h.page.keyboard.press('Space');
		expect(await h.val('value')).toEqual(['paris']);
		await h.page.keyboard.press('Escape');
		await h.stage.getByRole('button', { name: 'Clear' }).click();
		expect(await h.val('value')).toEqual([]);
		await expect(trigger(h)).toHaveText('Select…');
	});

	test('error, disabled and the empty list', async ({ h }) => {
		await h.mount('TreeSelect', { label: true, error: true, disabled: true, value: 'paris' });
		await expect(trigger(h)).toBeDisabled();
		await expect(trigger(h)).toHaveAttribute('aria-invalid', 'true');
		await expect(h.stage.getByText('Required')).toBeVisible();
		await expect(h.stage.getByRole('button', { name: 'Clear' })).toHaveCount(0);
		await h.mount('TreeSelect', { label: true, value: 'none' }, { props: { nodes: [] } });
		await trigger(h).click();
		await expect(h.page.getByText('No options')).toBeVisible();
		await h.mount('TreeSelect', { label: false, value: 'none' }, { props: { nodes: [] } });
		await expect(h.stage.getByRole('combobox', { name: 'Place' })).toBeVisible();
	});

	test('lazy children load through the tree and are shown by their own label', async ({ h }) => {
		await h.mount('TreeSelect', { label: true, value: 'none' }, { props: { nodes: [{ id: 'b', label: 'Bravo', hasChildren: true }] }, fns: { loadChildren: '() => async (n) => [{ id: n.id + "-x", label: n.label + " kid" }]' } });
		await trigger(h).click();
		await h.page.keyboard.press('ArrowRight');
		await expect(row(h, 'Bravo kid')).toBeVisible();
		await row(h, 'Bravo kid').click();
		await expect(trigger(h)).toHaveText('Bravo kid');
		expect(await h.val('value')).toBe('b-x');
	});

	test('values that are not in the tree show their id', async ({ h }) => {
		await h.mount('TreeSelect', { label: true, value: 'none' }, { props: { value: 'ghost' } });
		await expect(trigger(h)).toHaveText('ghost');
		await trigger(h).click();
		await expect(tree(h)).toBeVisible();
	});

	test('ArrowUp and ArrowDown open the list; a name posts an empty value while nothing is chosen; treeLabel names the tree', async ({ h }) => {
		await h.mount('TreeSelect', { label: true, value: 'none' }, { props: { name: 'place', treeLabel: 'Pick a place' } });
		await expect(h.stage.locator('input[type=hidden][name=place]')).toHaveValue('');
		await trigger(h).focus();
		await trigger(h).press('ArrowUp');
		await expect(h.page.getByRole('tree', { name: 'Pick a place' })).toBeVisible();
		await trigger(h).press('ArrowDown');
		await expect(tree(h)).toBeVisible();
		await h.mount('TreeSelect', { label: false, value: 'none' }, { omit: ['ariaLabel'] });
		await h.stage.locator('button[role=combobox]').click();
		await expect(h.page.getByRole('tree', { name: 'Options' })).toBeVisible();
	});

	test('light and dark themes keep the trigger and the list readable', async ({ h }) => {
		for (const t of ['light', 'dark'] as const) {
			await h.mount('TreeSelect', { label: true, value: 'paris' });
			await h.page.evaluate((x) => (window as any).__h.theme(x), t);
			await trigger(h).click();
			const [bg, fg] = await tree(h).evaluate((el) => { const s = getComputedStyle(el.closest('[data-tr-popover]') ?? el); return [s.backgroundColor, getComputedStyle(el.querySelector('li')!).color]; });
			expect(bg).not.toBe(fg);
			await h.page.keyboard.press('Escape');
		}
	});
});

const list = (h: Harness, name: string) => h.stage.getByRole('listbox', { name });
const opt = (h: Harness, side: string, name: string) => list(h, side).getByRole('option', { name, exact: true });
const mv = (h: Harness, name: string) => h.stage.getByRole('button', { name });

test.describe('TransferList', () => {
	test('two labelled listboxes in a labelled group, with named move buttons', async ({ h }) => {
		await h.mount('TransferList', { label: true, searchable: true, value: [] });
		await expect(h.stage.getByRole('group', { name: 'Roles' })).toBeVisible();
		await expect(list(h, 'Available').getByRole('option')).toHaveCount(4);
		await expect(list(h, 'Selected').getByRole('option')).toHaveCount(0);
		await expect(list(h, 'Selected')).toContainText('Empty');
		for (const n of ['Move selected to Selected', 'Move all to Selected', 'Move selected to Available', 'Move all to Available']) await expect(mv(h, n)).toBeVisible();
		expect(await h.audit()).toEqual([]);
	});

	test('click selects, the buttons move, the value keeps the order', async ({ h }) => {
		await h.mount('TransferList', { label: true, searchable: true, value: [] }, { fns: onchange });
		await expect(mv(h, 'Move selected to Selected')).toBeDisabled();
		await opt(h, 'Available', 'Delta').click();
		await opt(h, 'Available', 'Alpha').click();
		await expect(opt(h, 'Available', 'Alpha')).toHaveAttribute('aria-selected', 'true');
		await mv(h, 'Move selected to Selected').click();
		expect(await h.val('value')).toEqual(['a', 'd']);
		await expect(list(h, 'Selected').getByRole('option')).toHaveCount(2);
		await expect(h.stage.getByRole('status')).toHaveText('2 items moved to Selected');
		expect((await h.events('change')).at(-1)!.args[0]).toEqual(['a', 'd']);
		await opt(h, 'Selected', 'Delta').click();
		await mv(h, 'Move selected to Available').click();
		expect(await h.val('value')).toEqual(['a']);
		await expect(h.stage.getByRole('status')).toHaveText('Delta moved to Available');
		await mv(h, 'Move all to Selected').click();
		expect(await h.val('value')).toEqual(['a', 'b', 'c', 'd']);
		await mv(h, 'Move all to Available').click();
		expect(await h.val('value')).toEqual([]);
	});

	test('a range skips disabled items; navigating an empty list does nothing; a shrinking filter pulls the active row back', async ({ h }) => {
		await h.mount('TransferList', { label: true, searchable: true, optionDisabled: true, value: [] });
		await opt(h, 'Available', 'Alpha').click();
		await opt(h, 'Available', 'Delta').click({ modifiers: ['Shift'] });
		await expect(list(h, 'Available').locator('[aria-selected=true]')).toHaveCount(3);
		await expect(opt(h, 'Available', 'Charlie')).toHaveAttribute('aria-selected', 'false');
		await expect(h.stage.getByText('3/4')).toBeAttached();
		const src = list(h, 'Available');
		await src.press('End');
		await h.stage.getByRole('searchbox', { name: 'Filter Available' }).fill('br');
		await expect(src.getByRole('option')).toHaveCount(1);
		await expect(src).toHaveAttribute('aria-activedescendant', /-src-opt-0$/);
		await mv(h, 'Move all to Selected').click();
		await h.stage.getByRole('searchbox', { name: 'Filter Available' }).fill('zzz');
		await src.focus();
		await src.press('ArrowDown');
		await src.press('Home');
		await expect(src).not.toHaveAttribute('aria-activedescendant', /.+/);
	});

	test('double-click moves one item, Shift+click selects a range', async ({ h }) => {
		await h.mount('TransferList', { label: true, searchable: true, value: [] });
		await opt(h, 'Available', 'Bravo').dblclick();
		expect(await h.val('value')).toEqual(['b']);
		await opt(h, 'Available', 'Alpha').click();
		await opt(h, 'Available', 'Delta').click({ modifiers: ['Shift'] });
		await expect(list(h, 'Available').locator('[aria-selected=true]')).toHaveCount(3);
		await opt(h, 'Selected', 'Bravo').dblclick();
		expect(await h.val('value')).toEqual([]);
	});

	test('the keyboard: arrows, Space, Shift+arrows, Ctrl+A, Home, End and Enter', async ({ h }) => {
		await h.mount('TransferList', { label: true, searchable: true, value: [] });
		const src = list(h, 'Available');
		await src.focus();
		await expect(src).toHaveAttribute('aria-activedescendant', /-src-opt-0$/);
		await src.press('ArrowDown');
		await src.press('Space');
		await expect(opt(h, 'Available', 'Bravo')).toHaveAttribute('aria-selected', 'true');
		await src.press('Space');
		await expect(opt(h, 'Available', 'Bravo')).toHaveAttribute('aria-selected', 'false');
		await src.press('End');
		await expect(src).toHaveAttribute('aria-activedescendant', /-src-opt-3$/);
		await src.press('Shift+ArrowUp');
		await src.press('Shift+ArrowUp');
		await expect(src.locator('[aria-selected=true]')).toHaveCount(3);
		await src.press('Home');
		await src.press('ArrowUp');
		await expect(src).toHaveAttribute('aria-activedescendant', /-src-opt-0$/);
		await src.press('Control+a');
		await expect(src.locator('[aria-selected=true]')).toHaveCount(4);
		await src.press('Enter');
		expect(await h.val('value')).toEqual(['a', 'b', 'c', 'd']);
		await expect(src.getByRole('option')).toHaveCount(0);
		// with nothing selected, Enter and the arrow towards the other list move the active item
		const tgt = list(h, 'Selected');
		await tgt.focus();
		await tgt.press('ArrowDown');
		await tgt.press('ArrowLeft');
		expect(await h.val('value')).toEqual(['a', 'c', 'd']);
		await src.focus();
		await src.press('ArrowRight');
		expect(await h.val('value')).toEqual(['a', 'c', 'd', 'b']);
		await src.press('Enter');
		await src.press('x');
		expect(await h.val('value')).toEqual(['a', 'c', 'd', 'b']);
	});

	test('filters each list; Move all moves only what shows; an empty result says so', async ({ h }) => {
		await h.mount('TransferList', { label: true, searchable: true, value: [] });
		await h.stage.getByRole('searchbox', { name: 'Filter Available' }).fill('a');
		await expect(list(h, 'Available').getByRole('option')).toHaveCount(4);
		await h.stage.getByRole('searchbox', { name: 'Filter Available' }).fill('br');
		await expect(list(h, 'Available').getByRole('option')).toHaveCount(1);
		await mv(h, 'Move all to Selected').click();
		expect(await h.val('value')).toEqual(['b']);
		await h.stage.getByRole('searchbox', { name: 'Filter Available' }).fill('zzz');
		await expect(list(h, 'Available')).toContainText('No matches');
		await expect(mv(h, 'Move all to Selected')).toBeDisabled();
		await h.stage.getByRole('searchbox', { name: 'Filter Selected' }).fill('q');
		await expect(list(h, 'Selected')).toContainText('No matches');
		await h.stage.getByRole('searchbox', { name: 'Filter Selected' }).fill('');
		await expect(list(h, 'Selected').getByRole('option')).toHaveCount(1);
	});

	test('searchable off hides the filters', async ({ h }) => {
		await h.mount('TransferList', { label: true, searchable: false, value: ['b'] });
		await expect(h.stage.getByRole('searchbox')).toHaveCount(0);
		await expect(opt(h, 'Selected', 'Bravo')).toBeVisible();
		await expect(h.stage.getByText('1', { exact: true }).first()).toBeAttached();
	});

	test('disabled items stay put; descriptions are the accessible description', async ({ h }) => {
		await h.mount('TransferList', { label: true, searchable: true, optionDisabled: true, descriptions: true, value: [] });
		await expect(opt(h, 'Available', 'Charlie')).toHaveAttribute('aria-disabled', 'true');
		await opt(h, 'Available', 'Charlie').click({ force: true });
		await expect(opt(h, 'Available', 'Charlie')).toHaveAttribute('aria-selected', 'false');
		await mv(h, 'Move all to Selected').click();
		expect(await h.val('value')).toEqual(['a', 'b', 'd']);
		await expect(opt(h, 'Selected', 'Alpha')).toHaveAccessibleDescription('First');
		const src = list(h, 'Available');
		await src.focus();
		await src.press('Control+a');
		await expect(src.locator('[aria-selected=true]')).toHaveCount(0);
		await src.press('Enter');
		expect(await h.val('value')).toEqual(['a', 'b', 'd']);
	});

	test('disabled, hint and error', async ({ h }) => {
		await h.mount('TransferList', { label: true, searchable: true, disabled: true, hint: true, error: true, value: ['a'] });
		await expect(mv(h, 'Move all to Selected')).toBeDisabled();
		await expect(list(h, 'Selected')).toHaveAttribute('aria-invalid', 'true');
		await expect(list(h, 'Selected')).toHaveAccessibleDescription('Pick roles Required');
		await opt(h, 'Selected', 'Alpha').click({ force: true });
		await opt(h, 'Selected', 'Alpha').dblclick({ force: true });
		await list(h, 'Selected').press('Enter');
		expect(await h.val('value')).toEqual(['a']);
		await h.mount('TransferList', { searchable: true, value: [] });
		await expect(h.stage.getByRole('group')).toBeVisible();
	});

	test('names values that are not options are ignored; a hidden input per value', async ({ h }) => {
		await h.mount('TransferList', { label: true, searchable: true, value: [] }, { props: { name: 'roles', value: ['b', 'ghost', 'a'] } });
		await expect(list(h, 'Selected').getByRole('option')).toHaveCount(2);
		await expect(h.stage.locator('input[type=hidden][name=roles]')).toHaveCount(3);
	});

	test('stacks the lists in a narrow container', async ({ h }) => {
		await h.mount('TransferList', { label: true, searchable: true, value: [] }, { width: 320 });
		const [a, b] = await Promise.all([list(h, 'Available').boundingBox(), list(h, 'Selected').boundingBox()]);
		expect(b!.y).toBeGreaterThan(a!.y + a!.height - 1);
	});
});
