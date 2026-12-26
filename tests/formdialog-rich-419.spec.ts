import { test, expect } from './fixtures';
import type { Harness } from './fixtures';
import { wanted } from './helpers';

// #419: richer FormDialog fields. (a) a combobox passes `resolveLabels` / `showDetail` to Combobox, (b) a label or placeholder may be a function
// of the values, (c) a select takes `searchable`, (d) free `content` and `columns` (side by side, one column when narrow), (e) a custom field
// can leave out the dialog's label, (f) `when(values)` takes a field out of the form: not rendered, validated or submitted.

const dlg = (h: Harness) => h.stage.getByRole('dialog', { name: 'Relationship' });
const pick = async (h: Harness, field: string, option: string) => {
	await dlg(h).getByRole('combobox', { name: field }).click();
	await h.page.getByRole('option', { name: option, exact: true }).click();
};
const save = (h: Harness) => dlg(h).getByRole('button', { name: 'Save' }).click();
const box = async (h: Harness, sel: string) => (await dlg(h).locator(sel).boundingBox())!;
/** Whether "Until" sits beside "Since" (same line, equal widths) or under it (same left edge), once the dialog has finished opening. */
const layout = async (h: Harness) => {
	const since = await box(h, '[data-field="since"]');
	const until = await box(h, '[data-field="until"]');
	if (Math.abs(since.y - until.y) < 2 && until.x > since.x + since.width && Math.abs(since.width - until.width) < 2) return 'beside';
	if (until.y >= since.y + since.height - 1 && Math.abs(since.x - until.x) < 2) return 'under';
	return 'other';
};
/** The ids an element's aria-describedby lists, read as the texts they point at. */
const described = (h: Harness, testid: string) =>
	dlg(h).getByTestId(testid).evaluate((el) => (el.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean).map((id) => document.getElementById(id)?.textContent?.trim()));

if (wanted('FormDialogRich')) {
	test('a combobox shows the label resolveLabels gives a saved value, and the choice description (#419 a)', async ({ h }) => {
		await h.mount('FormDialogRich', { mode: 'load' });
		const other = dlg(h).getByRole('combobox', { name: 'Owned' });
		await expect(other).toHaveValue('Truck 7');
		const [call] = await h.events('resolveLabels');
		expect(call.args[0]).toEqual({ vals: ['a1'], relType: 'owns' });
		// showDetail: the chosen option's description under the field, linked with the hint
		const wrap = dlg(h).locator('[data-field="other"]');
		await expect(wrap).toContainText('An asset');
		await expect.poll(() => described(h, 'rel-field-other')).toEqual(['Type to search', 'An asset']);
		await other.click();
		await h.page.getByRole('option', { name: 'Ada' }).click();
		await expect(other).toHaveValue('Ada');
		await expect(wrap).toContainText('A person');
		expect(h.errors).toEqual([]);
	});

	test('a label and a placeholder follow the values (#419 b)', async ({ h }) => {
		await h.mount('FormDialogRich', {});
		const other = dlg(h).getByTestId('rel-field-other');
		await expect(other).toHaveAccessibleName('Other entity');
		await expect(other).toHaveAttribute('placeholder', 'Search');
		await pick(h, 'Relationship type *', 'Employs');
		await expect(other).toHaveAccessibleName('Employee');
		await expect(other).toHaveAttribute('placeholder', 'Search people');
		await expect(dlg(h).getByText('This records who employs whom.')).toBeVisible();
		await pick(h, 'Relationship type *', 'Owns');
		await expect(dlg(h).getByRole('combobox', { name: 'Owned' })).toHaveAttribute('placeholder', 'Search assets');
		await expect(dlg(h).getByText('This records who owns what.')).toBeVisible();
	});

	test('searchable: false leaves the filter out of a select; the default keeps it (#419 c)', async ({ h }) => {
		await h.mount('FormDialogRich', {});
		await dlg(h).getByRole('combobox', { name: 'Direction' }).click();
		await expect(h.page.getByRole('option', { name: 'Incoming' })).toBeVisible();
		await expect(h.page.getByRole('textbox', { name: 'Filter options' })).toHaveCount(0);
		await h.page.keyboard.press('Escape');
		await dlg(h).getByRole('combobox', { name: 'Relationship type *' }).click();
		await expect(h.page.getByRole('textbox', { name: 'Filter options' })).toBeVisible();
		await h.page.keyboard.press('Escape');
	});

	test('content sits between the fields, and columns put fields side by side (#419 d)', async ({ h }) => {
		await h.mount('FormDialogRich', {});
		// text content follows the values; snippet content (a Callout) comes and goes with its `when`
		await expect(dlg(h).locator('[data-content="intro"]')).toHaveText('Pick a relationship type first.');
		await expect(dlg(h).locator('[data-content="tip"]')).toHaveCount(0);
		await pick(h, 'Relationship type *', 'Owns');
		await expect(dlg(h).locator('[data-content="tip"]')).toContainText('The share is the owner');
		// a labelled group: the two dates on one line, equal widths
		const group = dlg(h).getByRole('group', { name: 'Period' });
		await expect(group.getByLabel('Since')).toBeVisible();
		await expect.poll(() => layout(h)).toBe('beside');
		// the document order (reading and Tab order) is the order of `fields`
		const order = await dlg(h).locator('[data-field], [data-content]').evaluateAll((els) => els.map((el) => el.getAttribute('data-field') ?? el.getAttribute('data-content')));
		expect(order).toEqual(['relType', 'direction', 'intro', 'tip', 'other', 'since', 'until', 'owner', 'mood', 'share', 'licence', 'attrs', 'attrs.0.key']);
		expect(await h.axe()).toEqual([]);
	});

	test('columns stack in one column on a narrow dialog (#419 d)', async ({ h }) => {
		await h.mount('FormDialogRich', { size: 'sm' });
		await expect.poll(() => layout(h)).toBe('under');
		expect(await h.axe()).toEqual([]);
	});

	test('columns stack on a phone too (#419 d)', async ({ h }) => {
		await h.page.setViewportSize({ width: 380, height: 800 });
		await h.mount('FormDialogRich', {});
		await expect.poll(() => layout(h)).toBe('under');
	});

	test('a custom field with hideLabel shows one label, and keeps its name, hint and error (#419 e)', async ({ h }) => {
		await h.mount('FormDialogRich', {});
		const wrap = dlg(h).locator('[data-field="owner"]');
		// one visible "Owner *" label, the control's own
		await expect(wrap.getByText('Owner *', { exact: true })).toHaveCount(1);
		const owner = dlg(h).getByTestId('rel-field-owner');
		await expect(owner).toHaveAccessibleName('Owner *');
		await expect(owner).toHaveAttribute('aria-required', 'true');
		await pick(h, 'Relationship type *', 'Employs');
		await save(h);
		await expect(owner).toHaveAttribute('aria-invalid', 'true');
		await expect.poll(() => described(h, 'rel-field-owner')).toEqual(['Who answers for it', 'Owner is required']);
		expect(await h.axe()).toEqual([]);
	});

	test('a custom control the dialog cannot find gets its hint and error ids through attrs (#419 e, review)', async ({ h }) => {
		await h.mount('FormDialogRich', {});
		const mood = dlg(h).getByTestId('rel-field-mood');
		await expect(mood).toHaveAccessibleName('Mood');
		// the hint alone while there is no error
		await expect.poll(() => described(h, 'rel-field-mood')).toEqual(['One word']);
		await mood.fill('bad');
		await pick(h, 'Relationship type *', 'Employs');
		await dlg(h).getByTestId('rel-field-owner').fill('Ada');
		await dlg(h).getByLabel('Job title *').fill('Chef');
		await save(h);
		await expect(mood).toHaveAttribute('aria-invalid', 'true');
		const err = dlg(h).locator('[data-field="mood"] [data-error="true"]');
		await expect(err).toHaveText('Keep it civil');
		await expect(err).toHaveAttribute('id', /-mood-err$/);
		await expect.poll(() => described(h, 'rel-field-mood')).toEqual(['One word', 'Keep it civil']);
		expect(await h.axe()).toEqual([]);
	});

	test('a field out of the form by `when` is not shown, checked or submitted (#419 f)', async ({ h }) => {
		await h.mount('FormDialogRich', {});
		await expect(dlg(h).getByLabel('Job title *')).toHaveCount(0);
		await expect(dlg(h).locator('[data-columns="asset"]')).toHaveCount(0);
		await pick(h, 'Relationship type *', 'Employs');
		await expect(dlg(h).getByLabel('Job title *')).toBeVisible();
		await dlg(h).getByTestId('rel-field-owner').fill('Grace');
		// an empty attribute key: its value field is out of the row, so not required
		await expect(dlg(h).getByTestId('rel-field-attrs-0-value')).toHaveCount(0);
		await save(h);
		// the job title is required while employs is chosen
		await expect(dlg(h).getByLabel('Job title *')).toHaveAttribute('aria-invalid', 'true');
		await expect(dlg(h)).toContainText('Job title is required');
		// switching to owns takes the job title out (its error with it) and brings the asset fields in
		await pick(h, 'Relationship type *', 'Owns');
		await expect(dlg(h).getByLabel('Job title *')).toHaveCount(0);
		await expect(dlg(h)).not.toContainText('Job title is required');
		await dlg(h).getByLabel('Share (%) *').fill('40');
		await dlg(h).getByTestId('rel-field-attrs-0-key').fill('colour');
		await dlg(h).getByTestId('rel-field-attrs-0-value').fill('red');
		await save(h);
		await expect(dlg(h)).toBeHidden();
		const [r] = await h.events('result');
		const v = r.args[0] as Record<string, unknown>;
		expect(v).toMatchObject({ relType: 'owns', direction: 'out', owner: 'Grace', share: 40, licence: '', since: '', until: '', attrs: [{ key: 'colour', value: 'red' }] });
		expect(v).not.toHaveProperty('role');
		expect(v).not.toHaveProperty('intro');
		expect(v).not.toHaveProperty('period');
		expect(v).not.toHaveProperty('asset');
	});

	test('a field taken out keeps its value for when it comes back, but is not submitted meanwhile (#419 f)', async ({ h }) => {
		await h.mount('FormDialogRich', {});
		await pick(h, 'Relationship type *', 'Employs');
		await dlg(h).getByLabel('Job title *').fill('Driver');
		await dlg(h).getByTestId('rel-field-attrs-0-key').fill('k');
		await dlg(h).getByTestId('rel-field-attrs-0-value').fill('v');
		await dlg(h).getByTestId('rel-field-attrs-0-key').fill('');
		await pick(h, 'Relationship type *', 'Owns');
		await pick(h, 'Relationship type *', 'Employs');
		await expect(dlg(h).getByLabel('Job title *')).toHaveValue('Driver');
		await dlg(h).getByTestId('rel-field-owner').fill('Grace');
		await save(h);
		await expect(dlg(h)).toBeHidden();
		const [r] = await h.events('result');
		const v = r.args[0] as Record<string, any>;
		expect(v.role).toBe('Driver');
		expect(v).not.toHaveProperty('share');
		expect(v).not.toHaveProperty('licence');
		expect(v.attrs).toEqual([{ key: '' }]);
	});

	test('a slow validation of a field taken out is dropped (#419 f)', async ({ h }) => {
		await h.mount('FormDialogRich', { slow: 1500 });
		await pick(h, 'Relationship type *', 'Owns');
		const licence = dlg(h).getByLabel('Licence');
		await dlg(h).getByLabel('Share (%) *').fill('10');
		await licence.fill('bad');
		// a new share checks the licence again: the answer, "Use L-<number>", comes 1.5 s later
		await dlg(h).getByLabel('Share (%) *').fill('20');
		await dlg(h).getByLabel('Share (%) *').press('Tab');
		await expect.poll(async () => (await h.events('validate')).length).toBe(1);
		// before it answers the field leaves the form and comes back: the answer about the old state must not land
		await pick(h, 'Relationship type *', 'Employs');
		await expect(licence).toHaveCount(0);
		await pick(h, 'Relationship type *', 'Owns');
		await expect(licence).toHaveValue('bad');
		await h.page.waitForTimeout(1800);
		await expect(dlg(h)).not.toContainText('Use L-<number>');
		await expect(licence).not.toHaveAttribute('aria-invalid');
		expect(h.errors).toEqual([]);
	});

	test('the same revalidation lands when the field stays (#419 f)', async ({ h }) => {
		await h.mount('FormDialogRich', { slow: 300 });
		await pick(h, 'Relationship type *', 'Owns');
		await dlg(h).getByLabel('Share (%) *').fill('10');
		await dlg(h).getByLabel('Licence').fill('bad');
		await dlg(h).getByLabel('Share (%) *').fill('20');
		await dlg(h).getByLabel('Share (%) *').press('Tab');
		await expect(dlg(h)).toContainText('Use L-<number>', { timeout: 3000 });
		await expect(dlg(h).getByLabel('Licence')).toHaveAttribute('aria-invalid', 'true');
	});

	test('dialogs.form() takes content, columns and when as well (#419)', async ({ h }) => {
		await h.mount('FormDialogRich', { mode: 'imperative' });
		await expect(dlg(h).getByRole('group', { name: 'Period' })).toBeVisible();
		await pick(h, 'Relationship type *', 'Owns');
		await expect(dlg(h).locator('[data-content="tip"]')).toContainText('Ownership');
		await expect(dlg(h).getByLabel('Job title *')).toHaveCount(0);
		await dlg(h).getByLabel('Share (%) *').fill('5');
		await dlg(h).getByTestId('rel-field-owner').fill('Ada');
		await save(h);
		await expect(dlg(h)).toBeHidden();
		await expect.poll(async () => (await h.events('close')).length).toBe(1);
		const [r] = await h.events('close');
		expect(r.args[0]).toMatchObject({ relType: 'owns', share: 5, owner: 'Ada' });
		expect(r.args[0]).not.toHaveProperty('role');
	});
}

if (wanted('FormDialog')) {
	test('with steps a columns group goes to the step that names one of its fields, and submits flat values (#419 d)', async ({ h }) => {
		const base = { mode: 'declarative', theme: 'light', density: 'default', description: false, required: false, hint: false, withCustom: false, size: 'md' };
		const fields = `() => [
			{ name: 'name', type: 'text', label: 'Name', required: true },
			{ name: 'note', type: 'content', text: 'Both ends are required.' },
			{ name: 'ends', type: 'columns', label: 'Ends', fields: [{ name: 'from', type: 'text', label: 'From', required: true }, { name: 'to', type: 'text', label: 'To', required: true }] },
			{ name: 'why', type: 'text', label: 'Why', when: (all) => all.from === 'x' }
		]`;
		const steps = [{ title: 'One', fields: ['name'] }, { title: 'Two', fields: ['note', 'to', 'why'] }];
		await h.mount('FormDialog', base, { props: { steps }, fns: { fields } });
		const d = h.stage.getByRole('dialog', { name: 'Create token' });
		await expect(d.getByLabel('Name *')).toBeVisible();
		await expect(d.getByRole('group', { name: 'Ends' })).toHaveCount(0);
		await expect(d.locator('[data-content="note"]')).toHaveCount(0);
		await d.getByLabel('Name *').fill('n');
		await d.getByRole('button', { name: 'Next' }).click();
		await expect(d.getByRole('group', { name: 'Ends' })).toBeVisible();
		await expect(d.locator('[data-content="note"]')).toHaveText('Both ends are required.');
		await d.getByLabel('To *').fill('b');
		await d.getByRole('button', { name: 'Save' }).click();
		// "From", in the group, is checked on this step
		await expect(d.getByLabel('From *')).toHaveAttribute('aria-invalid', 'true');
		await expect(d.getByLabel('From *')).toBeFocused();
		await d.getByLabel('From *').fill('a');
		await d.getByRole('button', { name: 'Save' }).click();
		await expect(d).toBeHidden();
		await expect.poll(async () => (await h.events('close')).length).toBe(1);
		const [r] = await h.events('close');
		expect(r.args[0]).toEqual({ name: 'n', from: 'a', to: 'b' });
	});

	test('with steps, content named in no step goes with the entry before it, or the first field when it leads (review of #419)', async ({ h }) => {
		const base = { mode: 'declarative', theme: 'light', density: 'default', description: false, required: false, hint: false, withCustom: false, size: 'md' };
		const fields = `() => [
			{ name: 'lead', type: 'content', text: 'Lead text' },
			{ name: 'name', type: 'text', label: 'Name' },
			{ name: 'help', type: 'content', text: 'About the name' },
			{ name: 'more', type: 'content', text: 'More about the name' },
			{ name: 'city', type: 'text', label: 'City' },
			{ name: 'after', type: 'content', text: 'About the city' }
		]`;
		const steps = [{ title: 'One', fields: ['name'] }, { title: 'Two', fields: ['city'] }];
		await h.mount('FormDialog', base, { props: { steps }, fns: { fields } });
		const d = h.stage.getByRole('dialog', { name: 'Create token' });
		const shown = () => d.locator('[data-content]').evaluateAll((els) => els.map((e) => e.getAttribute('data-content')));
		await expect.poll(shown).toEqual(['lead', 'help', 'more']);
		await d.getByRole('button', { name: 'Next' }).click();
		await expect(d.getByLabel('City')).toBeVisible();
		await expect.poll(shown).toEqual(['after']);
		// content with no field anywhere to go with goes to the last step, as an unnamed field would
		await h.mount('FormDialog', base, { props: { steps: [{ title: 'One', fields: [] }, { title: 'Two', fields: [] }] }, fns: { fields: `() => [{ name: 'only', type: 'content', text: 'Only text' }]` } });
		const d2 = h.stage.getByRole('dialog', { name: 'Create token' });
		await expect(d2.locator('[data-content="only"]')).toHaveCount(0);
		await d2.getByRole('button', { name: 'Next' }).click();
		await expect(d2.locator('[data-content="only"]')).toHaveText('Only text');
	});

	test('a section on a field inside a columns group heads its own column (review of #419)', async ({ h }) => {
		const base = { mode: 'declarative', theme: 'light', density: 'default', description: false, required: false, hint: false, withCustom: false, size: 'lg' };
		const fields = `() => [
			{ name: 'pair', type: 'columns', section: 'Ends', fields: [
				{ name: 'from', type: 'text', label: 'From', section: 'Start' },
				{ name: 'to', type: 'text', label: 'To', section: 'Finish' },
				{ name: 'note', type: 'content', text: 'Plain', section: 'Notes' }
			] }
		]`;
		await h.mount('FormDialog', base, { fns: { fields } });
		const d = h.stage.getByRole('dialog', { name: 'Create token' });
		await expect(d.getByRole('heading', { level: 3 })).toHaveText(['Ends', 'Start', 'Finish', 'Notes']);
		await expect(d.locator('.ff-cell [data-content="note"]')).toHaveText('Plain');
		// each heading sits at the top of its own column, over its field (polled: the dialog scales in as it opens)
		const place = () => d.evaluate((dl) => {
			const r = (sel: string) => dl.querySelector(sel)!.getBoundingClientRect();
			const s = r('[data-section="Start"]'), f = r('[data-section="Finish"]'), a = r('[data-field="from"]'), b = r('[data-field="to"]');
			return { startOverFrom: Math.abs(s.x - a.x) < 2 && s.bottom <= a.top + 1, finishOverTo: Math.abs(f.x - b.x) < 2 && f.bottom <= b.top + 1, sameLine: Math.abs(s.y - f.y) < 2, apart: f.x > s.x + 20 };
		});
		await expect.poll(place).toEqual({ startOverFrom: true, finishOverTo: true, sameLine: true, apart: true });
		expect(await h.axe()).toEqual([]);
	});

	test('a select shows a loaded value that sits in an option group by its label, and a function label in a rows sub-field reads the row (#419 b)', async ({ h }) => {
		const base = { mode: 'declarative', theme: 'light', density: 'default', description: false, required: false, hint: false, withCustom: false, size: 'md' };
		const fields = `() => [
			{ name: 'g', type: 'select', label: 'Grouped', options: [{ label: 'Fruit', options: [{ value: 'a', label: 'Apple' }] }, { value: 'b', label: 'Bean' }] },
			{ name: 'r', type: 'rows', label: 'Rows', min: 1, fields: [
				{ name: 'k', type: 'text', label: 'Key' },
				{ name: 'v', type: 'text', label: (row) => 'Value of ' + (row.k || '…'), placeholder: (row) => (row.k ? 'for ' + row.k : 'a value') }
			] }
		]`;
		await h.mount('FormDialog', base, { fns: { fields, load: `() => async () => ({ g: 'a' })` } });
		const d = h.stage.getByRole('dialog', { name: 'Create token' });
		await expect(d.getByRole('combobox', { name: 'Grouped' })).toContainText('Apple');
		const v = d.getByTestId('form-field-r-0-v');
		await expect(v).toHaveAccessibleName('Value of …');
		await expect(v).toHaveAttribute('placeholder', 'a value');
		await d.getByTestId('form-field-r-0-k').fill('size');
		await expect(v).toHaveAccessibleName('Value of size');
		await expect(v).toHaveAttribute('placeholder', 'for size');
	});

	test('the layout option of the FormDialog spec renders content and a columns group without axe findings (#419 d)', async ({ h }) => {
		await h.mount('FormDialog', { mode: 'declarative', theme: 'light', density: 'default', description: false, required: true, hint: true, withCustom: true, layout: true, size: 'md' });
		const d = h.stage.getByRole('dialog', { name: 'Create token' });
		await expect(d.locator('[data-content="intro"]')).toBeVisible();
		await expect(d.getByRole('group', { name: 'Schedule' })).toBeVisible();
		expect(await h.axe()).toEqual([]);
	});
}
