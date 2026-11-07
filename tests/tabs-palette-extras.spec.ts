import { test, expect } from './fixtures';

const doc = { variant: 'document', count: 4, closable: true, dirty: false, disabledTab: false, icons: false, value: 'none', extra: true, extraLabel: true };
const order = (h: any) => h.stage.locator('[role="tab"]').evaluateAll((els: HTMLElement[]) => els.map((e) => e.dataset.id));

test.describe('Tabs: tabExtra', () => {
	test('renders between label and close, inert and hidden from the name unless tabExtraLabel opts in', async ({ h }) => {
		await h.mount('Tabs', doc);
		await expect(h.stage.getByTestId('extra-a')).toBeVisible();
		await expect(h.stage.getByRole('tab', { name: /^Tab A\s*,? 3 collaborators$/ })).toHaveCount(1);
		await expect(h.stage.getByRole('tab', { name: 'Tab B', exact: true })).toHaveCount(1); // empty label adds nothing, snippet text is hidden
		await h.stage.getByRole('tab', { name: /Tab A/ }).focus();
		await h.page.keyboard.press('Tab');
		await expect(h.stage.getByTestId('extra-btn-a')).not.toBeFocused();
	});

	test('without tabExtraLabel the name is just the label; reorder, close and select still work', async ({ h }) => {
		await h.mount('Tabs', { ...doc, extraLabel: false });
		await expect(h.stage.getByRole('tab', { name: 'Tab A', exact: true })).toHaveCount(1);
		await h.stage.getByTestId('extra-b').click({ force: true });
		await expect(h.stage.getByRole('tab', { selected: true })).toHaveAttribute('data-id', 'b');
		await h.stage.getByRole('tab', { name: 'Tab B' }).focus();
		await h.page.keyboard.press('Control+Shift+ArrowRight');
		expect(await order(h)).toEqual(['a', 'c', 'b', 'd']);
		await h.page.keyboard.press('Delete');
		expect((await h.events('close')).map((e: any) => e.args[0])).toEqual(['b']);
	});

	test('line and pill variants ignore tabExtra', async ({ h }) => {
		await h.mount('Tabs', { ...doc, variant: 'pill' });
		await expect(h.stage.getByTestId('extra-a')).toHaveCount(0);
	});
});

test.describe('CommandPalette: shortcuts and command mode', () => {
	const box = (h: any) => h.page.getByRole('combobox', { name: 'Command palette' });
	const open = async (h: any, c: Record<string, unknown> = {}) => {
		await h.page.evaluate(() => localStorage.removeItem('truss-lab-recents'));
		await h.mount('PaletteLab', c);
		await h.stage.getByTestId('open-palette').click();
		await expect(box(h)).toBeFocused();
	};

	test('showShortcuts=false hides the Kbd but keeps the shortcut announced', async ({ h }) => {
		await open(h, { showShortcuts: false });
		await expect(h.page.locator('dialog[open] kbd')).toHaveCount(0);
		await expect(h.page.getByRole('option', { name: /Another/ })).toContainText('shortcut G then K');
	});

	test('showShortcuts=false sets aria-keyshortcuts for single combos', async ({ h }) => {
		await open(h, { showShortcuts: false, providers: 'min0' });
		await expect(h.page.getByRole('option', { name: /Entry/ })).toHaveAttribute('aria-keyshortcuts', /E$/);
	});

	test('shortcuts are visible by default', async ({ h }) => {
		await open(h, {});
		await expect(h.page.locator('dialog[open] kbd').first()).toBeVisible();
	});

	test('> enters command mode: commands only, announced, placeholder; Backspace leaves', async ({ h }) => {
		await open(h, { providers: 'min0' });
		await expect(h.page.getByRole('option', { name: /Entry/ })).toHaveCount(1);
		await h.page.keyboard.type('>');
		await expect(box(h)).toHaveValue('');
		await expect(box(h)).toHaveAttribute('placeholder', 'Type a command…');
		await expect(h.page.getByRole('status').filter({ hasText: 'Command mode' })).toBeVisible();
		await expect(h.page.getByRole('option', { name: /Entry/ })).toHaveCount(0);
		await h.page.keyboard.type('async');
		await expect(h.page.getByRole('option')).toHaveCount(1);
		for (let i = 0; i < 5; i++) await h.page.keyboard.press('Backspace');
		await expect(box(h)).toHaveValue('');
		await expect(h.page.getByRole('status').filter({ hasText: 'Command mode' })).toBeVisible();
		await h.page.keyboard.press('Backspace'); // leaves command mode
		await expect(h.page.getByRole('status').filter({ hasText: 'Command mode' })).toHaveCount(0);
		await expect(h.page.getByRole('option', { name: /Entry/ })).toHaveCount(1);
	});

	test('a prefix mid-text is ordinary; custom placeholder and Enter run the command', async ({ h }) => {
		await open(h, { commandPlaceholder: 'Run…' });
		await h.page.keyboard.type('a>');
		await expect(box(h)).toHaveValue('a>');
		await h.page.keyboard.press('Control+A');
		await h.page.keyboard.type('>pl');
		await expect(box(h)).toHaveValue('pl');
		await h.page.keyboard.press('Enter');
		expect((await h.events('ran')).map((e: any) => e.args[0])).toEqual(['plain']);
	});

	test('commandPrefix=false disables the mode; a custom prefix is honoured', async ({ h }) => {
		await open(h, { commandPrefix: false });
		await h.page.keyboard.type('>');
		await expect(box(h)).toHaveValue('>');
		await h.page.keyboard.press('Escape');
		await open(h, { commandPrefix: '/' });
		await h.page.keyboard.type('/');
		await expect(box(h)).toHaveValue('');
		await expect(h.page.locator('dialog[open] .mode')).toHaveText('/');
	});
});
