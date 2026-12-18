import { test, expect, type Harness } from './fixtures';

// An optional select that holds a value offers "None", which empties it; a required one, or one with nothing chosen, does not.

const SCHEMA = { type: 'object', required: ['must'], properties: { kind: { enum: ['a', 'b'], title: 'Kind' }, must: { enum: ['a', 'b'], title: 'Must' } } };
const openForm = async (h: Harness, value: unknown) => {
	await h.mount('SchemaForm', {}, { props: { schema: SCHEMA, value }, fns: { onsubmit: `(ev) => (v) => ev('submit', v)` } });
	return h.stage.getByRole('dialog');
};
const submitted = async (h: Harness) => (await h.events('submit')).map((e) => e.args[0]);
const choices = async (h: Harness) => (await h.page.getByRole('listbox').getByRole('option').allTextContents()).map((t) => t.trim());

test.describe('optional select: None', () => {
	test('SchemaForm: a value that is not among the options can be cleared, and the field is left out', async ({ h }) => {
		const d = await openForm(h, { kind: 'gone', must: 'a' });
		await d.getByTestId('sf-field-kind').click();
		expect(await choices(h)).toEqual(['None', 'a', 'b']);
		await h.page.getByRole('option', { name: 'None' }).click();
		await expect(d.getByTestId('sf-field-kind')).toHaveText(/Select…/);
		await d.getByTestId('sf-submit').click();
		await expect.poll(() => submitted(h)).toEqual([{ must: 'a' }]);
	});

	test('SchemaForm: a listed value can be cleared too; a required select and an empty one offer no None', async ({ h }) => {
		const d = await openForm(h, { kind: 'b', must: 'a' });
		await d.getByTestId('sf-field-must').click();
		expect(await choices(h)).toEqual(['a', 'b']);
		await h.page.keyboard.press('Escape');
		await d.getByTestId('sf-field-kind').click();
		await h.page.getByRole('option', { name: 'None' }).click();
		await d.getByTestId('sf-field-kind').click();
		expect(await choices(h)).toEqual(['a', 'b']);
		await h.page.getByRole('option', { name: 'a', exact: true }).click();
		await d.getByTestId('sf-submit').click();
		await expect.poll(() => submitted(h)).toEqual([{ kind: 'a', must: 'a' }]);
	});

	test('Wizard: an optional select can be emptied, a required one cannot', async ({ h }) => {
		const opts = [{ value: 'x', label: 'X' }, { value: 'y', label: 'Y' }];
		await h.mount('Wizard', { orientation: 'horizontal', cancel: false, initial: false }, {
			props: {
				fields: [{ name: 'pick', type: 'select', label: 'Pick', default: 'x', options: opts }, { name: 'need', type: 'select', label: 'Need', required: true, default: 'y', options: opts }],
				steps: [{ title: 'One', fields: ['pick', 'need'] }]
			}
		});
		await h.stage.getByTestId('wizard-field-need').click();
		expect(await choices(h)).toEqual(['X', 'Y']);
		await h.page.keyboard.press('Escape');
		await h.stage.getByTestId('wizard-field-pick').click();
		expect(await choices(h)).toEqual(['None', 'X', 'Y']);
		await h.page.getByRole('option', { name: 'None' }).click();
		await h.stage.getByTestId('wizard-submit').click();
		await expect.poll(async () => (await h.events('submit')).map((e) => e.args[0])).toEqual([{ pick: undefined, need: 'y' }]);
	});

	test('SchemaFieldset: the None label is translatable', async ({ h }) => {
		await h.mount('SchemaFieldset', {}, { props: { schema: SCHEMA, value: { kind: 'a', must: 'a' }, labels: { none: 'Aucun' } } });
		await h.stage.getByTestId('schema-field-kind').click();
		expect(await choices(h)).toEqual(['Aucun', 'a', 'b']);
		await h.page.getByRole('option', { name: 'Aucun' }).click();
		await expect.poll(() => h.val('value')).toEqual({ must: 'a' });
	});
});
