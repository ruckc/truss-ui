import { test, expect, type Harness } from './fixtures';

// FormDialog `derive`: fields that follow other values until the user edits them (#161).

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

const D = `() => [
	{ name: 'name', type: 'text', label: 'Name' },
	{ name: 'slug', type: 'text', label: 'Slug', derive: (all) => String(all.name).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-') },
	{ name: 'short', type: 'text', label: 'Short', derive: (all) => all.slug.slice(0, 3) }
]`;

test.describe('FormDialog derive', () => {
	test('follows the other value until the user edits it, then is left alone', async ({ h }) => {
		await mount(h, D);
		const d = dlg(h);
		await d.getByTestId('form-field-name').fill('My Project');
		await expect(d.getByTestId('form-field-slug')).toHaveValue('my-project');
		await expect(d.getByTestId('form-field-short')).toHaveValue('my-');
		await expect(d.getByRole('button', { name: /Reset/ })).toHaveCount(0);
		await d.getByTestId('form-field-slug').fill('custom');
		await expect(d.getByTestId('form-field-short')).toHaveValue('cus');
		await d.getByTestId('form-field-name').fill('Other');
		await expect(d.getByTestId('form-field-slug')).toHaveValue('custom');
		await save(h).click();
		await expect.poll(() => closed(h)).toEqual([{ name: 'Other', slug: 'custom', short: 'cus' }]);
	});

	test('reset to derived restores the value and resumes following', async ({ h }) => {
		await mount(h, D);
		const d = dlg(h);
		await d.getByTestId('form-field-name').fill('Alpha');
		await d.getByTestId('form-field-slug').fill('x');
		await expect(d.getByTestId('form-field-slug-reset')).toBeVisible();
		await d.getByRole('button', { name: 'Reset Slug to derived' }).click();
		await expect(d.getByTestId('form-field-slug')).toHaveValue('alpha');
		await expect(d.getByRole('button', { name: 'Reset Slug to derived' })).toHaveCount(0);
		await d.getByTestId('form-field-name').fill('Beta');
		await expect(d.getByTestId('form-field-slug')).toHaveValue('beta');
	});

	test('derives from loaded values; a loaded derived value counts as edited; reopening starts over', async ({ h }) => {
		await gates(h);
		await mount(h, D, { load: `() => () => window.gate('l')` });
		const d = dlg(h);
		await release(h, 'l', { name: 'Loaded Name' });
		await expect(d.getByTestId('form-field-slug')).toHaveValue('loaded-name');
		await d.getByTestId('form-field-name').fill('Next');
		await expect(d.getByTestId('form-field-slug')).toHaveValue('next');
		await d.getByRole('button', { name: 'Cancel' }).click();
	});

	test('a loaded value for the derived field is kept when the source changes', async ({ h }) => {
		await gates(h);
		await mount(h, D, { load: `() => () => window.gate('l')` });
		const d = dlg(h);
		await release(h, 'l', { name: 'A', slug: 'fixed' });
		await expect(d.getByTestId('form-field-slug')).toHaveValue('fixed');
		await d.getByTestId('form-field-name').fill('B');
		await expect(d.getByTestId('form-field-slug')).toHaveValue('fixed');
	});

	test('derives inside rows per row, and from a default', async ({ h }) => {
		await mount(
			h,
			`() => [{ name: 'r', type: 'rows', label: 'Rows', min: 2, fields: [
				{ name: 'title', type: 'text', label: 'Title', default: 'Hello' },
				{ name: 'slug', type: 'text', label: 'Slug', derive: (row) => row.title.toLowerCase() },
				{ name: 'none', type: 'number', label: 'None', derive: () => undefined },
				{ name: 'tags', type: 'tags', label: 'Tags', derive: (row) => [row.title] }
			] }]`
		);
		const d = dlg(h);
		await expect(d.getByTestId('form-field-r-0-slug')).toHaveValue('hello');
		await d.getByTestId('form-field-r-1-title').fill('World');
		await expect(d.getByTestId('form-field-r-1-slug')).toHaveValue('world');
		await expect(d.getByTestId('form-field-r-0-slug')).toHaveValue('hello');
		await d.getByTestId('form-field-r-0-slug').fill('mine');
		await d.getByTestId('form-field-r-0-title').fill('Zed');
		await expect(d.getByTestId('form-field-r-0-slug')).toHaveValue('mine');
		await expect(d.getByTestId('form-field-r-0-slug-reset')).toBeVisible();
		// removing row 1 shifts the touched flag of row 2 down
		await d.getByRole('button', { name: 'Add row' }).click();
		await d.getByTestId('form-field-r-2-slug').fill('third');
		await d.getByRole('button', { name: 'Remove row 1' }).click();
		await expect(d.getByTestId('form-field-r-1-slug')).toHaveValue('third');
		await d.getByTestId('form-field-r-1-title').fill('Q');
		await expect(d.getByTestId('form-field-r-1-slug')).toHaveValue('third');
		await d.getByRole('button', { name: 'Reset Slug to derived' }).click();
		await expect(d.getByTestId('form-field-r-1-slug')).toHaveValue('q');
		await save(h).click();
		await expect.poll(() => closed(h)).toEqual([{ r: [{ title: 'World', slug: 'world', none: null, tags: ['World'] }, { title: 'Q', slug: 'q', none: null, tags: ['Q'] }] }]);
	});

	test('works in dialogs.form()', async ({ h }) => {
		await mount(h, D, {}, { mode: 'imperative' });
		const d = dlg(h);
		await d.getByTestId('form-field-name').fill('Zed Co');
		await expect(d.getByTestId('form-field-slug')).toHaveValue('zed-co');
		await save(h).click();
		await expect.poll(async () => (await h.events('result')).map((e) => e.args[0])).toEqual([{ name: 'Zed Co', slug: 'zed-co', short: 'zed' }]);
	});
});
