import { test, expect } from './fixtures';
import { wanted } from './helpers';

// #176: Select accepts the standard `aria-label`; an option's description is its accessible description, not part of its name.

if (wanted('Select'))
	test.describe('Select aria-label (#176)', () => {
		test('the standard aria-label names the trigger and the listbox', async ({ h }) => {
			await h.mount('Select', { label: false }, { props: { ariaLabel: null, 'aria-label': 'Standard name' } });
			const trigger = h.stage.getByRole('combobox', { name: 'Standard name' });
			await expect(trigger).toHaveCount(1);
			await expect(trigger).toHaveAttribute('aria-label', 'Standard name');
			await trigger.click();
			await expect(h.page.getByRole('listbox', { name: 'Standard name' })).toBeVisible();
		});

		test('ariaLabel wins when both are set', async ({ h }) => {
			await h.mount('Select', { label: false }, { props: { ariaLabel: 'Camel name', 'aria-label': 'Standard name' } });
			await expect(h.stage.getByRole('combobox', { name: 'Camel name' })).toHaveCount(1);
			await expect(h.stage.getByRole('combobox', { name: 'Standard name' })).toHaveCount(0);
		});

		test('aria-label wins over the visible label for the name, which stays as text', async ({ h }) => {
			await h.mount('Select', { label: true }, { props: { 'aria-label': 'Standard name' } });
			const trigger = h.stage.getByRole('combobox');
			await expect(trigger).toHaveAccessibleName('Standard name');
			await expect(trigger).not.toHaveAttribute('aria-labelledby', /.+/);
			await expect(h.stage.getByText('Pick', { exact: true })).toBeVisible();
		});

		test('the visible label still names the control when neither is set', async ({ h }) => {
			await h.mount('Select', { label: true });
			await expect(h.stage.getByRole('combobox')).toHaveAccessibleName('Pick');
		});
	});

if (wanted('Select'))
	test('Select: an option\'s description is its accessible description, not part of its name', async ({ h }) => {
		await h.mount('Select', { label: true });
		await h.stage.getByRole('combobox').click();
		const alpha = h.page.getByRole('option', { name: 'Alpha', exact: true });
		await expect(alpha).toHaveAccessibleName('Alpha');
		await expect(alpha).toHaveAccessibleDescription('First');
		await expect(h.page.getByRole('option', { name: 'Bravo' })).toHaveAccessibleDescription('');
	});

if (wanted('MultiSelect'))
	test('MultiSelect: an option\'s description is its accessible description, not part of its name', async ({ h }) => {
		await h.mount('MultiSelect', { label: true, value: [] });
		await h.stage.getByRole('combobox').focus();
		const alpha = h.page.getByRole('option', { name: 'Alpha', exact: true });
		await expect(alpha).toHaveAccessibleName('Alpha');
		await expect(alpha).toHaveAccessibleDescription('First');
		await expect(h.page.getByRole('option', { name: 'Bravo' })).toHaveAccessibleName('Bravo');
	});

if (wanted('Combobox'))
	test('Combobox: an option\'s description is its accessible description, and a highlighted match stays in the name', async ({ h }) => {
		await h.mount('Combobox', { label: true });
		const input = h.stage.getByRole('combobox');
		await input.click();
		const alpha = h.page.getByRole('option', { name: 'Alpha', exact: true });
		await expect(alpha).toHaveAccessibleName('Alpha');
		await expect(alpha).toHaveAccessibleDescription('First');
		await input.fill('alp');
		await expect(h.page.getByRole('option', { name: 'Alpha', exact: true })).toHaveAccessibleName('Alpha');
		await expect(h.page.getByRole('option', { name: 'Alpha', exact: true })).toHaveAccessibleDescription('First');
	});
