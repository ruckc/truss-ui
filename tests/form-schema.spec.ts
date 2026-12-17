import type { Locator } from '@playwright/test';
import { test, expect, type Harness } from './fixtures';

// SchemaForm: a form generated from a JSON Schema (#229).

const PROPOSAL = {
	type: 'object',
	required: ['name', 'kind', 'config'],
	properties: {
		name: { type: 'string', title: 'Name', description: 'Shown in the sources list', minLength: 3 },
		kind: { enum: ['postgres', 's3', 'http'], title: 'Kind' },
		enabled: { type: 'boolean', title: 'Enabled', default: true },
		retries: { type: 'integer', minimum: 0, maximum: 5 },
		scopes: { type: 'array', title: 'Scopes', items: { enum: ['read', 'write'] } },
		labels: { type: 'array', title: 'Labels', items: { type: 'string' } },
		config: {
			type: 'object', title: 'Connection', required: ['url'],
			properties: { url: { type: 'string', format: 'uri', title: 'URL' }, headers: { type: 'object', title: 'Headers', additionalProperties: { type: 'string' } } }
		},
		steps: {
			type: 'array', title: 'Steps', items: { title: 'Step', type: 'object', required: ['op'], properties: { op: { enum: ['copy', 'sql'], title: 'Operation' }, sql: { type: 'string', title: 'SQL' } } }
		}
	}
};

const mount = (h: Harness, props: Record<string, unknown>) => h.mount('SchemaForm', {}, { props });
const dlg = (h: Harness) => h.stage.getByRole('dialog', { name: 'Review proposal' });
const submitted = async (h: Harness) => (await h.events('submit')).map((e) => e.args[0]);
const closed = async (h: Harness) => (await h.events('close')).map((e) => e.args[0]);
const record = `(ev) => (v) => ev('submit', v)`;
const msg = (d: Locator, text: string | RegExp) => d.locator('[data-error="true"]').filter({ hasText: text });
const mountWith = (h: Harness, props: Record<string, unknown>) => h.mount('SchemaForm', {}, { props, fns: { onsubmit: record } });
const pickOption = async (h: Harness, trigger: string, option: string) => {
	await dlg(h).getByTestId(trigger).click();
	await h.page.getByRole('option', { name: option, exact: true }).click();
};
const t = (name: string) => `sf-field-${name}`;

test.describe('SchemaForm', () => {
	test('renders each schema construct as a labelled control, with sections for nested objects', async ({ h }) => {
		await mountWith(h, { schema: PROPOSAL });
		const d = dlg(h);
		await expect(d.getByTestId(t('name'))).toBeVisible();
		await expect(d.getByText('Shown in the sources list')).toBeVisible();
		await expect(d.getByTestId(t('kind'))).toBeVisible();
		await expect(d.getByRole('switch', { name: 'Enabled' })).toBeChecked();
		await expect(d.getByTestId(t('retries'))).toBeVisible();
		await expect(d.getByTestId(t('scopes'))).toBeVisible();
		await expect(d.getByTestId(t('labels'))).toBeVisible();
		await expect(d.getByRole('heading', { name: 'Connection' })).toBeVisible();
		await expect(d.getByTestId(t('config.url'))).toBeVisible();
		await expect(d.getByTestId(t('config.headers'))).toBeVisible();
		await expect(d.getByRole('button', { name: 'Add step' })).toBeVisible();
		expect(await h.audit()).toEqual([]);
	});

	test('submits a nested value: unset optional keys are omitted, rows and the JSON fallback included', async ({ h }) => {
		await mountWith(h, { schema: PROPOSAL, editor: true });
		const d = dlg(h);
		await d.getByTestId(t('name')).fill('Orders DB');
		await pickOption(h, t('kind'), 'postgres');
		await d.getByTestId(t('config.url')).fill('postgres://db/orders');
		await d.getByTestId(t('config.headers')).fill('{"x-team": "data"}');
		await d.getByRole('button', { name: 'Add step' }).click();
		await pickOption(h, 'sf-field-steps-0-op', 'sql');
		await d.getByTestId('sf-field-steps-0-sql').fill('select 1');
		await d.getByTestId('sf-submit').click();
		await expect.poll(() => submitted(h)).toEqual([{
			name: 'Orders DB', kind: 'postgres', enabled: true,
			config: { url: 'postgres://db/orders', headers: { 'x-team': 'data' } },
			steps: [{ op: 'sql', sql: 'select 1' }]
		}]);
		await expect.poll(() => closed(h)).toHaveLength(1);
	});

	test('the value fills the form, null stays null, keys the schema does not know are kept', async ({ h }) => {
		const schema = { type: 'object', properties: { a: { type: 'string' }, b: { anyOf: [{ type: 'string' }, { type: 'null' }] }, c: { type: 'string' }, n: { type: 'number' } } };
		await mountWith(h, { schema, value: { a: 'one', b: null, c: 'drop me', extra: { keep: true }, n: 4 } });
		const d = dlg(h);
		await expect(d.getByTestId(t('a'))).toHaveValue('one');
		await expect(d.getByTestId(t('n'))).toHaveValue('4');
		await d.getByTestId(t('c')).fill('');
		await d.getByTestId(t('n')).fill('');
		await d.getByTestId('sf-submit').click();
		await expect.poll(() => submitted(h)).toEqual([{ a: 'one', b: null, extra: { keep: true } }]);
	});

	test('validation: required, per-field schema constraints and the whole value, shown on their fields', async ({ h }) => {
		await mountWith(h, { schema: PROPOSAL });
		const d = dlg(h);
		await d.getByTestId('sf-submit').click();
		await expect(msg(d, 'Name is required')).toBeVisible();
		await expect(msg(d, 'Kind is required')).toBeVisible();
		await expect(msg(d, 'URL is required')).toBeVisible();
		expect(await submitted(h)).toEqual([]);
		await d.getByTestId(t('name')).fill('ab');
		await pickOption(h, t('kind'), 's3');
		await d.getByTestId(t('config.url')).fill('not a uri');
		await d.getByTestId('sf-submit').click();
		await expect(msg(d, 'Must be at least 3 characters')).toBeVisible();
		await expect(msg(d, 'Must be a URI')).toBeVisible();
		await expect(d.getByTestId(t('name'))).toHaveAttribute('aria-invalid', 'true');
		expect(await submitted(h)).toEqual([]);
	});

	test('a schema problem in a row maps to the row field, and one no field shows becomes the form error', async ({ h }) => {
		const schema = {
			type: 'object',
			properties: { steps: { type: 'array', maxItems: 1, items: { type: 'object', properties: { n: { type: 'string', pattern: '^[a-z]+$' } } } }, a: { type: 'string' } },
			additionalProperties: false
		};
		await mountWith(h, { schema, value: { steps: [{ n: 'OK?' }], zzz: 1 } });
		const d = dlg(h);
		await d.getByTestId('sf-submit').click();
		await expect(msg(d, 'Does not match the required format')).toBeVisible();
		await expect(d.getByRole('alert')).toContainText('zzz: Unexpected property');
		expect(await submitted(h)).toEqual([]);
	});

	test('integers, number steps and a required switch accept their natural values', async ({ h }) => {
		const schema = { type: 'object', required: ['on', 'n'], properties: { on: { type: 'boolean' }, n: { type: 'number', multipleOf: 0.5 } } };
		await mountWith(h, { schema });
		const d = dlg(h);
		await d.getByTestId(t('n')).fill('1.3');
		await d.getByTestId('sf-submit').click();
		await expect(msg(d, 'Must be a multiple of 0.5')).toBeVisible();
		await d.getByTestId(t('n')).fill('1.5');
		await d.getByTestId('sf-submit').click();
		await expect.poll(() => submitted(h)).toEqual([{ on: false, n: 1.5 }]);
	});

	test('a server error by path lands on its field', async ({ h }) => {
		await h.mount('SchemaForm', {}, { props: { schema: PROPOSAL, value: { name: 'Orders', kind: 'http', config: { url: 'http://x.io' } } }, fns: { onsubmit: `() => () => ({ fieldErrors: { 'config.url': 'Host is unreachable' } })` } });
		await dlg(h).getByTestId('sf-submit').click();
		await expect(msg(dlg(h), 'Host is unreachable')).toBeVisible();
	});

	test('a key with a dot and a nested path that reads the same are two fields, each with its own error (#392)', async ({ h }) => {
		const schema = { type: 'object', properties: { 'host.max': { type: 'integer', title: 'Dotted' }, host: { type: 'object', title: 'Host', properties: { max: { type: 'integer', title: 'Nested' } } } }, additionalProperties: false };
		await h.mount('SchemaForm', {}, { props: { schema, value: { 'host.max': 1, host: { max: 2 } } }, fns: { onsubmit: `(ev) => (v) => { ev('submit', v); return { fieldErrors: { 'host\\\\.max': 'Too many pages' } }; }` } });
		const d = dlg(h);
		await expect(d.getByLabel('Dotted')).toHaveValue('1');
		await expect(d.getByLabel('Nested')).toHaveValue('2');
		await d.getByLabel('Nested').fill('3');
		await d.getByTestId('sf-submit').click();
		await expect.poll(() => submitted(h)).toEqual([{ 'host.max': 1, host: { max: 3 } }]);
		await expect(d.getByLabel('Dotted')).toHaveAttribute('aria-invalid', 'true');
		await expect(d.getByLabel('Nested')).not.toHaveAttribute('aria-invalid', 'true');
	});

	test.describe('JSON fallback', () => {
		const schema = { type: 'object', required: ['payload'], properties: { payload: { anyOf: [{ type: 'string' }, { type: 'object' }], title: 'Payload', description: 'Raw tool payload' }, note: { type: 'string' } } };

		test('desktop with an injected editor: the editor renders, edits parse, invalid JSON blocks the submit with an inline error', async ({ h }) => {
			await mountWith(h, { schema, value: { payload: { a: 1 } }, editor: true });
			const d = dlg(h);
			const ed = d.locator('[data-editor="fake"]');
			await expect(ed).toHaveCount(1);
			await expect(d.getByText('Raw tool payload')).toBeVisible();
			await expect(ed).toHaveValue('{\n  "a": 1\n}');
			await expect(d.locator('[data-json="textarea"]')).toHaveCount(0);
			await ed.fill('{"a": ');
			await expect(msg(d, /^Invalid JSON/)).toBeVisible();
			await expect(ed).toHaveAttribute('aria-invalid', 'true');
			await d.getByTestId('sf-submit').click();
			expect(await submitted(h)).toEqual([]);
			await expect(msg(d, /^Invalid JSON/)).toBeVisible();
			await ed.fill('{"a": 2, "b": [true]}');
			await expect(msg(d, /^Invalid JSON/)).toHaveCount(0);
			await d.getByTestId('sf-submit').click();
			await expect.poll(() => submitted(h)).toEqual([{ payload: { a: 2, b: [true] } }]);
		});

		test('without an editor: a monospace textarea, and an empty required one is an error', async ({ h }) => {
			await mountWith(h, { schema, value: { payload: 'hello' } });
			const d = dlg(h);
			const ta = d.locator('[data-json="textarea"] textarea');
			await expect(ta).toHaveClass(/mono/);
			await expect(ta).toHaveValue('"hello"');
			await ta.fill('');
			await d.getByTestId('sf-submit').click();
			await expect(msg(d, 'Payload is required')).toBeVisible();
			await ta.fill('[1, 2');
			await expect(msg(d, /^Invalid JSON/)).toBeVisible();
			await ta.fill('"back"');
			await d.getByTestId('sf-submit').click();
			await expect.poll(() => submitted(h)).toEqual([{ payload: 'back' }]);
		});

		test('on a phone the textarea is used even when an editor is injected', async ({ h }) => {
			await h.page.setViewportSize({ width: 390, height: 800 });
			try {
				await mountWith(h, { schema, value: { payload: { a: 1 } }, editor: true });
				await expect.poll(() => h.page.evaluate(() => matchMedia('(max-width: 640px)').matches)).toBe(true);
				const d = h.page.getByRole('dialog', { name: 'Review proposal' });
				await expect(d.locator('[data-json="textarea"] textarea')).toBeVisible();
				await expect(d.locator('[data-editor="fake"]')).toHaveCount(0);
				await d.locator('[data-json="textarea"] textarea').fill('{"phone": true}');
				await d.getByTestId('sf-submit').click();
				await expect.poll(() => submitted(h)).toEqual([{ payload: { phone: true } }]);
			} finally {
				await h.page.setViewportSize({ width: 1100, height: 900 });
			}
		});
	});

	test('cancelling reports null, and reopening resets the JSON text and clears its parse error', async ({ h }) => {
		await mountWith(h, { schema: { type: 'object', properties: { payload: { type: 'object', additionalProperties: true } } }, value: { payload: { a: 1 } } });
		const d = dlg(h);
		const ta = d.locator('[data-json="textarea"] textarea');
		await ta.fill('{oops');
		await expect(msg(d, /^Invalid JSON/)).toBeVisible();
		await d.getByTestId('sf-cancel').click();
		await expect.poll(() => closed(h)).toEqual([null]);
		await h.stage.getByRole('button', { name: 'Reopen' }).click();
		await expect(ta).toHaveValue('{\n  "a": 1\n}');
		await expect(msg(d, /^Invalid JSON/)).toHaveCount(0);
		await ta.fill('');
		await d.getByTestId('sf-submit').click();
		await expect.poll(() => submitted(h)).toEqual([{}]);
	});

	test('a problem on the root value (a schema with only an alternatives rule) becomes the form error', async ({ h }) => {
		await mountWith(h, { schema: { type: 'object', anyOf: [{ required: ['a'] }], properties: { a: { type: 'string' } } }, value: {} });
		const d = dlg(h);
		await expect(d.locator('[data-field="value"][data-type="json"]')).toBeVisible();
		await d.getByTestId('sf-submit').click();
		await expect(d.getByRole('alert')).toHaveText('Does not match any allowed shape');
		expect(await submitted(h)).toEqual([]);
	});

	test('a json field of a plain FormDialog follows values that load() provides', async ({ h }) => {
		await h.mount('FormDialog', { mode: 'declarative', theme: 'light', density: 'default', description: false, required: false, hint: false, withCustom: false, size: 'md' }, {
			fns: {
				fields: `() => [{ name: 'j', type: 'json', label: 'Doc', default: { a: 1 }, placeholder: '{}' }]`,
				load: `() => () => Promise.resolve({ j: { b: 2 } })`
			}
		});
		const ta = h.stage.getByRole('dialog').locator('[data-json="textarea"] textarea');
		await expect(ta).toHaveValue('{\n  "b": 2\n}');
	});

	test('rows: add, remove, and a required sub-field', async ({ h }) => {
		await mountWith(h, { schema: PROPOSAL, value: { name: 'Orders', kind: 'http', config: { url: 'http://x.io' }, steps: [{ op: 'copy' }, { op: 'sql', sql: 'x' }] } });
		const d = dlg(h);
		await expect(d.getByRole('group', { name: 'step 2' })).toBeVisible();
		await d.getByRole('button', { name: 'Remove step 1' }).click();
		await d.getByRole('button', { name: 'Add step' }).click();
		await d.getByTestId('sf-submit').click();
		await expect(msg(d, 'Operation is required')).toBeVisible();
		await pickOption(h, 'sf-field-steps-1-op', 'copy');
		await d.getByTestId('sf-submit').click();
		await expect.poll(() => submitted(h)).toEqual([{ name: 'Orders', kind: 'http', enabled: true, config: { url: 'http://x.io' }, steps: [{ op: 'sql', sql: 'x' }, { op: 'copy' }] }]);
	});

	test('tags and multiselect return arrays; an untouched optional array stays out', async ({ h }) => {
		await mountWith(h, { schema: PROPOSAL, value: { name: 'Orders', kind: 'http', config: { url: 'http://x.io' } } });
		const d = dlg(h);
		await d.getByTestId(t('labels')).fill('prod');
		await d.getByTestId(t('labels')).press('Enter');
		await d.getByTestId(t('scopes')).click();
		await h.page.getByRole('option', { name: 'write' }).click();
		await h.page.keyboard.press('Escape');
		await d.getByTestId('sf-submit').click();
		await expect.poll(() => submitted(h)).toEqual([{ name: 'Orders', kind: 'http', enabled: true, config: { url: 'http://x.io' }, labels: ['prod'], scopes: ['write'] }]);
	});
});
