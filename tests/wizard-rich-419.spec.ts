import { test, expect } from './fixtures';
import type { Harness } from './fixtures';

// #419 in the Wizard: function labels and placeholders follow the values, a combobox passes loadOptions / resolveLabels / showDetail, a select
// takes searchable, and a custom field may leave out the label, with its hint and error still linked through attrs (review of #419).

const WB = { orientation: 'horizontal', cancel: false, initial: false };
const field = (h: Harness, name: string) => h.stage.getByTestId(`wizard-field-${name}`);
const described = (h: Harness, name: string) =>
	field(h, name).evaluate((el) => (el.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean).map((id) => document.getElementById(id)?.textContent?.trim()));

const fields = `() => [
	{ name: 'kind', type: 'select', label: 'Kind', searchable: false, options: [{ value: 'owns', label: 'Owns' }, { value: 'employs', label: 'Employs' }] },
	{ name: 'who', type: 'text', label: (all) => (all.kind === 'owns' ? 'Owner' : 'Person'), placeholder: (all) => (all.kind ? 'Name of the ' + all.kind : 'Name') },
	{ name: 'note', type: 'textarea', label: 'Note', placeholder: (all) => 'About ' + (all.who || 'them') },
	{ name: 'asset', type: 'combobox', label: 'Asset', options: [], showDetail: true,
		loadOptions: async (q, signal, page, all) => [{ value: 'a1', label: 'Truck 7 for ' + (all.kind ?? '-'), description: 'An asset' }, { value: 'a2', label: 'Van 2' }],
		resolveLabels: async (vals, all) => vals.map((v) => ({ value: v, label: v === 'a1' ? 'Truck 7' : v, description: 'Saved for ' + all.kind })) },
	{ name: 'color', type: 'custom', label: (all) => 'Colour of ' + (all.who || 'it'), hideLabel: true, hint: 'Pick one', required: true, default: '' },
	{ name: 'shade', type: 'custom', label: 'Shade', default: '' }
]`;

test.describe('Wizard: the #419 fields', () => {
	test('a label and placeholders follow the values; a select takes searchable', async ({ h }) => {
		await h.mount('Wizard', { ...WB }, { fns: { fields }, props: { steps: [{ title: 'Only', fields: ['kind', 'who', 'note', 'asset', 'color', 'shade'] }] } });
		await expect(field(h, 'who')).toHaveAccessibleName('Person');
		await expect(field(h, 'who')).toHaveAttribute('placeholder', 'Name');
		await expect(field(h, 'note')).toHaveAttribute('placeholder', 'About them');
		await field(h, 'kind').click();
		await expect(h.page.getByRole('searchbox')).toHaveCount(0); // searchable: false
		await h.page.getByRole('option', { name: 'Owns', exact: true }).click();
		await expect(field(h, 'who')).toHaveAccessibleName('Owner');
		await expect(field(h, 'who')).toHaveAttribute('placeholder', 'Name of the owns');
		await field(h, 'who').fill('Ada');
		await expect(field(h, 'note')).toHaveAttribute('placeholder', 'About Ada');
		// the custom control is named by the context's label, which follows the values too
		await expect(field(h, 'color')).toHaveAccessibleName('Colour of Ada *');
		expect(await h.audit()).toEqual([]);
	});

	test('a combobox loads with the form values and shows the label resolveLabels gives a saved value', async ({ h }) => {
		await h.mount('Wizard', { ...WB }, { fns: { fields }, props: { initial: { kind: 'owns', asset: 'a1' }, steps: [{ title: 'Only', fields: ['kind', 'who', 'note', 'asset', 'color', 'shade'] }] } });
		await expect(field(h, 'asset')).toHaveValue('Truck 7');
		await field(h, 'asset').click();
		await expect(h.page.getByRole('option', { name: 'Truck 7 for owns' })).toBeVisible();
		await h.page.getByRole('option', { name: 'Van 2' }).click();
		await expect(field(h, 'asset')).toHaveValue('Van 2');
	});

	test('a custom field with hideLabel: one label, the hint and the error linked through attrs', async ({ h }) => {
		await h.mount('Wizard', { ...WB }, { fns: { fields }, props: { steps: [{ title: 'Only', fields: ['kind', 'who', 'note', 'asset', 'color', 'shade'] }] } });
		const wrap = h.stage.locator('[data-field="color"]');
		await expect(wrap.locator('label')).toHaveCount(0);
		// a custom field with its own label, no hint and no error describes nothing, and is not required
		await expect(field(h, 'shade')).toHaveAccessibleName('Shade');
		await expect(field(h, 'shade')).not.toHaveAttribute('aria-describedby');
		await expect(field(h, 'shade')).not.toHaveAttribute('aria-required');
		await expect.poll(() => described(h, 'color')).toEqual(['Pick one']);
		await h.stage.getByTestId('wizard-submit').click();
		await expect(field(h, 'color')).toHaveAttribute('aria-invalid', 'true');
		await expect.poll(() => described(h, 'color')).toEqual(['Pick one', 'Colour of it is required']);
		await field(h, 'color').selectOption('red');
		await expect.poll(() => described(h, 'color')).toEqual(['Pick one']);
		await h.stage.getByTestId('wizard-submit').click();
		const [r] = (await h.events('submit')).map((e) => e.args[0]);
		expect(r).toMatchObject({ color: 'red' });
		expect(await h.audit()).toEqual([]);
	});
});
