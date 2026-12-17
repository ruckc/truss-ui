import { test, expect, type Harness } from './fixtures';
import { FR } from '../src/harness/french';

// #382: SchemaFieldset (the fields of a JSON Schema inline, no dialog) and the exported JsonControl.

const f = (h: Harness, name: string) => h.stage.getByTestId(`schema-field-${name}`);
const err = (h: Harness, text: string | RegExp) => h.stage.locator('[data-error="true"]').filter({ hasText: text });
const changes = async (h: Harness) => (await h.events('change')).map((e) => e.args[0]);
const call = (h: Harness, method: string) => h.page.evaluate((m) => (window as any).__h.call(m), method);
const mount = (h: Harness, props: Record<string, unknown>, bind: string[] = []) => h.mount('SchemaFieldset', {}, { props, bind });
const pick = async (h: Harness, name: string, option: string) => {
	await f(h, name).click();
	await h.page.getByRole('option', { name: option, exact: true }).click();
};

const CONNECTOR = {
	type: 'object', required: ['name', 'kind'],
	properties: {
		name: { type: 'string', title: 'Name', minLength: 3, description: 'Shown in lists' },
		kind: { oneOf: [{ const: 'pg', title: 'PostgreSQL' }, { const: 's3', title: 'Object store' }], title: 'Kind' },
		scopes: { type: 'array', title: 'Scopes', items: { oneOf: [{ const: 'r', title: 'Read' }, { const: 'w', title: 'Write' }] } },
		retries: { type: 'integer', title: 'Retries', minimum: 0, default: 3 },
		target: { anyOf: [{ type: 'string', maxLength: 5 }, { type: 'integer' }, { type: 'object', additionalProperties: true }], title: 'Target' },
		config: { type: 'object', title: 'Connection', properties: { url: { type: 'string', format: 'uri', title: 'URL' }, headers: { type: 'object', title: 'Headers', additionalProperties: { type: 'string' } } } },
		steps: { type: 'array', title: 'Steps', items: { type: 'object', title: 'Step', required: ['op'], properties: { op: { type: 'string', title: 'Operation' } } } }
	}
};

test.describe('SchemaFieldset', () => {
	test('renders the controls inline, with titles of const lists, sections and the first alternative of an anyOf', async ({ h }) => {
		await mount(h, { schema: CONNECTOR, value: { kind: 's3' }, headingLevel: 4, 'data-x': 'y', class: 'mine' });
		await expect(h.stage.getByRole('dialog')).toHaveCount(0);
		await expect(h.stage.locator('form')).toHaveCount(0);
		await expect(h.stage.locator('.sf.mine[data-x="y"]')).toHaveCount(1);
		await expect(f(h, 'kind')).toContainText('Object store');
		await expect(h.stage.getByRole('heading', { name: 'Connection', level: 4 })).toBeVisible();
		await expect(h.stage.locator('[data-field="target"]')).toHaveAttribute('data-type', 'text');
		await expect(h.stage.locator('[data-field="config.headers"] [data-json="textarea"]')).toHaveCount(1);
		await f(h, 'scopes').click();
		await expect(h.page.getByRole('option', { name: 'Write' })).toBeVisible();
		await h.page.keyboard.press('Escape');
		expect(await h.axe()).toEqual([]);
	});

	test('mounting changes nothing; every edit writes the nested value, then calls onchange', async ({ h }) => {
		const value = { name: 'Orders', kind: 'pg', extra: { keep: 1 }, config: null };
		await mount(h, { schema: CONNECTOR });
		await h.set('value', value);
		await expect(f(h, 'name')).toHaveValue('Orders');
		await expect(f(h, 'retries')).toHaveValue('3');
		expect((await h.state()).writes.value ?? 0).toBe(0);
		// `config: null` is not allowed by the schema; the first edit makes it an object
		expect(await h.val('valid')).toBe(false);
		await f(h, 'config.url').fill('https://x.io');
		const first = { name: 'Orders', kind: 'pg', extra: { keep: 1 }, retries: 3, config: { url: 'https://x.io' } };
		await expect.poll(() => h.val('value')).toEqual(first);
		await pick(h, 'kind', 'Object store');
		await f(h, 'config.headers').fill('{"a": "b"}');
		await expect.poll(() => h.val('value')).toEqual({ ...first, kind: 's3', config: { url: 'https://x.io', headers: { a: 'b' } } });
		expect(await h.val('valid')).toBe(true);
		expect((await changes(h)).at(-1)).toEqual(await h.val('value'));
		expect(await changes(h)).toHaveLength(3);
	});

	test('a value set from outside updates the fields that differ, and keeps text that is being typed elsewhere', async ({ h }) => {
		await mount(h, { schema: CONNECTOR });
		await h.set('value', { name: 'Orders', kind: 'pg', steps: [{ op: 'a' }] });
		await f(h, 'config.headers').fill('{"a": ');
		await expect(err(h, /^Invalid JSON/)).toBeVisible();
		await h.set('value', { name: 'Billing', kind: 'pg', target: 7, steps: [{ op: 'a' }] });
		await expect(f(h, 'name')).toHaveValue('Billing');
		// the alternative that fits the value is the one shown
		await expect(h.stage.locator('[data-field="target"]')).toHaveAttribute('data-type', 'number');
		await expect(f(h, 'target')).toHaveValue('7');
		await expect(f(h, 'config.headers')).toHaveValue('{"a": ');
		await expect(err(h, /^Invalid JSON/)).toBeVisible();
		await h.set('value', { name: 'Billing', kind: 'pg', steps: [{ op: 'a' }, { op: 'b' }] });
		await expect(f(h, 'steps-1-op')).toHaveValue('b');
		expect(await changes(h)).toEqual([]);
	});

	test('a field shows its error once the focus has left it, not while it is typed for the first time', async ({ h }) => {
		await mount(h, { schema: CONNECTOR });
		await expect(h.stage.locator('[data-error="true"]')).toHaveCount(0);
		expect(await h.val('valid')).toBe(false);
		await f(h, 'name').fill('ab');
		await expect(h.stage.locator('[data-error="true"]')).toHaveCount(0);
		await f(h, 'name').press('Tab');
		await expect(err(h, 'Must be at least 3 characters')).toBeVisible();
		await expect(f(h, 'name')).toHaveAttribute('aria-invalid', 'true');
		// the others stay quiet
		await expect(err(h, 'Kind is required')).toHaveCount(0);
		await f(h, 'name').fill('abc');
		await expect(err(h, 'Must be at least 3')).toHaveCount(0);
		await f(h, 'name').fill('');
		await expect(err(h, 'Name is required')).toBeVisible();
	});

	test('validate() shows every error, focuses the first, and says whether the value is valid', async ({ h }) => {
		await mount(h, { schema: CONNECTOR, value: { name: 'Orders' } });
		expect(await call(h, 'validate')).toBe(false);
		await expect(err(h, 'Kind is required')).toBeVisible();
		await expect(f(h, 'kind')).toBeFocused();
		await expect(h.stage.getByRole('status').filter({ hasText: '1 error: Kind is required' })).toHaveCount(1);
		await pick(h, 'kind', 'PostgreSQL');
		await expect.poll(() => h.val('valid')).toBe(true);
		await h.set('value', { name: 'Orders', kind: 'pg' });
		const before = (await changes(h)).length;
		expect(await call(h, 'validate')).toBe(true);
		// the defaults on screen are in the value now; that is not an edit
		await expect.poll(() => h.val('value')).toEqual({ name: 'Orders', kind: 'pg', retries: 3 });
		expect(await changes(h)).toHaveLength(before);
	});

	test('text that is not JSON makes it invalid and leaves the value alone', async ({ h }) => {
		await mount(h, { schema: CONNECTOR, value: { name: 'Orders', kind: 'pg', config: { headers: { a: '1' } } } });
		await f(h, 'config.headers').fill('{');
		await expect.poll(() => h.val('valid')).toBe(false);
		expect(await changes(h)).toEqual([]);
		expect(await call(h, 'validate')).toBe(false);
		await expect(f(h, 'config.headers')).toBeFocused();
		await f(h, 'config.headers').fill('');
		await expect.poll(() => h.val('value')).toMatchObject({ name: 'Orders', kind: 'pg' });
		expect(await h.val('valid')).toBe(true);
	});

	test('errors from outside show at once on their fields, until the field is edited', async ({ h }) => {
		await mount(h, { schema: CONNECTOR, value: { name: 'Orders', kind: 'pg', steps: [{ op: 'a' }, { op: 'b' }] }, errors: { 'config.url': 'Host is unreachable', 'steps.1.op': 'Unknown operation', other: 'Nope', '': 'Could not save', name: undefined } }, ['errors']);
		await expect(err(h, 'Host is unreachable')).toBeVisible();
		await expect(f(h, 'steps-1-op')).toHaveAttribute('aria-invalid', 'true');
		await expect(h.stage.getByRole('alert')).toContainText('other: Nope');
		await expect(h.stage.getByRole('alert')).toContainText('Could not save');
		// the value itself is fine
		expect(await h.val('valid')).toBe(true);
		await f(h, 'config.url').fill('https://y.io');
		await expect(err(h, 'Host is unreachable')).toHaveCount(0);
		// an error moves with its row
		await h.stage.getByRole('button', { name: 'Remove step 1' }).click();
		await expect(f(h, 'steps-0-op')).toHaveAttribute('aria-invalid', 'true');
		await h.set('errors', { 'config.url': 'Host is unreachable' });
		await expect(err(h, 'Host is unreachable')).toBeVisible();
		await expect(err(h, 'Unknown operation')).toHaveCount(0);
		await expect(h.stage.getByRole('alert')).toHaveCount(0);
		// trying again clears them
		expect(await call(h, 'validate')).toBe(true);
		await expect(err(h, 'Host is unreachable')).toHaveCount(0);
	});

	const union = {
		type: 'object',
		properties: {
			label: { type: 'string', title: 'Label' },
			target: {
				title: 'Target',
				oneOf: [
					{ type: 'object', required: ['kind', 'url'], properties: { kind: { const: 'pg' }, url: { type: 'string', title: 'URL' } } },
					{ type: 'object', required: ['kind', 'bucket'], properties: { kind: { const: 's3' }, bucket: { type: 'string', title: 'Bucket' }, region: { type: 'string', title: 'Region' } } }
				]
			}
		}
	};

	test('a discriminated union: an incomplete value shows its own alternative and keeps its discriminator', async ({ h }) => {
		await mount(h, { schema: union, value: { label: 'x', target: { kind: 's3', region: 'eu' } } });
		await expect(f(h, 'target.bucket')).toBeVisible();
		await expect(f(h, 'target.url')).toHaveCount(0);
		await f(h, 'label').fill('y');
		await expect.poll(() => h.val('value')).toEqual({ label: 'y', target: { kind: 's3', region: 'eu' } });
		expect(await h.val('valid')).toBe(false);
	});

	test('a discriminated union: emptying a required field and a write by the owner do not switch the alternative', async ({ h }) => {
		await mount(h, { schema: union, value: { label: 'x', target: { kind: 's3', bucket: 'b', region: 'eu' } } });
		await f(h, 'target.bucket').fill('');
		await expect.poll(() => h.val('value')).toEqual({ label: 'x', target: { kind: 's3', region: 'eu' } });
		await h.set('value', { label: 'from the owner', target: { kind: 's3', region: 'eu' } });
		await expect(f(h, 'label')).toHaveValue('from the owner');
		await expect(f(h, 'target.bucket')).toBeVisible();
		await expect(f(h, 'target.url')).toHaveCount(0);
		await f(h, 'target.region').fill('us');
		await expect.poll(() => h.val('value')).toEqual({ label: 'from the owner', target: { kind: 's3', region: 'us' } });
		// another discriminator is another alternative
		await h.set('value', { label: 'x', target: { kind: 'pg' } });
		await expect(f(h, 'target.url')).toBeVisible();
		// and one that none of them has is JSON, with nothing lost
		await h.set('value', { label: 'x', target: { kind: 'gcs', region: 'eu' } });
		await expect(h.stage.locator('[data-field="target"]')).toHaveAttribute('data-type', 'json');
		await f(h, 'label').fill('z');
		await expect.poll(() => h.val('value')).toEqual({ label: 'z', target: { kind: 'gcs', region: 'eu' } });
	});

	test('alternatives without a discriminator: the one being edited stays while the value says nothing else', async ({ h }) => {
		const schema = { type: 'object', properties: { note: { type: 'string' }, to: { anyOf: [{ type: 'object', required: ['url'], properties: { url: { type: 'string' } } }, { type: 'object', required: ['path'], properties: { path: { type: 'string' } } }] } } };
		await mount(h, { schema, value: { to: { path: '/a' } } });
		await f(h, 'to.path').fill('');
		await h.set('value', { note: 'n', to: {} });
		await expect(f(h, 'note')).toHaveValue('n');
		await expect(f(h, 'to.path')).toBeVisible();
		await h.set('value', { to: { url: 'u' } });
		await expect(f(h, 'to.url')).toHaveValue('u');
	});

	test('valid is about the bound value: defaults that only show count once they are in it', async ({ h }) => {
		const schema = { type: 'object', required: ['on'], properties: { on: { type: 'boolean', title: 'On' }, n: { type: 'integer', default: 3 } } };
		await mount(h, { schema, value: {} });
		expect(await h.val('valid')).toBe(false);
		expect(await call(h, 'validate')).toBe(true);
		await expect.poll(() => h.val('value')).toEqual({ on: false, n: 3 });
		expect(await h.val('valid')).toBe(true);
		// an optional default that is not in the value yet does not make it invalid
		await h.set('value', { on: true });
		await expect.poll(() => h.val('valid')).toBe(true);
	});

	test('a problem no field shows is listed below the fields, unless a field explains it', async ({ h }) => {
		const schema = { type: 'object', additionalProperties: false, properties: { a: { type: 'string' }, t: { title: 'T', anyOf: [{ type: 'object', required: ['x'], properties: { x: { type: 'string', title: 'X' } } }, { type: 'boolean' }] } }, required: ['t'] };
		await mount(h, { schema, value: { zzz: 1 } });
		expect(await call(h, 'validate')).toBe(false);
		await expect(h.stage.getByRole('alert')).toHaveText('zzz: Unexpected property');
		await expect(err(h, 'X is required')).toBeVisible();
		await f(h, 't.x').fill('1');
		await expect(err(h, 'X is required')).toHaveCount(0);
	});

	test('rows: adding and removing writes the value; a missing row shows on the group once it is left', async ({ h }) => {
		const schema = { type: 'object', required: ['steps'], properties: { steps: { type: 'array', title: 'Steps', minItems: 1, uniqueItems: true, items: { type: 'object', title: 'Step', properties: { op: { type: 'string', title: 'Operation' } } } }, last: { type: 'string' } } };
		await mount(h, { schema, value: { steps: [{ op: 'a' }] } });
		await h.stage.getByRole('button', { name: 'Add step' }).click();
		await expect(f(h, 'steps-1-op')).toBeFocused();
		await f(h, 'steps-1-op').fill('a');
		await expect.poll(() => h.val('value')).toEqual({ steps: [{ op: 'a' }, { op: 'a' }] });
		await expect(err(h, 'Items must be unique')).toHaveCount(0);
		await f(h, 'last').focus();
		await expect(err(h, 'Items must be unique')).toBeVisible();
		await h.stage.getByRole('button', { name: 'Remove step 2' }).click();
		await expect.poll(() => h.val('value')).toEqual({ steps: [{ op: 'a' }] });
		await expect(err(h, 'Items must be unique')).toHaveCount(0);
	});

	test('another schema starts over; the same content in a new object does not', async ({ h }) => {
		await mount(h, { schema: CONNECTOR }, ['schema']);
		await f(h, 'name').fill('ab');
		await f(h, 'name').blur();
		await expect(err(h, 'Must be at least 3 characters')).toBeVisible();
		await h.set('schema', JSON.parse(JSON.stringify(CONNECTOR)));
		await h.settle();
		await expect(err(h, 'Must be at least 3 characters')).toBeVisible();
		await h.set('schema', { type: 'object', properties: { name: { type: 'string', minLength: 9 } } });
		await expect(h.stage.locator('[data-field]')).toHaveCount(1);
		await expect(f(h, 'name')).toHaveValue('ab');
		await expect(h.stage.locator('[data-error="true"]')).toHaveCount(0);
	});

	test('options, disabled, the injected editor, testid and French labels', async ({ h }) => {
		await h.mount('SchemaFieldset', { editor: true, disabled: true, labels: true, value: 'filled' }, { props: { options: { omit: ['tags'] }, testid: 'conn' } });
		await expect(h.stage.locator('[data-field="tags"]')).toHaveCount(0);
		await expect(h.stage.getByTestId('conn-field-name')).toBeDisabled();
		await expect(h.stage.locator('[data-editor="fake"]')).toBeDisabled();
		await expect(h.stage.getByRole('button', { name: FR.FormDialog.add('step') })).toBeDisabled();
		await h.mount('SchemaFieldset', { labels: true });
		await call(h, 'validate');
		await expect(err(h, FR.FormDialog.required('Name'))).toBeVisible();
	});
});

test.describe('JsonControl', () => {
	const box = (h: Harness) => h.stage.getByRole('textbox', { name: 'Payload' });

	test('parses as you type: the value is the parsed JSON, and keeps its last valid state while the text is broken', async ({ h }) => {
		await h.mount('JsonControl', { value: 'object', hint: true, required: true }, { props: { placeholder: '{}', testid: 'payload' } });
		await expect(box(h)).toHaveValue('{\n  "a": 1\n}');
		await expect(h.stage.getByTestId('payload')).toHaveAttribute('aria-required', 'true');
		await box(h).fill('[1, 2');
		await expect(err(h, /^Invalid JSON/)).toBeVisible();
		await box(h).fill('[1, 2,');
		expect(await h.val('value')).toEqual({ a: 1 });
		await box(h).fill('[1, 2]');
		await expect(err(h, /^Invalid JSON/)).toHaveCount(0);
		expect(await h.val('value')).toEqual([1, 2]);
		await box(h).fill(' ');
		expect(await h.val('value')).toBeUndefined();
		expect(await changes(h)).toEqual([[1, 2], 'undefined']); // how the harness records an undefined argument
		const parse = (await h.events('parseerror')).map((e) => e.args[0]);
		expect(parse.at(0)).toMatch(/^Invalid JSON/);
		expect(parse.at(-1)).toBe('undefined');
		await box(h).fill('{');
		await h.set('value', { b: 2 });
		await expect(box(h)).toHaveValue('{\n  "b": 2\n}');
		await expect(err(h, /^Invalid JSON/)).toHaveCount(0);
	});

	test('a code editor can take its place, described by the hint and the error', async ({ h }) => {
		await h.mount('JsonControl', { editor: true, hint: true, error: true }, { props: { schema: { type: 'object' }, id: 'pay-load' } });
		const ed = h.stage.locator('[data-editor="fake"]');
		await expect(ed).toHaveAttribute('data-schema', 'yes');
		await expect(ed).toHaveAccessibleName('Payload');
		await expect(ed).toHaveAccessibleDescription('Raw JSON Rejected');
		await ed.fill('{"x": 1}');
		expect(await h.val('value')).toEqual({ x: 1 });
		await h.mount('JsonControl', { editor: true, label: false, labels: true });
		await h.stage.locator('[data-editor="fake"]').fill('{');
		await expect(err(h, /^JSON invalide/)).toBeVisible();
	});
});
