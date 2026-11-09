import { test, expect } from './fixtures';

// ───────────────────────────── #143 TagInput suggestions, notes and warnings
test.describe('TagInput suggestions / notes / warnings', () => {
	test('suggestion chips add a tag, hide once added and filter by the draft', async ({ h }) => {
		await h.mount('TagInput', { suggestions: true, value: [] });
		const group = h.stage.getByRole('group', { name: 'Suggestions' });
		await expect(group.getByRole('button')).toHaveCount(3);
		await h.stage.locator('input').fill('re');
		await expect(group.getByRole('button')).toHaveCount(1);
		await group.getByRole('button', { name: '+ read' }).click();
		expect(await h.val('value')).toEqual(['read']);
		await expect(h.stage.locator('input')).toHaveValue('');
		await expect(group.getByRole('button', { name: '+ read' })).toHaveCount(0);
		await expect(group.getByRole('button')).toHaveCount(2);
		await group.getByRole('button', { name: '+ write' }).focus();
		await h.page.keyboard.press('Enter');
		expect(await h.val('value')).toEqual(['read', 'write']);
	});

	test('suggestions that are all used, or a disabled field, show no group; allowDuplicates keeps them', async ({ h }) => {
		await h.mount('TagInput', { suggestions: true }, { props: { value: ['read', 'write', 'exec'] } });
		await expect(h.stage.getByRole('group', { name: 'Suggestions' })).toHaveCount(0);
		await h.mount('TagInput', { suggestions: true, disabled: true, value: [] });
		await expect(h.stage.getByRole('group', { name: 'Suggestions' })).toHaveCount(0);
		await h.mount('TagInput', { suggestions: true, allowDuplicates: true }, { props: { value: ['read', 'write', 'exec'] } });
		await expect(h.stage.getByRole('group', { name: 'Suggestions' }).getByRole('button')).toHaveCount(3);
	});

	test('a note is the tag tooltip and its description; a warning recolours it without blocking', async ({ h }) => {
		await h.mount('TagInput', { notes: true, warns: true, value: ['ls', 'rm*'] });
		const ls = h.stage.locator('.tag', { hasText: 'ls' });
		const rm = h.stage.locator('.tag', { hasText: 'rm*' });
		await expect(ls).toHaveAttribute('title', 'Note for ls');
		await expect(ls).toHaveAttribute('data-intent', 'primary');
		await expect(rm).toHaveAttribute('title', 'rm* is broad · Note for rm*');
		await expect(rm).toHaveAttribute('data-intent', 'warning');
		const id = await rm.getAttribute('aria-describedby');
		await expect(h.stage.locator(`[id="${id}"]`)).toHaveText('rm* is broad · Note for rm*');
		// the warned tag was added (non-blocking)
		await h.stage.locator('input').fill('cat*,');
		expect(await h.val('value')).toEqual(['ls', 'rm*', 'cat*']);
	});

	test('a tag without a note or warning has no description', async ({ h }) => {
		await h.mount('TagInput', { value: ['x'] });
		await expect(h.stage.locator('.tag')).not.toHaveAttribute('aria-describedby', /.+/);
	});
});

// ───────────────────────────── #144 Combobox typed text
test.describe('Combobox text / oninput / onkeydown', () => {
	test('bind:text mirrors the typed text and the selected label', async ({ h }) => {
		await h.mount('Combobox', { allowCustom: true });
		const input = h.stage.getByRole('combobox', { name: 'Person' });
		await input.fill('zed');
		expect(await h.val('text')).toBe('zed');
		await input.press('Enter');
		expect(await h.val('value')).toBe('zed');
	});

	test('oninput receives every keystroke', async ({ h }) => {
		await h.mount('Combobox', { oninput: true });
		const input = h.stage.getByRole('combobox', { name: 'Person' });
		await input.pressSequentially('ab');
		expect((await h.events('input')).map((e) => e.args[0])).toEqual(['a', 'ab']);
	});

	test('onkeydown runs first and preventDefault skips the built-in handling', async ({ h }) => {
		await h.mount('Combobox', { onkeydown: true, allowCustom: true });
		const input = h.stage.getByRole('combobox', { name: 'Person' });
		await input.fill('custom');
		await input.press('Enter');
		expect((await h.events('keydown')).map((e) => e.args[0])).toContain('Enter');
		// Enter was handled by the app, so the text was not committed as the value
		expect(await h.val('value')).toBeUndefined();
		await input.press('ArrowDown');
		await expect(input).toHaveAttribute('aria-expanded', 'true');
	});
});

// ───────────────────────────── #149 CheckboxGroup
test.describe('CheckboxGroup', () => {
	test('is a fieldset named by its legend, with description and error linked', async ({ h }) => {
		await h.mount('CheckboxGroup', { label: true, description: true, error: true, optionDescriptions: true, value: [] });
		const group = h.stage.getByRole('group', { name: 'Modes' });
		await expect(group).toHaveCount(1);
		await expect(h.stage.locator('fieldset > legend')).toHaveText('Modes');
		await expect(group).toHaveAccessibleDescription('Pick any Pick at least one');
		await expect(group).toHaveAttribute('data-invalid', 'true');
		await expect(h.stage.getByRole('checkbox', { name: /Alpha/ })).toHaveAccessibleDescription('First mode');
	});

	test('binds an array in the order checked, and unchecking removes', async ({ h }) => {
		await h.mount('CheckboxGroup', { label: true, value: ['b'] });
		await expect(h.stage.getByTestId('cg-a')).not.toBeChecked();
		await expect(h.stage.getByRole('checkbox', { name: 'Beta' })).toBeChecked();
		await h.stage.getByTestId('cg-a').check();
		expect(await h.val('value')).toEqual(['b', 'a']);
		await h.stage.getByRole('checkbox', { name: 'Beta' }).uncheck();
		expect(await h.val('value')).toEqual(['a']);
		await h.stage.getByRole('checkbox', { name: 'Gamma' }).focus();
		await h.page.keyboard.press('Space');
		expect(await h.val('value')).toEqual(['a', 'c']);
	});

	test('orientation, disabled group and disabled option', async ({ h }) => {
		await h.mount('CheckboxGroup', { orientation: 'horizontal', optionDisabled: true, value: [] });
		await expect(h.stage.getByTestId('cg')).toHaveAttribute('data-orientation', 'horizontal');
		await expect(h.stage.getByRole('checkbox', { name: 'Gamma' })).toBeDisabled();
		await expect(h.stage.getByRole('checkbox', { name: 'Alpha' })).toBeEnabled();
		await h.mount('CheckboxGroup', { disabled: true, value: [] });
		await expect(h.stage.getByRole('checkbox', { name: 'Alpha' })).toBeDisabled();
	});

	test('value defaults to an empty list and a caller aria-describedby is kept', async ({ h }) => {
		await h.mount('CheckboxGroup', { description: true }, { props: { value: undefined, 'aria-describedby': 'ext' } });
		await h.stage.getByTestId('cg-a').check();
		await expect(h.stage.getByTestId('cg-a')).toBeChecked();
		expect(await h.stage.getByTestId('cg').getAttribute('aria-describedby')).toMatch(/^ext /);
	});
});
