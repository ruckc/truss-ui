import { test, expect, type Harness } from './fixtures';

// FormDialog `steps` (#176): a multi-step form with a step indicator, Back / Next and per-step validation.
const BASE = { mode: 'declarative', theme: 'light', density: 'default', description: false, required: false, hint: false, withCustom: true, size: 'md' };
const FIELDS = `() => [
	{ name: 'name', type: 'text', label: 'Name', required: true },
	{ name: 'slug', type: 'text', label: 'Slug', derive: (all) => all.name.toLowerCase().replace(/ +/g, '-') },
	{ name: 'code', type: 'text', label: 'Code', validate: (v, all) => (v && v === all.email ? 'Code must differ from email' : null) },
	{ name: 'members', type: 'rows', label: 'Members', rowLabel: 'member', min: 1, fields: [{ name: 'user', type: 'text', label: 'User', required: true }] },
	{ name: 'attach', type: 'file', label: 'Attachment' },
	{ name: 'email', type: 'text', label: 'Email', validate: (v) => (v && !v.includes('@') ? 'Bad email' : null) },
	{ name: 'notes', type: 'text', label: 'Notes' }
]`;
const STEPS = [
	{ title: 'Basics', description: 'Name it', fields: ['name', 'slug', 'code'] },
	{ title: 'Members', fields: ['members'] },
	{ title: 'Review', fields: ['attach', 'email'] }
];
const dlg = (h: Harness) => h.stage.getByRole('dialog', { name: 'Create token' });
const closed = async (h: Harness) => (await h.events('close')).map((e) => e.args[0]);
const next = (h: Harness) => dlg(h).getByRole('button', { name: 'Next' });
const back = (h: Harness) => dlg(h).getByRole('button', { name: 'Back' });
const save = (h: Harness) => dlg(h).getByRole('button', { name: 'Save' });
const current = (h: Harness) => dlg(h).locator('li[aria-current="step"]');
const mount = (h: Harness, extra: Record<string, string> = {}, combo: Record<string, unknown> = {}, props: Record<string, unknown> = {}) =>
	h.mount('FormDialog', { ...BASE, ...combo }, { props: { steps: STEPS, ...props }, fns: { fields: FIELDS, ...extra } });

test.describe('FormDialog steps', () => {
	test('shows one step at a time with an indicator and Back / Next / Save in the right places', async ({ h }) => {
		await mount(h);
		const d = dlg(h);
		await expect(d.getByRole('list', { name: 'Progress' }).getByRole('listitem')).toHaveCount(3);
		await expect(current(h)).toContainText('Basics');
		await expect(current(h)).toContainText('Name it');
		await expect(d.getByTestId('form-field-name')).toBeVisible();
		await expect(d.getByTestId('form-field-slug')).toBeVisible();
		await expect(d.getByTestId('form-field-members-0-user')).toHaveCount(0);
		await expect(back(h)).toHaveCount(0);
		await expect(save(h)).toHaveCount(0);
		await expect(next(h)).toBeVisible();
		await expect(d.getByTestId('form-field-name')).toBeFocused();
	});

	test('Next validates only its own step, focuses the first invalid field, and a fixed step advances with focus on the next one', async ({ h }) => {
		await mount(h);
		const d = dlg(h);
		await next(h).click();
		await expect(d.getByText('Name is required', { exact: true })).toBeVisible();
		await expect(d.getByTestId('form-field-name')).toBeFocused();
		await expect(d.getByTestId('form-field-name')).toHaveAttribute('aria-invalid', 'true');
		await expect(current(h)).toContainText('Basics');
		await d.getByTestId('form-field-name').fill('My App');
		await expect(d.getByTestId('form-field-slug')).toHaveValue('my-app');
		await next(h).click();
		await expect(current(h)).toContainText('Members');
		await expect(d.getByTestId('form-field-members-0-user')).toBeFocused();
		await expect(back(h)).toBeVisible();
		// a later step's required field blocks Next too, and an earlier step's fields are not on screen
		await expect(d.getByTestId('form-field-name')).toHaveCount(0);
		await next(h).click();
		await expect(d.getByText('User is required', { exact: true })).toBeVisible();
		await expect(d.getByTestId('form-field-members-0-user')).toBeFocused();
		await expect(current(h)).toContainText('Members');
	});

	test('Enter in a single-line field is Next, and on the last step it submits', async ({ h }) => {
		await mount(h);
		const d = dlg(h);
		await d.getByTestId('form-field-name').fill('A');
		await d.getByTestId('form-field-name').press('Enter');
		await expect(current(h)).toContainText('Members');
		await d.getByTestId('form-field-members-0-user').fill('ada');
		await d.getByTestId('form-field-members-0-user').press('Enter');
		await expect(current(h)).toContainText('Review');
		await expect(save(h)).toBeVisible();
		await expect(next(h)).toHaveCount(0);
		await d.getByTestId('form-field-email').fill('a@b.c');
		await d.getByTestId('form-field-email').press('Enter');
		await expect(d).toBeHidden();
		await expect.poll(async () => (await closed(h))[0]).toMatchObject({ name: 'A', email: 'a@b.c' });
	});

	test('Back keeps the values (derived, rows, file), the indicator marks progress, and a done step can be clicked', async ({ h }) => {
		await mount(h);
		const d = dlg(h);
		await d.getByTestId('form-field-name').fill('My App');
		await next(h).click();
		await d.getByTestId('form-field-members-0-user').fill('ada');
		await next(h).click();
		await d.locator('input[type=file]').setInputFiles({ name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('hi') });
		await expect(d.getByText('a.txt')).toBeVisible();
		await expect(d.locator('li[data-state="done"]')).toHaveCount(2);
		await back(h).click();
		await expect(current(h)).toContainText('Members');
		await expect(d.getByTestId('form-field-members-0-user')).toHaveValue('ada');
		await expect(d.getByTestId('form-field-members-0-user')).toBeFocused();
		await d.getByRole('button', { name: /Basics/ }).click();
		await expect(current(h)).toContainText('Basics');
		await expect(d.getByTestId('form-field-name')).toHaveValue('My App');
		await expect(d.getByTestId('form-field-slug')).toHaveValue('my-app');
		await expect(d.getByTestId('form-field-name')).toBeFocused();
		await expect(back(h)).toHaveCount(0);
		await next(h).click();
		await next(h).click();
		await expect(d.getByText('a.txt')).toBeVisible();
	});

	test("submit sends every step's values (a field in no step is on the last step); Cancel reports null and reopening starts at step 1", async ({ h }) => {
		await mount(h, { onsubmit: `(ev) => (v) => ev('sub', { ...v, attach: v.attach && v.attach.name })` });
		const d = dlg(h);
		await d.getByTestId('form-field-name').fill('My App');
		await next(h).click();
		await d.getByRole('button', { name: 'Add member' }).click();
		await d.getByTestId('form-field-members-0-user').fill('ada');
		await d.getByTestId('form-field-members-1-user').fill('bob');
		await next(h).click();
		await d.locator('input[type=file]').setInputFiles({ name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('hi') });
		await d.getByTestId('form-field-email').fill('a@b.c');
		await d.getByTestId('form-field-notes').fill('hello');
		await save(h).click();
		await expect(d).toBeHidden();
		const sub = (await h.events('sub')).map((e) => e.args[0]);
		expect(sub).toEqual([{ name: 'My App', slug: 'my-app', code: '', members: [{ user: 'ada' }, { user: 'bob' }], attach: 'a.txt', email: 'a@b.c', notes: 'hello' }]);
		await expect.poll(async () => (await closed(h)).length).toBe(1);
		await h.page.getByRole('button', { name: 'Reopen' }).click();
		await expect(current(h)).toContainText('Basics');
		await expect(d.getByTestId('form-field-name')).toHaveValue('');
		await d.getByTestId('form-field-name').fill('x');
		await next(h).click();
		await dlg(h).getByRole('button', { name: 'Cancel' }).click();
		await expect.poll(async () => (await closed(h)).length).toBe(2);
		expect((await closed(h))[1]).toBeNull();
	});

	test('the last step validates every step and returns to the first step with an error, marking it in the indicator', async ({ h }) => {
		await mount(h);
		const d = dlg(h);
		await d.getByTestId('form-field-name').fill('A');
		await d.getByTestId('form-field-code').fill('a@b.c');
		await next(h).click();
		await d.getByTestId('form-field-members-0-user').fill('ada');
		await next(h).click();
		await d.getByTestId('form-field-email').fill('a@b.c');
		await save(h).click();
		await expect(current(h)).toContainText('Basics');
		await expect(d.getByText('Code must differ from email', { exact: true })).toBeVisible();
		await expect(d.getByTestId('form-field-code')).toBeFocused();
		await expect(d.locator('li[data-state="error"]')).toHaveCount(1);
		expect(await closed(h)).toEqual([]);
	});

	test('a server-side field error from onsubmit returns to its step', async ({ h }) => {
		await mount(h, { onsubmit: `() => () => ({ fieldErrors: { 'members.0.user': 'Unknown user' } })` });
		const d = dlg(h);
		await d.getByTestId('form-field-name').fill('A');
		await next(h).click();
		await d.getByTestId('form-field-members-0-user').fill('ghost');
		await next(h).click();
		await save(h).click();
		await expect(current(h)).toContainText('Members');
		await expect(d.getByText('Unknown user', { exact: true })).toBeVisible();
		await expect(d.getByTestId('form-field-members-0-user')).toBeFocused();
	});

	test('load disables the form until it settles, and its values show on every step', async ({ h }) => {
		await mount(h, { load: `() => () => new Promise((r) => setTimeout(() => r({ name: 'Loaded', email: 'l@x.y' }), 300))` });
		const d = dlg(h);
		await expect(next(h)).toBeDisabled();
		await expect(d.getByRole('button', { name: /Members/ })).toBeDisabled();
		await expect(d.getByTestId('form-field-name')).toHaveValue('Loaded');
		await expect(next(h)).toBeEnabled();
		await expect(d.getByTestId('form-field-name')).toBeFocused();
		await next(h).click();
		await d.getByTestId('form-field-members-0-user').fill('u');
		await next(h).click();
		await expect(d.getByTestId('form-field-email')).toHaveValue('l@x.y');
	});

	test('imperative dialogs.form() with steps: next, back, validation and the resolved values', async ({ h }) => {
		await mount(h, {}, { mode: 'imperative' });
		const d = dlg(h);
		await expect(current(h)).toContainText('Basics');
		await next(h).click();
		await expect(d.getByText('Name is required', { exact: true })).toBeVisible();
		await d.getByTestId('form-field-name').fill('Zed');
		await next(h).click();
		await expect(current(h)).toContainText('Members');
		await back(h).click();
		await expect(d.getByTestId('form-field-name')).toHaveValue('Zed');
		await next(h).click();
		await d.getByTestId('form-field-members-0-user').fill('ada');
		await next(h).click();
		await save(h).click();
		await expect.poll(async () => (await h.events('result')).length).toBe(1);
		expect((await h.events('result'))[0].args[0]).toMatchObject({ name: 'Zed', slug: 'zed', members: [{ user: 'ada' }] });
	});

	test('custom labels and test id prefixes', async ({ h }) => {
		await mount(h, {}, {}, { nextLabel: 'Continue', backLabel: 'Previous', testid: 'wiz' });
		const d = dlg(h);
		await d.getByTestId('wiz-field-name').fill('A');
		await expect(d.getByTestId('wiz-next')).toHaveText('Continue');
		await d.getByTestId('wiz-next').click();
		await expect(d.getByTestId('wiz-back')).toHaveText('Previous');
		await d.getByTestId('wiz-next').click();
		await d.getByTestId('wiz-field-members-0-user').fill('u');
		await d.getByTestId('wiz-next').click();
		await expect(d.getByTestId('wiz-submit')).toBeVisible();
	});
});
