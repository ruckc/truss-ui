import { test, expect, type Harness } from './fixtures';

// <FormDialog> and dialogs.form(): every field type, validation, submit handling, keyboard, ARIA and test ids.
// Fields with callbacks are built in the page: `fns` evaluates `(ev) => value` there and passes the result as the prop.

const BASE = { mode: 'declarative', theme: 'light', density: 'default', description: false, required: false, hint: false, withCustom: true, size: 'md' };
type Extra = { combo?: Partial<typeof BASE>; fields?: string; onsubmit?: string };

const mountForm = (h: Harness, x: Extra = {}) =>
	h.mount('FormDialog', { ...BASE, ...x.combo }, { fns: { ...(x.fields ? { fields: x.fields } : {}), ...(x.onsubmit ? { onsubmit: x.onsubmit } : {}) } });
const dlg = (h: Harness) => h.stage.getByRole('dialog', { name: 'Create token' });
const closed = async (h: Harness) => (await h.events('close')).map((e) => e.args[0]);
const gates = (h: Harness) =>
	h.page.evaluate(() => {
		const w = window as any;
		w.__gate = {};
		w.gate = (k: string) => new Promise((resolve, reject) => { w.__gate[k] = { resolve, reject }; });
	});
const release = (h: Harness, key: string, how: 'ok' | 'fail' = 'ok', value?: unknown) =>
	h.page.evaluate(([k, w, v]) => (window as any).__gate[k][w === 'ok' ? 'resolve' : 'reject'](v), [key, how, value] as const);
const save = (h: Harness) => dlg(h).getByRole('button', { name: 'Save' });

test.describe('FormDialog: fields', () => {
	test('every field type renders its control and returns typed values', async ({ h }) => {
		await mountForm(h);
		const d = dlg(h);
		await d.getByLabel('Name', { exact: true }).fill('Apollo');
		await d.getByLabel('Notes', { exact: true }).fill('Line one');
		await d.getByLabel('Count', { exact: true }).fill('3');
		await d.getByLabel('Count', { exact: true }).press('Tab');
		await d.getByRole('combobox', { name: 'Role' }).click();
		await h.page.getByRole('option', { name: 'Editor' }).click();
		await d.getByLabel('Branch', { exact: true }).fill('de');
		await h.page.getByRole('option', { name: 'dev' }).click();
		await d.getByLabel('Scopes', { exact: true }).click();
		await h.page.getByRole('option', { name: 'write' }).click();
		await d.getByRole('heading', { name: 'Create token' }).click();
		await d.getByLabel('I agree').check();
		await d.getByRole('switch', { name: 'Notify me' }).check();
		await d.getByLabel('Due date').fill('2026-03-15');
		await d.getByLabel('Due date').press('Tab');
		await d.getByLabel('Starts: date').fill('2026-04-01');
		await d.getByLabel('Starts: date').press('Tab');
		await d.getByLabel('Starts: time').fill('09:30');
		await d.getByLabel('Starts: time').press('Tab');
		await d.getByLabel('Expires after').fill('1h 30m');
		await d.getByLabel('Expires after').press('Tab');
		await d.getByLabel('Labels', { exact: true }).fill('a');
		await d.getByLabel('Labels', { exact: true }).press('Enter');
		await d.getByLabel('Labels', { exact: true }).fill('b');
		await d.getByLabel('Labels', { exact: true }).press('Enter');
		await d.getByTestId('custom-input').fill('free text');
		await expect(d).toBeVisible();
		await save(h).click();
		await expect(d).toBeHidden();
		await expect.poll(() => closed(h)).toEqual([
			{ name: 'Apollo', notes: 'Line one', count: 3, role: 'editor', branch: 'dev', scopes: ['write'], agree: true, notify: true, due: '2026-03-15', starts: '2026-04-01T09:30', ttl: 5400, labels: ['a', 'b'], extra: 'free text' }
		]);
	});

	test('untouched fields give blank values and the default of a numeric field', async ({ h }) => {
		await mountForm(h);
		await save(h).click();
		await expect(dlg(h)).toBeHidden();
		await expect.poll(() => closed(h)).toEqual([
			{ name: '', notes: '', count: 1, role: '', branch: '', scopes: [], agree: false, notify: false, due: '', starts: '', ttl: null, labels: [] }
		]);
	});

	test('defaults seed every type, and reopening starts over', async ({ h }) => {
		const fields = `() => [
			{ name: 'a', type: 'text', label: 'A', default: 'x' },
			{ name: 'b', type: 'textarea', label: 'B', default: 'y' },
			{ name: 'c', type: 'number', label: 'C', default: 4 },
			{ name: 'd', type: 'select', label: 'D', default: 'q', options: [{ value: 'p', label: 'P' }, { value: 'q', label: 'Q' }] },
			{ name: 'e', type: 'combobox', label: 'E', default: 'main', options: [{ value: 'main', label: 'main' }] },
			{ name: 'f', type: 'multiselect', label: 'F', default: ['r'], options: [{ value: 'r', label: 'r' }, { value: 's', label: 's' }] },
			{ name: 'g', type: 'checkbox', label: 'G', default: true },
			{ name: 'i', type: 'switch', label: 'I', default: true },
			{ name: 'j', type: 'date', label: 'J', default: '2026-01-02' },
			{ name: 'k', type: 'datetime', label: 'K', default: '2026-01-02T03:04' },
			{ name: 'l', type: 'duration', label: 'L', default: 3600 },
			{ name: 'm', type: 'tags', label: 'M', default: ['t'] },
			{ name: 'n', type: 'custom', label: 'N', default: 'c' }
		]`;
		await mountForm(h, { fields });
		const d = dlg(h);
		await expect(d.getByLabel('A', { exact: true })).toHaveValue('x');
		await expect(d.getByLabel('B', { exact: true })).toHaveValue('y');
		await expect(d.getByLabel('C', { exact: true })).toHaveValue('4');
		await expect(d.getByRole('combobox', { name: 'D' })).toContainText('Q');
		await expect(d.getByLabel('E', { exact: true })).toHaveValue('main');
		await expect(d.getByLabel('G', { exact: true })).toBeChecked();
		await expect(d.getByLabel('J')).toHaveValue('2026-01-02');
		await expect(d.getByTestId('custom-input')).toHaveValue('c');
		await d.getByLabel('A', { exact: true }).fill('changed');
		await d.getByRole('button', { name: 'Cancel' }).click();
		await expect(d).toBeHidden();
		await h.stage.getByRole('button', { name: 'Reopen' }).click();
		await expect(d.getByLabel('A', { exact: true })).toHaveValue('x');
		await save(h).click();
		await expect.poll(() => closed(h)).toEqual([
			null,
			{ a: 'x', b: 'y', c: 4, d: 'q', e: 'main', f: ['r'], g: true, i: true, j: '2026-01-02', k: '2026-01-02T03:04', l: 3600, m: ['t'], n: 'c' }
		]);
	});

	test('select options keep their descriptions, number min/max/step and placeholders pass through', async ({ h }) => {
		await mountForm(h);
		const d = dlg(h);
		await d.getByRole('combobox', { name: 'Role' }).click();
		await expect(h.page.getByRole('option', { name: /Editor/ })).toContainText('Can change things');
		await h.page.getByRole('option', { name: 'Viewer' }).click();
		await expect(d.getByLabel('Name', { exact: true })).toHaveAttribute('placeholder', 'My project');
		await expect(d.getByLabel('Count', { exact: true })).toHaveAttribute('aria-valuemax', '10');
	});

	test('field kinds without a value to pass: an empty list of fields submits an empty object', async ({ h }) => {
		await mountForm(h, { fields: '() => []' });
		await save(h).click();
		await expect.poll(() => closed(h)).toEqual([{}]);
	});
});

test.describe('FormDialog: required and validation', () => {
	const typed = `() => [
		{ name: 'code', type: 'text', label: 'Code', validate: (v, all) => (v.length < 3 ? 'Too short' : null) },
		{ name: 'again', type: 'text', label: 'Again', validate: (v, all) => (v !== all.code ? 'Must match' : undefined) }
	]`;

	test('required fields of every type show an error, focus the first, and announce it', async ({ h }) => {
		await mountForm(h, { combo: { required: true } });
		const d = dlg(h);
		await expect(d.getByLabel('Name *', { exact: true })).toHaveAttribute('aria-required', 'true');
		await save(h).click();
		for (const [name, label] of [['name', 'Name'], ['notes', 'Notes'], ['role', 'Role'], ['branch', 'Branch'], ['scopes', 'Scopes'], ['agree', 'I agree'], ['notify', 'Notify me'], ['due', 'Due date'], ['starts', 'Starts'], ['ttl', 'Expires after'], ['labels', 'Labels'], ['extra', 'Extra']]) {
			await expect(d.getByTestId(`form-field-${name}`)).toContainText(`${label} is required`);
		}
		// number has a default, so it is not an error
		await expect(d.getByTestId('form-field-count')).not.toContainText('is required');
		await expect(d.getByLabel('Name *', { exact: true })).toBeFocused();
		await expect(d.getByRole('status')).toContainText('12 errors: Name is required');
		await expect.poll(() => closed(h)).toEqual([]);
		// controls of every kind are marked invalid
		for (const sel of ['getByLabel|Name *', 'getByRole|Role *', 'getByLabel|Branch *', 'getByLabel|Scopes *', 'getByLabel|I agree *', 'getByLabel|Due date *', 'getByLabel|Starts *: date', 'getByLabel|Expires after *', 'getByLabel|Labels *', 'getByTestId|custom-input']) {
			const [how, a] = sel.split('|');
			const loc = how === 'getByRole' ? d.getByRole('combobox', { name: a }) : how === 'getByTestId' ? d.getByTestId(a) : d.getByLabel(a, { exact: false });
			await expect(loc.first()).toHaveAttribute('aria-invalid', 'true');
		}
		// editing clears that field's error and the invalid mark
		await d.getByLabel('Name *', { exact: true }).fill('x');
		await expect(d.getByTestId('form-field-name')).not.toContainText('is required');
		await expect(d.getByLabel('Name *', { exact: true })).not.toHaveAttribute('aria-invalid');
		await expect(d.getByRole('status')).toContainText('11 errors');
	});

	test('a blank or whitespace-only text answer counts as empty, and a single error is announced in the singular', async ({ h }) => {
		const fields = `() => [{ name: 'n', type: 'text', label: 'N', required: true }]`;
		await mountForm(h, { fields });
		await dlg(h).getByLabel('N', { exact: false }).fill('   ');
		await save(h).click();
		await expect(dlg(h).getByRole('status')).toHaveText('1 error: N is required');
	});

	test('sync validate gets the value and all values; first invalid field is focused; fixing passes', async ({ h }) => {
		await mountForm(h, { fields: typed });
		const d = dlg(h);
		await d.getByLabel('Code').fill('ab');
		await d.getByLabel('Again').fill('x');
		await save(h).click();
		await expect(d.getByTestId('form-field-code')).toContainText('Too short');
		await expect(d.getByTestId('form-field-again')).toContainText('Must match');
		await expect(d.getByLabel('Code')).toBeFocused();
		await d.getByLabel('Code').fill('abc');
		await d.getByLabel('Again').fill('abc');
		await d.getByLabel('Again').press('Enter');
		await expect(d).toBeHidden();
		await expect.poll(() => closed(h)).toEqual([{ code: 'abc', again: 'abc' }]);
	});

	test('the error of a later field takes focus when earlier ones are valid', async ({ h }) => {
		await mountForm(h, { fields: typed });
		await dlg(h).getByLabel('Code').fill('abcd');
		await dlg(h).getByLabel('Again').fill('zzz');
		await save(h).click();
		await expect(dlg(h).getByLabel('Again')).toBeFocused();
		await expect(dlg(h).getByLabel('Again')).toHaveAttribute('aria-invalid', 'true');
	});

	test('async validate keeps the dialog busy, then shows its error', async ({ h }) => {
		await gates(h);
		const fields = `() => [{ name: 'user', type: 'text', label: 'User', validate: async (v) => { await window.gate('v'); return v === 'taken' ? 'Already taken' : null; } }]`;
		await mountForm(h, { fields });
		const d = dlg(h);
		await d.getByLabel('User').fill('taken');
		await save(h).click();
		await expect(d.locator('form')).toHaveAttribute('aria-busy', 'true');
		await expect(d.getByRole('button', { name: 'Cancel' })).toBeDisabled();
		await release(h, 'v');
		await expect(d.getByTestId('form-field-user')).toContainText('Already taken');
		await expect(d.locator('form')).not.toHaveAttribute('aria-busy');
		await expect(d.getByLabel('User')).toBeFocused();
		await d.getByLabel('User').fill('free');
		await save(h).click();
		await release(h, 'v');
		await expect(d).toBeHidden();
		await expect.poll(() => closed(h)).toEqual([{ user: 'free' }]);
	});

	test('a validate that throws shows its message for the form', async ({ h }) => {
		const fields = `() => [{ name: 'u', type: 'text', label: 'U', validate: () => { throw new Error('lookup failed'); } }]`;
		await mountForm(h, { fields });
		await save(h).click();
		await expect(dlg(h).getByRole('alert')).toHaveText('lookup failed');
		await expect(dlg(h).getByRole('button', { name: 'Save' })).toBeFocused();
	});

	test('validate is skipped for hidden and disabled fields, which still appear in the result', async ({ h }) => {
		const fields = `() => [
			{ name: 'mode', type: 'select', label: 'Mode', default: 'basic', options: [{ value: 'basic', label: 'Basic' }, { value: 'adv', label: 'Advanced' }] },
			{ name: 'adv', type: 'text', label: 'Advanced option', default: 'kept', required: true, visible: (all) => all.mode === 'adv' },
			{ name: 'lock', type: 'switch', label: 'Lock' },
			{ name: 'locked', type: 'text', label: 'Locked field', required: true, validate: () => 'never', disabled: (all) => all.lock }
		]`;
		await mountForm(h, { fields });
		const d = dlg(h);
		await expect(d.getByLabel('Advanced option')).toHaveCount(0);
		await d.getByLabel('Locked field').fill('v'); // enabled and valid for now... required satisfied but validate fails
		await save(h).click();
		await expect(d.getByTestId('form-field-locked')).toContainText('never');
		await d.getByRole('switch', { name: 'Lock' }).check();
		await expect(d.getByLabel('Locked field')).toBeDisabled();
		await save(h).click();
		await expect(d).toBeHidden();
		await expect.poll(() => closed(h)).toEqual([{ mode: 'basic', adv: 'kept', lock: true, locked: 'v' }]);
	});

	test('visible(all) reacts to other fields as they change', async ({ h }) => {
		const fields = `() => [
			{ name: 'kind', type: 'select', label: 'Kind', default: 'a', options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }] },
			{ name: 'detail', type: 'text', label: 'Detail', required: true, visible: (all) => all.kind === 'b' }
		]`;
		await mountForm(h, { fields });
		const d = dlg(h);
		await expect(d.getByLabel('Detail *')).toHaveCount(0);
		await d.getByRole('combobox', { name: 'Kind' }).click();
		await h.page.getByRole('option', { name: 'B' }).click();
		await expect(d.getByLabel('Detail *')).toBeVisible();
		await save(h).click();
		await expect(d.getByTestId('form-field-detail')).toContainText('Detail is required');
		await d.getByRole('combobox', { name: 'Kind' }).click();
		await h.page.getByRole('option', { name: 'A' }).click();
		await expect(d.getByLabel('Detail *')).toHaveCount(0);
		await save(h).click();
		await expect(d).toBeHidden();
	});
});

test.describe('FormDialog: onsubmit', () => {
	const name = `() => [{ name: 'n', type: 'text', label: 'N' }]`;

	test('async onsubmit keeps the dialog open and busy, and cannot be dismissed, until it settles', async ({ h }) => {
		await gates(h);
		await mountForm(h, {
			fields: name,
			onsubmit: `(ev) => async (v) => { ev('submit', v); await window.gate('s'); }`
		});
		const d = dlg(h);
		await d.getByLabel('N').fill('go');
		await save(h).click();
		await expect(d.locator('form')).toHaveAttribute('aria-busy', 'true');
		await expect(d.locator('fieldset')).toHaveAttribute('disabled', '');
		await expect(d.getByRole('button', { name: 'Cancel' })).toBeDisabled();
		await h.page.keyboard.press('Escape');
		await d.getByRole('button', { name: 'Close dialog' }).click();
		await h.page.mouse.click(4, 4); // the backdrop
		await expect(d).toBeVisible();
		// a second submit while busy is ignored
		await d.locator('form').evaluate((f: HTMLFormElement) => f.requestSubmit());
		expect(await h.events('submit')).toHaveLength(1);
		await release(h, 's');
		await expect(d).toBeHidden();
		await expect.poll(() => closed(h)).toEqual([{ n: 'go' }]);
		expect((await h.events('submit'))[0].args).toEqual([{ n: 'go' }]);
	});

	test('a thrown error shows inline and keeps the dialog open for a retry', async ({ h }) => {
		await gates(h);
		await mountForm(h, { fields: name, onsubmit: `() => async () => { await window.gate('s'); }` });
		const d = dlg(h);
		await save(h).click();
		await release(h, 's', 'fail', new Error('Server on fire'));
		await expect(d.getByRole('alert')).toHaveText('Server on fire');
		await expect(d).toBeVisible();
		await expect(save(h)).toBeEnabled();
		await save(h).click();
		await expect(d.getByRole('alert')).toHaveCount(0); // cleared by the retry
		await release(h, 's', 'fail', 'plain string');
		await expect(d.getByRole('alert')).toHaveText('plain string');
		await save(h).click();
		await release(h, 's');
		await expect(d).toBeHidden();
	});

	test('returned fieldErrors and error show inline; the first field with an error is focused', async ({ h }) => {
		const fields = `() => [{ name: 'a', type: 'text', label: 'A' }, { name: 'b', type: 'text', label: 'B' }]`;
		await mountForm(h, {
			fields,
			onsubmit: `(ev) => async (v) => { ev('submit', v); return v.b === 'bad' ? { fieldErrors: { b: 'B is taken' }, error: 'Could not save' } : undefined; }`
		});
		const d = dlg(h);
		await d.getByLabel('B').fill('bad');
		await save(h).click();
		await expect(d.getByTestId('form-field-b')).toContainText('B is taken');
		await expect(d.getByRole('alert')).toHaveText('Could not save');
		await expect(d.getByLabel('B')).toBeFocused();
		await expect(d.getByLabel('B')).toHaveAttribute('aria-invalid', 'true');
		await d.getByLabel('B').fill('good');
		await save(h).click();
		await expect(d).toBeHidden();
		await expect.poll(() => closed(h)).toEqual([{ a: '', b: 'good' }]);
	});

	test('an error with no field error, or one for an unknown field, focuses the submit button', async ({ h }) => {
		await mountForm(h, { fields: name, onsubmit: `() => () => ({ fieldErrors: { nope: 'x' } })` });
		await save(h).click();
		await expect(dlg(h).getByRole('button', { name: 'Save' })).toBeFocused();
		await expect(dlg(h)).toBeVisible();
		await mountForm(h, { fields: name, onsubmit: `() => () => ({ error: 'Nope' })` });
		await save(h).click();
		await expect(dlg(h).getByRole('alert')).toHaveText('Nope');
		await expect(dlg(h).getByRole('button', { name: 'Save' })).toBeFocused();
	});

	test('a result that is not an error object closes the dialog', async ({ h }) => {
		await mountForm(h, { fields: name, onsubmit: `() => () => 42` });
		await save(h).click();
		await expect(dlg(h)).toBeHidden();
	});
});

test.describe('FormDialog: keyboard and dismissal', () => {
	test('focus starts on the first field you can type into; Enter submits from a single-line field', async ({ h }) => {
		await mountForm(h);
		const d = dlg(h);
		await expect(d.getByLabel('Name', { exact: true })).toBeFocused();
		await d.getByLabel('Name', { exact: true }).fill('Enter');
		await d.getByLabel('Name', { exact: true }).press('Enter');
		await expect(d).toBeHidden();
		await expect.poll(async () => (await closed(h))[0]).toMatchObject({ name: 'Enter' });
	});

	test('initial focus skips a disabled or hidden first field', async ({ h }) => {
		const fields = `() => [
			{ name: 'a', type: 'text', label: 'A', disabled: () => true },
			{ name: 'b', type: 'text', label: 'B', visible: () => false },
			{ name: 'c', type: 'text', label: 'C' }
		]`;
		await mountForm(h, { fields });
		await expect(dlg(h).getByLabel('C', { exact: true })).toBeFocused();
		await expect(dlg(h).getByLabel('A', { exact: true })).toBeDisabled();
	});

	test('a custom field with no control focuses nothing', async ({ h }) => {
		await mountForm(h, { combo: { withCustom: false }, fields: `() => [{ name: 'x', type: 'custom', label: 'X' }]` });
		await expect(dlg(h).getByLabel('X')).toHaveCount(0);
		await expect(dlg(h).getByTestId('form-field-x')).toBeAttached();
		await save(h).click();
		await expect.poll(() => closed(h)).toEqual([{}]);
	});

	test('Enter adds a line in a textarea; Ctrl+Enter and Cmd+Enter submit', async ({ h }) => {
		const fields = `() => [{ name: 't', type: 'textarea', label: 'T' }]`;
		await mountForm(h, { fields });
		const t = dlg(h).getByLabel('T');
		await t.fill('a');
		await t.press('Enter');
		await t.pressSequentially('b');
		await expect(t).toHaveValue('a\nb');
		await expect(dlg(h)).toBeVisible();
		await t.press('Control+Enter');
		await expect(dlg(h)).toBeHidden();
		await expect.poll(() => closed(h)).toEqual([{ t: 'a\nb' }]);
		await mountForm(h, { fields });
		await dlg(h).getByLabel('T').fill('m');
		await dlg(h).getByLabel('T').press('Meta+Enter');
		await expect(dlg(h)).toBeHidden();
		await expect.poll(() => closed(h)).toEqual([{ t: 'm' }]);
	});

	test('plain Enter in a textarea does not submit and other keys are ignored', async ({ h }) => {
		await mountForm(h, { fields: `() => [{ name: 't', type: 'textarea', label: 'T' }]` });
		await dlg(h).getByLabel('T').press('Shift+Enter');
		await dlg(h).getByLabel('T').press('x');
		await expect(dlg(h)).toBeVisible();
	});

	test('Escape, Cancel, the close button and the backdrop all cancel with null', async ({ h }) => {
		await mountForm(h);
		await h.page.keyboard.press('Escape');
		await expect(dlg(h)).toBeHidden();
		await h.stage.getByRole('button', { name: 'Reopen' }).click();
		await dlg(h).getByRole('button', { name: 'Cancel' }).click();
		await expect(dlg(h)).toBeHidden();
		await h.stage.getByRole('button', { name: 'Reopen' }).click();
		await dlg(h).getByRole('button', { name: 'Close dialog' }).click();
		await expect(dlg(h)).toBeHidden();
		await h.stage.getByRole('button', { name: 'Reopen' }).click();
		await h.page.mouse.click(4, 4);
		await expect(dlg(h)).toBeHidden();
		await expect.poll(() => closed(h)).toEqual([null, null, null, null]);
	});
});

test.describe('FormDialog: accessibility and test ids', () => {
	test('the description is linked with aria-describedby; without one there is no link', async ({ h }) => {
		await mountForm(h, { combo: { description: true } });
		const id = await dlg(h).getAttribute('aria-describedby');
		expect(id).toBeTruthy();
		await expect(h.page.locator(`[id="${id}"]`)).toHaveText('Tokens can be revoked at any time.');
		await expect(dlg(h)).toHaveAccessibleDescription('Tokens can be revoked at any time.');
		await mountForm(h);
		await expect(dlg(h)).not.toHaveAttribute('aria-describedby');
	});

	test('hints become the accessible description of every control', async ({ h }) => {
		await mountForm(h, { combo: { hint: true } });
		const d = dlg(h);
		await expect(d.getByLabel('Name', { exact: true })).toHaveAccessibleDescription('Shown in lists');
		await expect(d.getByLabel('Notes', { exact: true })).toHaveAccessibleDescription('Markdown is fine');
		await expect(d.getByLabel('Count', { exact: true })).toHaveAccessibleDescription('How many');
		await expect(d.getByRole('combobox', { name: 'Role' })).toHaveAccessibleDescription('Pick one');
		await expect(d.getByLabel('Branch', { exact: true })).toHaveAccessibleDescription('Base branch');
		await expect(d.getByLabel('Scopes', { exact: true })).toHaveAccessibleDescription('Pick any');
		await expect(d.getByLabel('I agree')).toHaveAccessibleDescription('Terms apply');
		await expect(d.getByRole('switch', { name: 'Notify me' })).toHaveAccessibleDescription('Email only');
		await expect(d.getByLabel('Due date')).toHaveAccessibleDescription('Local time');
		await expect(d.getByLabel('Expires after')).toHaveAccessibleDescription('Token lifetime');
		await expect(d.getByLabel('Labels', { exact: true })).toHaveAccessibleDescription('Free text');
		await expect(d.getByTestId('custom-input')).toHaveAccessibleDescription('Custom control');
	});

	test('errors are linked to the control and added to its description, then removed again', async ({ h }) => {
		await mountForm(h, { combo: { required: true, hint: true } });
		const d = dlg(h);
		await save(h).click();
		await expect(d.getByRole('combobox', { name: 'Role *' })).toHaveAccessibleDescription('Role is required Pick one');
		await expect(d.getByRole('combobox', { name: 'Role *' })).toHaveAttribute('aria-invalid', 'true');
		await expect(d.getByLabel('Name *', { exact: true })).toHaveAccessibleDescription('Name is required');
		await expect(d.getByTestId('custom-input')).toHaveAccessibleDescription(/Extra is required/);
		await d.getByRole('combobox', { name: 'Role *' }).click();
		await h.page.getByRole('option', { name: 'Admin' }).click();
		await expect(d.getByRole('combobox', { name: 'Role *' })).toHaveAccessibleDescription('Pick one');
		await expect(d.getByRole('combobox', { name: 'Role *' })).not.toHaveAttribute('aria-invalid');
		await expect(d.getByRole('status')).toContainText('errors');
	});

	test('a control without hints drops the description link once its error is fixed', async ({ h }) => {
		const fields = `() => [{ name: 'r', type: 'select', label: 'R', required: true, options: [{ value: 'a', label: 'A' }] }]`;
		await mountForm(h, { fields });
		const r = dlg(h).getByRole('combobox', { name: 'R *' });
		await expect(r).not.toHaveAttribute('aria-describedby');
		await save(h).click();
		await expect(r).toHaveAttribute('aria-describedby', /.+/);
		await r.click();
		await h.page.getByRole('option', { name: 'A' }).click();
		await expect(r).not.toHaveAttribute('aria-describedby');
		await expect(dlg(h).getByRole('status')).toHaveText('');
	});

	test('each field wrapper forwards a test id: form-field-<name> or the field\'s own', async ({ h }) => {
		const fields = `() => [
			{ name: 'first', type: 'text', label: 'First' },
			{ name: 'second', type: 'text', label: 'Second', testid: 'my-second' }
		]`;
		await mountForm(h, { fields });
		const d = dlg(h);
		await expect(d.getByTestId('form-field-first')).toHaveAttribute('data-field', 'first');
		await expect(d.getByTestId('form-field-first')).toHaveAttribute('data-type', 'text');
		await expect(d.getByTestId('my-second')).toHaveAttribute('data-field', 'second');
		await expect(d.getByTestId('form-field-second')).toHaveCount(0);
		await mountForm(h);
		for (const n of ['name', 'notes', 'count', 'role', 'branch', 'scopes', 'agree', 'notify', 'due', 'starts', 'ttl', 'labels', 'extra']) {
			await expect(dlg(h).getByTestId(`form-field-${n}`)).toHaveAttribute('data-field', n);
		}
	});

	test('a custom field receives value, set, error and ARIA attributes through the snippet', async ({ h }) => {
		const fields = `() => [{ name: 'x', type: 'custom', label: 'X', required: true, default: 'start', hint: 'Anything', validate: (v) => (v === 'bad' ? 'Not that' : null), disabled: (all) => all.x === 'lock' }]`;
		await mountForm(h, { fields });
		const c = dlg(h).getByTestId('custom-input');
		await expect(c).toHaveValue('start');
		await expect(dlg(h).getByLabel('X *')).toHaveAttribute('aria-required', 'true');
		await c.fill('bad');
		await save(h).click();
		await expect(dlg(h).getByTestId('form-field-x')).toContainText('Not that');
		await expect(c).toHaveAttribute('aria-invalid', 'true');
		await expect(c).toBeFocused();
		await c.fill('lock');
		await expect(c).toBeDisabled();
	});

	test('the audit stays clean with errors showing', async ({ h }) => {
		await mountForm(h, { combo: { required: true, hint: true, description: true } });
		await save(h).click();
		await expect(dlg(h).getByRole('status')).toContainText('errors');
		expect(await h.audit()).toEqual([]);
	});

	test('sizes set the dialog width class', async ({ h }) => {
		await mountForm(h, { combo: { size: 'sm' } });
		await expect(h.stage.locator('dialog')).toHaveAttribute('data-size', 'sm');
	});
});

test.describe('dialogs.form()', () => {
	const open = (h: Harness, src: string) => h.page.evaluate((s) => {
		const w = window as any;
		w.__res = undefined;
		const run = new Function('dialogs', 'custom', `return (${s})`)(w.__h.api.dialogs);
		w.__p = run.then((v: unknown) => { w.__res = v === null ? 'null' : v; });
	}, src);
	const result = (h: Harness) => h.page.evaluate(() => (window as any).__res);
	const form = (h: Harness) => h.stage.getByRole('dialog', { name: 'Invite' });

	test.beforeEach(async ({ h }) => {
		await h.mount('FormDialog', { ...BASE, mode: 'imperative' });
		await h.page.getByRole('dialog', { name: 'Create token' }).getByRole('button', { name: 'Cancel' }).click();
		await expect(h.stage.locator('dialog')).toHaveCount(0);
	});

	test('resolves the values on submit with the default and custom labels', async ({ h }) => {
		await open(h, `dialogs.form({ title: 'Invite', fields: [{ name: 'email', type: 'text', label: 'Email', default: 'a@b.c' }] })`);
		await expect(form(h).getByRole('button', { name: 'Save' })).toBeVisible();
		await expect(form(h).getByRole('button', { name: 'Cancel' })).toBeVisible();
		await form(h).getByRole('button', { name: 'Save' }).click();
		await expect.poll(() => result(h)).toEqual({ email: 'a@b.c' });
		await open(h, `dialogs.form({ title: 'Invite', submitLabel: 'Send', cancelLabel: 'Later', intent: 'danger', description: 'Be sure.', fields: [{ name: 'email', type: 'text', label: 'Email' }] })`);
		await expect(form(h).getByRole('button', { name: 'Send' })).toBeVisible();
		await expect(form(h)).toHaveAccessibleDescription('Be sure.');
		await form(h).getByRole('button', { name: 'Later' }).click();
		await expect.poll(() => result(h)).toBe('null');
	});

	test('resolves null on Escape', async ({ h }) => {
		await open(h, `dialogs.form({ title: 'Invite', fields: [{ name: 'email', type: 'text', label: 'Email' }] })`);
		await expect(form(h)).toBeVisible();
		await h.page.keyboard.press('Escape');
		await expect.poll(() => result(h)).toBe('null');
		await expect(h.stage.locator('dialog')).toHaveCount(0);
	});

	test('async onsubmit: errors keep it open, then the values resolve', async ({ h }) => {
		await open(h, `dialogs.form({
			title: 'Invite',
			fields: [{ name: 'email', type: 'text', label: 'Email', required: true }],
			onsubmit: async (v) => { await new Promise((r) => setTimeout(r, 20)); return v.email === 'dup@x.y' ? { fieldErrors: { email: 'Already invited' } } : undefined; }
		})`);
		await form(h).getByLabel('Email *').fill('dup@x.y');
		await form(h).getByLabel('Email *').press('Enter');
		await expect(form(h).getByTestId('form-field-email')).toContainText('Already invited');
		expect(await result(h)).toBeUndefined();
		await form(h).getByLabel('Email *').fill('new@x.y');
		await form(h).getByLabel('Email *').press('Enter');
		await expect.poll(() => result(h)).toEqual({ email: 'new@x.y' });
	});

	test('queues behind other dialogs and clear() cancels it', async ({ h }) => {
		await h.page.evaluate(() => {
			const w = window as any;
			w.__alert = w.__h.api.dialogs.alert('First');
			w.__form = w.__h.api.dialogs.form({ title: 'Invite', fields: [{ name: 'e', type: 'text', label: 'E' }] });
		});
		await expect(h.stage.getByRole('alertdialog', { name: 'Notice' })).toBeVisible();
		await expect(form(h)).toHaveCount(0);
		await h.stage.getByRole('alertdialog').getByRole('button', { name: 'OK' }).click();
		await expect(form(h)).toBeVisible();
		await h.page.evaluate(() => (window as any).__h.api.dialogs.clear());
		expect(await h.page.evaluate(() => (window as any).__form)).toBeNull();
		await expect(h.stage.locator('dialog')).toHaveCount(0);
	});

	test('renders the custom snippet passed through the options', async ({ h }) => {
		await h.mount('FormDialog', { ...BASE, mode: 'imperative' });
		const d = h.page.getByRole('dialog', { name: 'Create token' });
		await expect(d.getByTestId('custom-input')).toBeVisible();
		await expect(d.getByLabel('Extra')).toHaveCount(1);
	});
});
