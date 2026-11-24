import { test, expect, type Harness } from './fixtures';

// #255: grouped options in FormDialog and Wizard select, combobox and multiselect fields.
const options = [
	{ value: 'none', label: 'No repository' },
	{ group: 'enzarb', options: [{ value: 'e/web', label: 'web' }, { value: 'e/api', label: 'api' }] },
	{ label: 'ruckc', options: [{ value: 'r/truss', label: 'truss' }, { value: 'r/site', label: 'site' }] }
];
const fields = [
	{ name: 'role', type: 'select', label: 'Place', options },
	{ name: 'repo', type: 'combobox', label: 'Repository', required: true, options },
	{ name: 'many', type: 'multiselect', label: 'Mirrors', options }
];
const BASE = { mode: 'declarative', theme: 'light', density: 'default', description: false, required: false, hint: false, withCustom: false, size: 'md' };
const mountForm = (h: Harness) => h.mount('FormDialog', BASE, { props: { fields } });
const dlg = (h: Harness) => h.stage.getByRole('dialog', { name: 'Create token' });
const closed = async (h: Harness) => { await expect.poll(async () => (await h.events('close')).length).toBe(1); return (await h.events('close')).map((e) => e.args[0]); };

test.describe('FormDialog grouped options', () => {
	test('combobox: headings render, the keyboard skips them, the value is the option value and required holds', async ({ h }) => {
		await mountForm(h);
		const d = dlg(h);
		await d.getByRole('button', { name: 'Save' }).click();
		await expect(d.locator('[data-field="repo"]')).toContainText('Repository is required');
		const box = d.getByRole('combobox', { name: /Repository/ });
		await box.click();
		const list = h.page.getByRole('listbox');
		await expect(list.getByRole('group')).toHaveCount(2);
		await expect(list.getByRole('group', { name: 'enzarb' }).getByRole('option')).toHaveCount(2);
		await expect(list.getByRole('option')).toHaveCount(5);
		const active = h.page.locator('[role="option"][data-active="true"]');
		await expect(active).toHaveText(/No repository/);
		await box.press('ArrowDown');
		await expect(active).toHaveText(/web/); // the "enzarb" heading is skipped
		await box.press('ArrowDown');
		await box.press('ArrowDown');
		await expect(active).toHaveText(/truss/); // and the "ruckc" one
		await box.press('ArrowUp');
		await expect(active).toHaveText(/api/);
		await box.press('Enter');
		await d.getByRole('button', { name: 'Save' }).click();
		expect((await closed(h))[0]).toMatchObject({ repo: 'e/api' });
	});
	test('select and multiselect take grouped options and submit values', async ({ h }) => {
		await mountForm(h);
		const d = dlg(h);
		await d.getByRole('combobox', { name: 'Place' }).click();
		await expect(h.page.getByRole('listbox').getByRole('group', { name: 'ruckc' })).toBeVisible();
		await h.page.getByRole('option', { name: 'truss' }).click();
		await d.getByLabel('Mirrors', { exact: true }).click();
		await expect(h.page.getByRole('listbox').getByRole('group')).toHaveCount(2);
		await h.page.getByRole('option', { name: 'web' }).click();
		await h.page.getByRole('option', { name: 'site' }).click();
		await d.getByRole('heading', { name: 'Create token' }).click();
		await d.getByRole('combobox', { name: /Repository/ }).fill('no');
		await h.page.getByRole('option', { name: 'No repository' }).click();
		await d.getByRole('button', { name: 'Save' }).click();
		expect((await closed(h))[0]).toMatchObject({ role: 'r/truss', repo: 'none', many: ['e/web', 'r/site'] });
	});
});

test.describe('Wizard grouped options', () => {
	test('a step with a grouped field submits the option value', async ({ h }) => {
		await h.mount('Wizard', { orientation: 'horizontal', cancel: false, initial: false }, {
			props: { fields: [{ name: 'repo', type: 'select', label: 'Repo', required: true, options }], steps: [{ title: 'Pick', fields: ['repo'] }] }
		});
		await h.stage.getByTestId('wizard-field-repo').click();
		await expect(h.page.getByRole('listbox').getByRole('group', { name: 'enzarb' })).toBeVisible();
		await h.page.getByRole('option', { name: 'truss', exact: true }).click();
		await h.stage.getByTestId('wizard-submit').click();
		expect((await h.events('submit')).map((e) => e.args[0])).toEqual([{ repo: 'r/truss' }]);
	});
});
