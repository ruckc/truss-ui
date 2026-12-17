import { test, expect } from './fixtures';

// MenuItem.tooltip (#171): shown on hover and focus, also for disabled items, and part of the item's accessible description.
const ITEMS = `(ev) => [
	{ label: 'Rename', tooltip: 'Give it a new name', onselect: () => ev('rename') },
	{ label: 'Delete', disabled: true, tooltip: 'You need write access', onselect: () => ev('delete') },
	{ label: 'Move', disabled: true, onselect: () => ev('move') },
	{ label: 'Share', description: 'With the team', meta: 'new', tooltip: 'Opens the dialog', onselect: () => ev('share') },
	{ label: 'More', disabled: true, tooltip: 'Not allowed', items: [{ label: 'Inner' }] },
	{ label: 'Archive', onselect: () => ev('archive') }
]`;

test.describe('MenuItem tooltip (#171)', () => {
	test('Menu: the tooltip shows on hover, also for a disabled item, and describes the item', async ({ h }) => {
		await h.mount('Menu', {}, { fns: { items: ITEMS } });
		const del = h.stage.getByRole('menuitem', { name: 'Delete' });
		await expect(del).toHaveAttribute('aria-disabled', 'true');
		await expect(del).not.toHaveAttribute('disabled');
		await expect(del).toHaveAccessibleDescription('You need write access');
		await del.hover();
		await expect(h.page.getByRole('tooltip', { name: 'You need write access' })).toBeVisible();
		await h.stage.getByRole('menuitem', { name: 'Rename' }).hover();
		await expect(h.page.getByRole('tooltip', { name: 'Give it a new name' })).toBeVisible();
	});

	test('Menu: a disabled item with a tooltip is reachable by keyboard, shows the tooltip on focus, and does nothing', async ({ h }) => {
		await h.mount('Menu', {}, { fns: { items: ITEMS } });
		const rename = h.stage.getByRole('menuitem', { name: 'Rename' });
		await rename.focus();
		await expect(h.page.getByRole('tooltip', { name: 'Give it a new name' })).toBeVisible();
		await h.page.keyboard.press('ArrowDown');
		const del = h.stage.getByRole('menuitem', { name: 'Delete' });
		await expect(del).toBeFocused();
		await expect(h.page.getByRole('tooltip', { name: 'You need write access' })).toBeVisible();
		await h.page.keyboard.press('Enter');
		await h.page.keyboard.press('Space');
		expect(await h.events('delete')).toHaveLength(0);
		await h.page.keyboard.press('ArrowDown'); // Move has no tooltip: it is a real disabled button and is skipped
		await expect(h.stage.getByRole('menuitem', { name: 'Share' })).toBeFocused();
		await expect(h.stage.getByRole('menuitem', { name: 'Move' })).toBeDisabled();
		await h.page.keyboard.press('Escape');
		await expect(h.page.getByRole('tooltip')).toHaveCount(0);
	});

	test('Menu: the name holds description and meta, the tooltip describes (#396), and an enabled item still selects', async ({ h }) => {
		await h.mount('Menu', {}, { fns: { items: ITEMS } });
		const share = h.stage.getByRole('menuitem', { name: 'Share' });
		await expect(share).toHaveAccessibleName('Share With the team new');
		await expect(share).toHaveAccessibleDescription('Opens the dialog');
		await share.click();
		expect(await h.events('share')).toHaveLength(1);
		await h.stage.getByRole('menuitem', { name: 'Delete' }).click({ force: true });
		expect(await h.events('delete')).toHaveLength(0);
	});

	test('Menu: a disabled item with a tooltip does not open its submenu', async ({ h }) => {
		await h.mount('Menu', {}, { fns: { items: ITEMS } });
		const more = h.stage.getByRole('menuitem', { name: 'More' });
		await more.hover();
		await expect(h.page.getByRole('tooltip', { name: 'Not allowed' })).toBeVisible();
		await more.focus();
		await h.page.keyboard.press('ArrowRight');
		await more.click({ force: true }); // Playwright treats aria-disabled as disabled
		await expect(h.stage.getByRole('menuitem', { name: 'Inner' })).toHaveCount(0);
	});

	test('MenuButton and ContextMenu render the tooltip', async ({ h }) => {
		await h.mount('MenuButton', {}, { fns: { items: ITEMS } });
		await h.page.getByTestId('mb').click();
		const del = h.page.getByRole('menuitem', { name: 'Delete' });
		await del.hover();
		await expect(h.page.getByRole('tooltip', { name: 'You need write access' })).toBeVisible();
		await h.page.keyboard.press('Escape');
		await h.page.keyboard.press('Escape');
		await h.mount('ContextMenu', {}, { fns: { items: ITEMS } });
		await h.page.getByTestId('ctx-target').click({ button: 'right' });
		await h.page.getByRole('menuitem', { name: 'Delete' }).focus();
		await expect(h.page.getByRole('tooltip', { name: 'You need write access' })).toBeVisible();
	});

	test('SplitButton: tooltip on a disabled item; keyboard reaches it; choosing it keeps the menu open', async ({ h }) => {
		await h.mount('SplitButton', { variant: 'filled', intent: 'primary', size: 'md' }, { fns: { items: ITEMS } });
		await h.page.getByRole('button', { name: 'More Run options' }).click();
		const del = h.page.getByRole('menuitem', { name: 'Delete' });
		await expect(del).toHaveAttribute('aria-disabled', 'true');
		await expect(del).toHaveAccessibleDescription('You need write access');
		await del.hover();
		await expect(h.page.getByRole('tooltip', { name: 'You need write access' })).toBeVisible();
		await del.click({ force: true });
		await expect(h.page.getByRole('menu')).toBeVisible();
		expect(await h.events('delete')).toHaveLength(0);
		await h.page.getByRole('menuitem', { name: 'Rename' }).click();
		expect(await h.events('rename')).toHaveLength(1);
		await expect(h.page.getByRole('menu')).toBeHidden();
	});
});

test.describe('Tooltip Escape during the open delay', () => {
	test('Escape pressed before the delay elapses cancels the pending tooltip', async ({ h }) => {
		await h.mount('Menu', {}, { fns: { items: ITEMS } });
		const share = h.stage.getByRole('menuitem', { name: 'Share' });
		await share.hover();
		await h.page.keyboard.press('Escape'); // within the 350 ms delay: nothing is open yet
		await h.page.waitForTimeout(600);
		await expect(h.page.getByRole('tooltip')).toHaveCount(0);
		await h.page.mouse.move(0, 0);
	});
});
