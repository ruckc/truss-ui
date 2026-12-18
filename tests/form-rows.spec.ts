import { test, expect, type Harness } from './fixtures';

// FormDialog `rows`: repeatable rows of sub-fields (#161).

const BASE = { mode: 'declarative', theme: 'light', density: 'default', description: false, required: false, hint: false, withCustom: true, size: 'md' };
const ROWS = `() => [
	{ name: 'team', type: 'text', label: 'Team' },
	{ name: 'members', type: 'rows', label: 'Members', rowLabel: 'member', addLabel: 'Add member', min: 1, max: 3,
	  fields: [
		{ name: 'user', type: 'combobox', label: 'User', required: true, options: [], loadOptions: async (q) => [{ value: 'u1', label: 'Ada ' + q }, { value: 'u2', label: 'Bob ' + q }] },
		{ name: 'level', type: 'select', label: 'Level', options: [{ value: 'read', label: 'Read' }, { value: 'write', label: 'Write' }], default: 'read' },
		{ name: 'note', type: 'text', label: 'Note', validate: (v) => (v === 'bad' ? 'Bad note' : null) }
	  ] }
]`;

const mount = (h: Harness, fields = ROWS, extra: Record<string, string> = {}, combo: Record<string, unknown> = {}) =>
	h.mount('FormDialog', { ...BASE, ...combo }, { fns: { fields, ...extra } });
const dlg = (h: Harness) => h.stage.getByRole('dialog', { name: 'Create token' });
const closed = async (h: Harness) => (await h.events('close')).map((e) => e.args[0]);
const save = (h: Harness) => dlg(h).getByRole('button', { name: 'Save' });
const gates = (h: Harness) =>
	h.page.evaluate(() => {
		const w = window as any;
		w.__gate = {};
		w.gate = (k: string) => new Promise((resolve, reject) => { w.__gate[k] = { resolve, reject }; });
	});
const release = (h: Harness, key: string, value?: unknown) => h.page.evaluate(([k, v]) => (window as any).__gate[k].resolve(v), [key, value] as const);
const pick = async (h: Harness, i: number, text: string, option: string) => {
	const c = dlg(h).getByTestId(`form-field-members-${i}-user`);
	await c.fill(text);
	await h.page.getByRole('option', { name: option }).click();
};

test.describe('FormDialog rows', () => {
	test('starts with min rows, test ids follow the pattern, and the payload is an array of row objects', async ({ h }) => {
		await mount(h);
		const d = dlg(h);
		await expect(d.getByRole('group', { name: 'member 1' })).toBeVisible();
		await expect(d.getByRole('group', { name: 'member 2' })).toHaveCount(0);
		await expect(d.getByTestId('form-field-members-0-user')).toBeVisible();
		await expect(d.getByTestId('form-field-members-0-level')).toBeVisible();
		await expect(d.getByTestId('form-field-members-0-note')).toBeVisible();
		await d.getByTestId('form-field-team').fill('Core');
		await pick(h, 0, 'a', 'Ada a');
		await d.getByRole('button', { name: 'Add member' }).click();
		await pick(h, 1, 'b', 'Bob b');
		await d.getByTestId('form-field-members-1-level').click();
		await h.page.getByRole('option', { name: 'Write' }).click();
		await d.getByTestId('form-field-members-1-note').fill('hi');
		await save(h).click();
		await expect.poll(() => closed(h)).toEqual([
			{ team: 'Core', members: [{ user: 'u1', level: 'read', note: '' }, { user: 'u2', level: 'write', note: 'hi' }] }
		]);
	});

	test('add and remove have accessible names, and are disabled at max and min', async ({ h }) => {
		await mount(h);
		const d = dlg(h);
		const add = d.getByRole('button', { name: 'Add member' });
		await expect(d.getByRole('button', { name: 'Remove member 1' })).toBeDisabled();
		await add.click();
		await add.click();
		await expect(d.getByRole('group', { name: 'member 3' })).toBeVisible();
		await expect(add).toBeDisabled();
		await expect(d.getByTestId('form-field-members-add')).toBeDisabled();
		await expect(d.getByRole('button', { name: 'Remove member 3' })).toBeEnabled();
		await d.getByTestId('form-field-members-remove-2').click();
		await expect(add).toBeEnabled();
		await d.getByRole('button', { name: 'Remove member 2' }).click();
		await expect(d.getByRole('group', { name: 'member 2' })).toHaveCount(0);
		await expect(d.getByRole('button', { name: 'Remove member 1' })).toBeDisabled();
	});

	test('default Add and Remove names without addLabel / rowLabel; no min or max', async ({ h }) => {
		await mount(h, `() => [{ name: 'r', type: 'rows', label: 'Rows', fields: [{ name: 'a', type: 'text', label: 'A' }] }]`);
		const d = dlg(h);
		await expect(d.getByRole('group', { name: 'row 1' })).toHaveCount(0);
		for (let i = 0; i < 4; i++) await d.getByRole('button', { name: 'Add row' }).click();
		await expect(d.getByRole('button', { name: 'Remove row 4' })).toBeEnabled();
		await d.getByRole('button', { name: 'Remove row 1' }).click();
		await d.getByRole('button', { name: 'Remove row 1' }).click();
		await d.getByRole('button', { name: 'Remove row 1' }).click();
		await d.getByRole('button', { name: 'Remove row 1' }).click();
		await expect(d.getByRole('button', { name: 'Add row' })).toBeFocused();
		await save(h).click();
		await expect.poll(() => closed(h)).toEqual([{ r: [] }]);
	});

	test('validation is per sub-field and row-scoped; removing a row shifts the errors', async ({ h }) => {
		await mount(h);
		const d = dlg(h);
		await d.getByRole('button', { name: 'Add member' }).click();
		await d.getByRole('button', { name: 'Add member' }).click();
		await d.getByTestId('form-field-members-2-note').fill('bad');
		await pick(h, 1, 'b', 'Bob b');
		await save(h).click();
		const row1 = d.getByRole('group', { name: 'member 1' });
		const row3 = d.getByRole('group', { name: 'member 3' });
		await expect(row1.getByText('User is required')).toBeVisible();
		await expect(d.getByRole('group', { name: 'member 2' }).getByText('User is required')).toHaveCount(0);
		await expect(row3.getByText('User is required')).toBeVisible();
		await expect(row3.getByText('Bad note')).toBeVisible();
		await expect(d.getByTestId('form-field-members-0-user')).toBeFocused();
		await expect(d.getByTestId('form-field-members-0-user')).toHaveAttribute('aria-invalid', 'true');
		await expect(d.getByRole('status')).toContainText('3 errors');
		await d.getByRole('button', { name: 'Remove member 1' }).click();
		const r2 = d.getByRole('group', { name: 'member 2' });
		await expect(r2.getByText('Bad note')).toBeVisible();
		await expect(d.getByRole('group', { name: 'member 3' })).toHaveCount(0);
		await expect(d.getByTestId('form-field-members-1-user')).toHaveAttribute('aria-invalid', 'true');
		await pick(h, 1, 'c', 'Ada c');
		await expect(r2.getByText('User is required')).toHaveCount(0);
		await expect(d.getByTestId('form-field-members-1-user')).not.toHaveAttribute('aria-invalid', 'true');
	});

	test('adding a row focuses its first control; keyboard operates add and remove; async combobox keeps its text per row', async ({ h }) => {
		await mount(h);
		const d = dlg(h);
		await pick(h, 0, 'a', 'Ada a');
		await d.getByRole('button', { name: 'Add member' }).focus();
		await h.page.keyboard.press('Enter');
		await expect(d.getByTestId('form-field-members-1-user')).toBeFocused();
		await pick(h, 1, 'b', 'Bob b');
		await d.getByRole('button', { name: 'Add member' }).click();
		await expect(d.getByTestId('form-field-members-2-user')).toBeFocused();
		await d.getByRole('button', { name: 'Remove member 1' }).focus();
		await h.page.keyboard.press('Space');
		await expect(d.getByTestId('form-field-members-0-user')).toHaveValue('Bob b');
		await expect(d.getByRole('button', { name: 'Remove member 1' })).toBeFocused();
		await expect(d.getByTestId('form-field-members-1-user')).toHaveValue('');
		await save(h).click();
		await expect(d.getByText('User is required').first()).toBeVisible();
	});

	test('rows validate (required), hide/disable sub-fields per row, field-level disabled, and hints', async ({ h }) => {
		await mount(
			h,
			`() => [{ name: 'r', type: 'rows', label: 'Rows', required: true, hint: 'At least one', validate: (rows) => (rows.length > 1 ? 'Only one' : null),
				fields: [
					{ name: 'kind', type: 'select', label: 'Kind', options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }], default: 'a' },
					{ name: 'extra', type: 'text', label: 'Extra', visible: (row) => row.kind === 'b' },
					{ name: 'lock', type: 'text', label: 'Lock', default: 'x', disabled: (row) => row.kind === 'b' }
				] }]`
		);
		const d = dlg(h);
		await expect(d.getByText('At least one')).toBeVisible();
		await save(h).click();
		await expect(d.getByText('Rows is required').first()).toBeVisible();
		await expect(d.getByRole('button', { name: 'Add row' })).toBeFocused();
		await d.getByRole('button', { name: 'Add row' }).click();
		await expect(d.getByTestId('form-field-r-0-extra')).toHaveCount(0);
		await d.getByTestId('form-field-r-0-kind').click();
		await h.page.getByRole('option', { name: 'B' }).click();
		await expect(d.getByTestId('form-field-r-0-extra')).toBeVisible();
		await expect(d.getByTestId('form-field-r-0-lock')).toBeDisabled();
		await d.getByRole('button', { name: 'Add row' }).click();
		await save(h).click();
		await expect(d.getByText('Only one').first()).toBeVisible();
		await d.getByRole('button', { name: 'Remove row 2' }).click();
		await save(h).click();
		await expect.poll(() => closed(h)).toEqual([{ r: [{ kind: 'b', extra: '', lock: 'x' }] }]);
	});

	test('a disabled rows field disables its buttons; the rows field can be hidden', async ({ h }) => {
		await mount(
			h,
			`() => [{ name: 'on', type: 'switch', label: 'On' },
				{ name: 'r', type: 'rows', label: 'Rows', min: 1, fields: [{ name: 'a', type: 'text', label: 'A' }], disabled: (all) => !all.on, visible: () => true }]`
		);
		const d = dlg(h);
		await expect(d.getByRole('button', { name: 'Add row' })).toBeDisabled();
		await expect(d.getByTestId('form-field-r-0-a')).toBeDisabled();
		await d.getByRole('switch', { name: 'On' }).check();
		await expect(d.getByRole('button', { name: 'Add row' })).toBeEnabled();
	});

	test('rows default to given partial rows (and a function), reset on reopen', async ({ h }) => {
		await mount(
			h,
			`() => [{ name: 'r', type: 'rows', label: 'Rows', min: 3, default: () => [{ a: 'one' }, { a: 'two', b: 'B2' }],
				fields: [{ name: 'a', type: 'text', label: 'A' }, { name: 'b', type: 'text', label: 'B', default: 'dflt' }, { name: 't', type: 'tags', label: 'T', default: ['x'] }] }]`
		);
		const d = dlg(h);
		await expect(d.getByTestId('form-field-r-0-a')).toHaveValue('one');
		await expect(d.getByTestId('form-field-r-1-b')).toHaveValue('B2');
		await expect(d.getByTestId('form-field-r-0-b')).toHaveValue('dflt');
		await expect(d.getByTestId('form-field-r-2-a')).toHaveValue('');
		await save(h).click();
		await expect.poll(() => closed(h)).toEqual([{ r: [{ a: 'one', b: 'dflt', t: ['x'] }, { a: 'two', b: 'B2', t: ['x'] }, { a: '', b: 'dflt', t: ['x'] }] }]);
	});

	test('load provides rows, and patches their sub-fields', async ({ h }) => {
		await gates(h);
		await mount(
			h,
			`() => [{ name: 'r', type: 'rows', label: 'Rows', min: 2, fields: [{ name: 'lvl', type: 'select', label: 'Lvl', options: [] }, { name: 'n', type: 'text', label: 'N', default: 'd' }] }]`,
			{ load: `() => () => window.gate('l')` }
		);
		const d = dlg(h);
		await expect(d.getByTestId('form-field-r-0-n')).toBeDisabled();
		await release(h, 'l', {
			values: { r: [{ lvl: 'p' }, { lvl: 'q', n: 'nn' }, { lvl: 'p' }] },
			fields: { r: { description: 'Loaded hint', fields: { lvl: { options: [{ value: 'p', label: 'Pee' }, { value: 'q', label: 'Que' }], description: 'Lvl hint' } } } }
		});
		await expect(d.getByRole('group', { name: 'row 3' })).toBeVisible();
		await expect(d.getByTestId('form-field-r-1-n')).toHaveValue('nn');
		await expect(d.getByTestId('form-field-r-0-n')).toHaveValue('d');
		await expect(d.getByTestId('form-field-r-1-lvl')).toContainText('Que');
		await expect(d.getByText('Loaded hint')).toBeVisible();
		await save(h).click();
		await expect.poll(() => closed(h)).toEqual([{ r: [{ lvl: 'p', n: 'd' }, { lvl: 'q', n: 'nn' }, { lvl: 'p', n: 'd' }] }]);
	});

	test('onsubmit fieldErrors can target a row sub-field', async ({ h }) => {
		await mount(h, ROWS, { onsubmit: `() => () => ({ fieldErrors: { 'members.0.note': 'Taken' } })` });
		await pick(h, 0, 'a', 'Ada a');
		await save(h).click();
		await expect(dlg(h).getByRole('group', { name: 'member 1' }).getByText('Taken')).toBeVisible();
		await expect(dlg(h)).toBeVisible();
	});

	test('works in dialogs.form() and a custom field keeps rendering beside rows', async ({ h }) => {
		await mount(h, ROWS, {}, { mode: 'imperative' });
		const dd = dlg(h);
		await pick(h, 0, 'a', 'Ada a');
		await dd.getByRole('button', { name: 'Add member' }).click();
		await expect(dd.getByTestId('form-field-members-1-user')).toBeFocused();
		await pick(h, 1, 'b', 'Bob b');
		await save(h).click();
		await expect.poll(async () => (await h.events('result')).map((e) => e.args[0])).toEqual([
			{ team: '', members: [{ user: 'u1', level: 'read', note: '' }, { user: 'u2', level: 'read', note: '' }] }
		]);
	});

	test('testid prefix applies to rows, add and remove', async ({ h }) => {
		await h.mount('FormDialog', BASE, { props: { testid: 'tm' }, fns: { fields: ROWS } });
		const d = dlg(h);
		await expect(d.getByTestId('tm-field-members-0-user')).toBeVisible();
		await expect(d.getByTestId('tm-field-members-add')).toBeVisible();
		await expect(d.getByTestId('tm-field-members-remove-0')).toBeVisible();
	});
});

test.describe('FormDialog rows: loaded and late', () => {
	test('a derived sub-field that load provides counts as edited, row by row', async ({ h }) => {
		await mount(
			h,
			`() => [{ name: 'r', type: 'rows', label: 'Rows', fields: [{ name: 'title', type: 'text', label: 'Title' }, { name: 'slug', type: 'text', label: 'Slug', derive: (row) => row.title.toLowerCase() }] }]`,
			{ load: `() => async () => ({ r: [{ title: 'A', slug: 'kept' }, { title: 'B' }] })` }
		);
		const d = dlg(h);
		await expect(d.getByTestId('form-field-r-0-slug')).toHaveValue('kept');
		await expect(d.getByTestId('form-field-r-1-slug')).toHaveValue('b');
		await expect(d.getByTestId('form-field-r-0-slug-reset')).toBeVisible();
		await expect(d.getByTestId('form-field-r-1-slug-reset')).toHaveCount(0);
		await d.getByTestId('form-field-r-0-title').fill('Zed');
		await expect(d.getByTestId('form-field-r-0-slug')).toHaveValue('kept');
	});

	test('a rows field that appears while the dialog is open starts empty, and rows can be added to it', async ({ h }) => {
		await h.mount('FormDialog', BASE, { fns: { fields: `() => [{ name: 'team', type: 'text', label: 'Team' }]` }, bind: ['fields'] });
		const d = dlg(h);
		await h.set('fields', [{ name: 'team', type: 'text', label: 'Team' }, { name: 'r', type: 'rows', label: 'Rows', fields: [{ name: 'n', type: 'text', label: 'N' }] }]);
		await expect(d.getByRole('button', { name: 'Add row' })).toBeVisible();
		await expect(d.getByRole('group', { name: 'row 1' })).toHaveCount(0);
		await d.getByRole('button', { name: 'Add row' }).click();
		await d.getByTestId('form-field-r-0-n').fill('x');
		await save(h).click();
		await expect.poll(() => closed(h)).toEqual([{ team: '', r: [{ n: 'x' }] }]);
	});

	test('a new row without a sub-field to type in puts the focus on Add', async ({ h }) => {
		await mount(h, `() => [{ name: 'r', type: 'rows', label: 'Rows', fields: [{ name: 'n', type: 'text', label: 'N', disabled: () => true }, { name: 'h', type: 'text', label: 'H', visible: () => false }] }]`);
		const d = dlg(h);
		await d.getByRole('button', { name: 'Add row' }).click();
		await expect(d.getByRole('group', { name: 'row 1' })).toBeVisible();
		await expect(d.getByRole('button', { name: 'Add row' })).toBeFocused();
	});
});

test.describe('FormDialog rows: a field added while open', () => {
	test('a rows field that appears while the dialog is open starts empty, and rows can be added to it', async ({ h }) => {
		await h.mount('FormDialog', BASE, { fns: { fields: `() => [{ name: 'team', type: 'text', label: 'Team' }]` }, bind: ['fields'] });
		const d = dlg(h);
		await h.set('fields', [{ name: 'team', type: 'text', label: 'Team' }, { name: 'r', type: 'rows', label: 'Rows', fields: [{ name: 'n', type: 'text', label: 'N' }] }]);
		await expect(d.getByRole('button', { name: 'Add row' })).toBeVisible();
		await expect(d.getByRole('group', { name: 'row 1' })).toHaveCount(0);
		await d.getByRole('button', { name: 'Add row' }).click();
		await d.getByTestId('form-field-r-0-n').fill('x');
		await save(h).click();
		await expect.poll(() => closed(h)).toEqual([{ team: '', r: [{ n: 'x' }] }]);
	});
});

test.describe('FormDialog rows: loaded rows, and a row with nothing to type in', () => {
	test('a derived sub-field that load provides counts as edited, row by row', async ({ h }) => {
		await mount(
			h,
			`() => [{ name: 'r', type: 'rows', label: 'Rows', fields: [{ name: 'title', type: 'text', label: 'Title' }, { name: 'slug', type: 'text', label: 'Slug', derive: (row) => row.title.toLowerCase() }] }]`,
			{ load: `() => async () => ({ r: [{ title: 'A', slug: 'kept' }, { title: 'B' }] })` }
		);
		const d = dlg(h);
		await expect(d.getByTestId('form-field-r-0-slug')).toHaveValue('kept');
		await expect(d.getByTestId('form-field-r-1-slug')).toHaveValue('b');
		await expect(d.getByTestId('form-field-r-0-slug-reset')).toBeVisible();
		await expect(d.getByTestId('form-field-r-1-slug-reset')).toHaveCount(0);
		await d.getByTestId('form-field-r-0-title').fill('Zed');
		await expect(d.getByTestId('form-field-r-0-slug')).toHaveValue('kept');
	});

	test('a new row without a sub-field to type in puts the focus on Add', async ({ h }) => {
		await mount(h, `() => [{ name: 'r', type: 'rows', label: 'Rows', fields: [{ name: 'n', type: 'text', label: 'N', disabled: () => true }, { name: 'h', type: 'text', label: 'H', visible: () => false }] }]`);
		const d = dlg(h);
		await d.getByRole('button', { name: 'Add row' }).click();
		await expect(d.getByRole('group', { name: 'row 1' })).toBeVisible();
		await expect(d.getByRole('button', { name: 'Add row' })).toBeFocused();
	});
});
