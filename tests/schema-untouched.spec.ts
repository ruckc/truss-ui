import { test, expect, type Harness } from './fixtures';

// Editing one field of a schema form, or only checking it, leaves every value the user did not touch exactly as it was: what a control can only show in
// part (the seconds of a date-time), what the schema does not allow, and what belongs to another row.

const SCHEMA = {
	type: 'object',
	properties: {
		note: { type: 'string', title: 'Note' },
		at: { type: 'string', format: 'date-time', title: 'At' },
		kind: { enum: ['a', 'b'], title: 'Kind' },
		count: { type: 'integer', title: 'Count', default: 3 },
		ratio: { type: 'number', title: 'Ratio', maximum: 10 },
		on: { type: 'boolean', title: 'On' },
		maybe: { type: ['boolean', 'null'], title: 'Maybe' },
		limit: { type: ['integer', 'null'], title: 'Limit', default: 5 },
		scopes: { type: 'array', title: 'Scopes', items: { enum: ['r', 'w'] } },
		tags: { type: 'array', title: 'Tags', items: { type: 'string' } },
		blank: { type: 'string' },
		auth: { type: ['object', 'null'], title: 'Auth', properties: { user: { type: 'string', default: 'root' }, tls: { type: 'boolean' } }, required: ['tls'] },
		steps: { type: 'array', title: 'Steps', items: { type: 'object', title: 'Step', properties: { op: { type: 'string', title: 'Operation' }, at: { type: 'string', format: 'date-time' }, kind: { enum: ['a', 'b'] }, n: { type: ['integer', 'null'], default: 1 } } } }
	}
};
const VALID = {
	note: 'x', at: '2026-03-10T12:30:45Z', kind: 'a', count: 7, ratio: 2.5, on: false, maybe: null, limit: null, scopes: ['w'], tags: [], blank: '', auth: null, extra: { deep: [1] },
	steps: [{ op: 'a', at: '2026-01-01 08:00:00+02:00', kind: 'b', n: null, id: 1 }]
};
const ILLEGAL = { ...VALID, kind: 'gone', count: '7', on: 'yes', scopes: ['r', 'gone'], ratio: 500, tags: ['q', 3], auth: 'none', steps: [{ op: 'a', kind: 'gone', n: null, id: 1 }] };

const run = <T>(h: Harness, body: string, arg?: unknown): Promise<T> =>
	h.page.evaluate(([src, a]) => new Function('s', 'arg', `return (${src})(s, arg)`)((window as any).__h.lib.schema, a), [`(s, arg) => { ${body} }`, arg] as const) as Promise<T>;
const f = (h: Harness, name: string) => h.stage.getByTestId(`schema-field-${name}`);
const err = (h: Harness, name: string) => h.stage.locator(`[data-field="${name}"] [data-error="true"]`);
const mount = (h: Harness, schema: unknown, value: unknown) => h.mount('SchemaFieldset', {}, { props: { schema, value } });
const validate = (h: Harness) => h.page.evaluate(() => (window as any).__h.call('validate'));
const openForm = async (h: Harness, schema: unknown, value: unknown) => {
	await h.mount('SchemaForm', {}, { props: { schema, value }, fns: { onsubmit: `(ev) => (v) => ev('submit', v)` } });
	return h.stage.getByRole('dialog');
};
const submitted = async (h: Harness) => (await h.events('submit')).map((e) => e.args[0]);

test.describe('values the user did not touch', () => {
	for (const [name, value] of [['a valid value', VALID], ['a value the schema does not allow', ILLEGAL]] as const) {
		test(`SchemaFieldset: an edit of one field keeps the rest of ${name}, and so does tabbing through`, async ({ h }) => {
			await mount(h, SCHEMA, value);
			await f(h, 'note').fill('edited');
			await expect.poll(() => h.val('value')).toEqual({ ...value, note: 'edited' });
			for (let i = 0; i < 40; i++) await h.page.keyboard.press('Tab');
			await h.settle();
			expect(await h.val('value')).toEqual({ ...value, note: 'edited' });
			await validate(h);
			expect(await h.val('value')).toEqual({ ...value, note: 'edited' });
		});
	}

	test('SchemaFieldset: what the schema does not allow is an error on its field, and can be corrected', async ({ h }) => {
		await mount(h, SCHEMA, ILLEGAL);
		expect(await h.val('valid')).toBe(false);
		expect(await validate(h)).toBe(false);
		for (const name of ['kind', 'count', 'on', 'scopes', 'ratio', 'tags', 'auth', 'steps.0.kind']) await expect(err(h, name), name).not.toHaveCount(0);
		// a value its control cannot hold is JSON text, so it can be seen
		await expect(f(h, 'count')).toHaveValue('"7"');
		await f(h, 'count').fill('7');
		await expect(err(h, 'count')).toHaveCount(0);
		await f(h, 'on').fill('');
		await f(h, 'kind').click();
		await h.page.getByRole('option', { name: 'b', exact: true }).click();
		await expect(err(h, 'kind')).toHaveCount(0);
		// an unknown choice can be taken out, the others stay
		await h.stage.locator('[data-field="scopes"]').getByRole('button', { name: /remove gone/i }).click();
		const { on: _on, ...rest } = ILLEGAL;
		await expect.poll(() => h.val('value')).toEqual({ ...rest, count: 7, kind: 'b', scopes: ['r'] });
	});

	test('SchemaFieldset: a touched value is written, also back to what a blank control shows', async ({ h }) => {
		await mount(h, SCHEMA, VALID);
		await f(h, 'maybe').click();
		await expect.poll(async () => (await h.val('value')).maybe).toBe(true);
		await f(h, 'maybe').click();
		await expect.poll(async () => (await h.val('value')).maybe).toBe(false);
		await f(h, 'auth.user').fill('me');
		await expect.poll(async () => (await h.val('value')).auth).toEqual({ user: 'me', tls: false });
		await f(h, 'limit').fill('4');
		await f(h, 'limit').blur();
		await expect.poll(async () => (await h.val('value')).limit).toBe(4);
	});

	test('SchemaForm: submitting keeps what was not touched, and reports what is not allowed', async ({ h }) => {
		let d = await openForm(h, SCHEMA, VALID);
		await d.getByTestId('sf-field-note').fill('edited');
		await d.getByTestId('sf-submit').click();
		await expect.poll(() => submitted(h)).toEqual([{ ...VALID, note: 'edited' }]);
		// the fields' own checks come first, then the one of the whole value
		for (const [value, names] of [[ILLEGAL, ['kind', 'scopes', 'ratio']], [{ ...VALID, count: '7', tags: ['q', 3] }, ['count', 'tags']]] as const) {
			d = await openForm(h, SCHEMA, value);
			await d.getByTestId('sf-submit').click();
			for (const name of names) await expect(d.locator(`[data-field="${name}"] [data-error="true"]`), name).not.toHaveCount(0);
			expect(await submitted(h)).toEqual([]);
		}
	});

	test('rows: each row keeps its own keys when another one is removed, and a new one gets none', async ({ h }) => {
		const rows = { type: 'object', properties: { steps: SCHEMA.properties.steps, note: { type: 'string' } } };
		const steps = [{ op: 'a', id: 1 }, { op: 'b', id: 2 }, { op: 'c', id: 3 }].map((s) => ({ ...s, n: null }));
		await mount(h, rows, { steps });
		await h.stage.getByRole('button', { name: 'Remove step 1' }).click();
		await expect.poll(() => h.val('value')).toEqual({ steps: [steps[1], steps[2]] });
		await f(h, 'steps-0-op').fill('B');
		await h.stage.getByRole('button', { name: 'Add step' }).click();
		await f(h, 'steps-2-op').fill('a');
		await expect.poll(() => h.val('value')).toEqual({ steps: [{ ...steps[1], op: 'B' }, steps[2], { op: 'a', n: 1 }] });
		// the owner writes the same rows back with more in them: the rows on screen belong to those now
		const back = [{ op: 'B', id: 2, n: null, seen: true }, { op: 'c', id: 3, n: null }, { op: 'a', n: 1, id: 4 }];
		await h.set('value', { steps: back });
		await h.settle();
		await validate(h);
		expect(await h.val('value')).toEqual({ steps: back });
		await f(h, 'note').fill('x');
		await expect.poll(() => h.val('value')).toEqual({ note: 'x', steps: back });
		// all gone, then a new one
		for (let i = 0; i < 3; i++) await h.stage.getByRole('button', { name: 'Remove step 1' }).click();
		await h.stage.getByRole('button', { name: 'Add step' }).click();
		await f(h, 'steps-0-op').fill('B');
		await expect.poll(() => h.val('value')).toEqual({ note: 'x', steps: [{ op: 'B', n: 1 }] });
	});

	test('SchemaForm rows: a removed row does not hand its keys to the next one', async ({ h }) => {
		const d = await openForm(h, { type: 'object', properties: { steps: SCHEMA.properties.steps } }, { steps: [{ op: 'a', n: 1, id: 1 }, { op: 'b', n: 1, id: 2 }] });
		await d.getByRole('button', { name: 'Remove step 1' }).click();
		await d.getByTestId('sf-submit').click();
		await expect.poll(() => submitted(h)).toEqual([{ steps: [{ op: 'b', n: 1, id: 2 }] }]);
	});

	test('toValue: plain flat values', async ({ h }) => {
		const out = await run<any>(h, `
			const sf = s.schemaToFields(arg.schema, { value: arg.value });
			const flat = sf.toFlat(arg.value);
			const rows = s.schemaToFields({ type: 'array', items: { type: 'object', properties: { op: { type: 'string' } } } });
			const orig = [{ op: 'a', id: 1 }, { op: 'b', id: 2 }];
			return {
				round: sf.toValue(flat, arg.value), types: Object.fromEntries(sf.fields.map((f) => [f.name, f.type])),
				// fields built without the value: an untouched blank control stands for what it cannot show
				bare: s.schemaToFields({ type: 'object', properties: { n: { type: 'integer' } } }).toValue({ n: null }, { n: '7' }),
				// rows without a trace of where they came from (copied as JSON): matched by content, then by place
				removed: rows.toValue({ value: [{ op: 'b' }] }, orig), edited: rows.toValue({ value: [{ op: 'A' }, { op: 'b' }, { op: 'c' }] }, orig),
				swapped: rows.toValue({ value: rows.toFlat(orig).value.reverse().map((r) => Object.assign(r, { op: r.op + '!' })) }, orig),
				// rows that are not all objects cannot be shown as rows: JSON text, nothing filtered out
				junk: s.schemaToFields({ type: 'array', items: { type: 'object', properties: { op: { type: 'string' } } } }, { value: [{ op: 'a' }, 'junk'] }).fields.map((f) => [f.type, f.default]),
				messages: sf.fields.filter((f) => f.validate).map((f) => [f.name, f.validate(flat[f.name], flat) ?? null]).filter((m) => m[1])
			};`, { schema: SCHEMA, value: ILLEGAL });
		expect(out.round).toEqual(ILLEGAL);
		expect(out.types).toMatchObject({ kind: 'select', count: 'json', on: 'json', scopes: 'multiselect', ratio: 'number', tags: 'json', auth: 'json', steps: 'rows' });
		expect(out.bare).toEqual({ n: '7' });
		expect(out.removed).toEqual([{ op: 'b', id: 2 }]);
		expect(out.edited).toEqual([{ op: 'A', id: 1 }, { op: 'b', id: 2 }, { op: 'c' }]);
		expect(out.swapped).toEqual([{ op: 'b!', id: 2 }, { op: 'a!', id: 1 }]);
		expect(out.junk).toEqual([['json', [{ op: 'a' }, 'junk']]]);
		expect(out.messages).toEqual([['kind', 'Must be one of the allowed values'], ['ratio', 'Must be at most 10'], ['scopes', 'Must be one of the allowed values']]);
	});
});

const LIST = { type: 'array', title: 'Steps', items: { type: 'object', title: 'Step', properties: { op: { type: 'string', title: 'Operation' } } } };

test.describe('rows and their own keys', () => {
	test('SchemaForm: onclose gets the submitted value, also when onsubmit already took it over', async ({ h }) => {
		// the owner binds `value` to what it saved, which is what `onsubmit={(v) => (value = v)}` does
		await h.mount('SchemaForm', {}, {
			props: { schema: LIST, value: [{ op: 'a', id: 1 }, { op: 'b', id: 2 }] }, bind: ['value'],
			fns: { onsubmit: `(ev) => (v) => { ev('submit', v); window.__h.set('value', v); }`, onclose: `(ev) => (v) => ev('close', v)` }
		});
		const d = h.stage.getByRole('dialog');
		await d.getByRole('button', { name: 'Remove step 1' }).click();
		await d.getByTestId('sf-submit').click();
		await expect.poll(async () => (await h.events()).filter((e) => e.name === 'submit' || e.name === 'close').map((e) => [e.name, e.args[0]])).toEqual([['submit', [{ op: 'b', id: 2 }]], ['close', [{ op: 'b', id: 2 }]]]);
	});

	test('toValue: a row never gets the keys of another one', async ({ h }) => {
		const out = await run<any>(h, `
			const orig = [{ op: 'a', id: 1 }, { op: 'b', id: 2 }, { op: 'c', id: 3 }];
			const sf = s.schemaToFields(arg.schema, { value: orig });
			const of = (rows, was) => sf.toValue({ value: rows }, was);
			const fresh = () => sf.toFlat(orig).value;
			const twins = [{ op: 'x', id: 1 }, { op: 'x', id: 2 }];
			const rest = fresh().slice(1);
			const saved = of(rest, orig);
			const before = JSON.stringify(orig);
			saved[0].id = 'changed';
			const untied = JSON.stringify(orig) === before;
			saved[0].id = 2;
			return {
				saved, again: of(rest, saved), untied,
				spread: of(fresh().map((r) => ({ ...r })), orig),
				spreadEdit: of(fresh().map((r) => (r.op === 'b' ? { ...r, op: 'B' } : r)), orig),
				spreadFewer: of(fresh().slice(1).map((r) => ({ ...r })), orig),
				// nothing says which row this was
				lost: of([{ op: 'B' }, { op: 'c' }], orig),
				appended: of([...fresh(), { op: 'a' }], orig),
				replaced: of([...fresh().slice(1), { op: 'z' }], orig),
				twin: of([{ op: 'x' }], twins), twinMarked: of(sf.toFlat(twins).value.slice(1), twins), twinsAll: of([{ op: 'x' }, { op: 'x' }], twins),
				none: of(fresh(), undefined)
			};`, { schema: LIST });
		expect(out).toEqual({
			saved: [{ op: 'b', id: 2 }, { op: 'c', id: 3 }], again: [{ op: 'b', id: 2 }, { op: 'c', id: 3 }], untied: true,
			spread: [{ op: 'a', id: 1 }, { op: 'b', id: 2 }, { op: 'c', id: 3 }],
			spreadEdit: [{ op: 'a', id: 1 }, { op: 'B', id: 2 }, { op: 'c', id: 3 }],
			spreadFewer: [{ op: 'b', id: 2 }, { op: 'c', id: 3 }],
			lost: [{ op: 'B' }, { op: 'c', id: 3 }],
			appended: [{ op: 'a', id: 1 }, { op: 'b', id: 2 }, { op: 'c', id: 3 }, { op: 'a' }],
			replaced: [{ op: 'b', id: 2 }, { op: 'c', id: 3 }, { op: 'z' }],
			twin: [{ op: 'x' }], twinMarked: [{ op: 'x', id: 2 }], twinsAll: [{ op: 'x', id: 1 }, { op: 'x', id: 2 }],
			none: [{ op: 'a' }, { op: 'b' }, { op: 'c' }]
		});
	});
});

test.describe('a control stays while its value is corrected', () => {
	test('a JSON field is still one after the owner writes the value back', async ({ h }) => {
		const schema = {
			type: 'object',
			properties: {
				num: { type: 'number', title: 'Num' }, cfg: { type: 'object', title: 'Cfg', properties: { a: { type: 'string' } } }, any: { anyOf: [{ type: 'object', title: 'O', properties: { z: { type: 'string' } } }, { type: 'number' }] },
				steps: { type: 'array', items: { type: 'object', properties: { n: { type: 'integer' } } } }
			}
		};
		await h.mount('SchemaFieldset', {}, { props: { schema, value: { num: '7', cfg: 'x', any: true, steps: [{ n: '7' }], rev: 0 } }, bind: ['schema'] });
		for (const [name, typed, key, value] of [['num', '1', 'num', 125], ['cfg', '{}', 'cfg', { }], ['any', '1', 'any', 125], ['steps.0.n', '1', 'steps', [{ n: 125 }]]] as const) {
			const box = h.stage.locator(`[data-field="${name}"] textarea`);
			await box.fill(typed);
			const now = await h.val('value');
			await h.set('value', { ...now, rev: now.rev + 1 });
			await h.settle();
			await expect(box, name).toBeFocused();
			if (typed === '1') await h.page.keyboard.type('25');
			await expect.poll(async () => (await h.val('value'))[key], name).toEqual(value);
		}
		// another schema starts over
		await h.set('schema', { ...schema, title: 'New' });
		await expect(h.stage.locator('[data-field="num"]')).toHaveAttribute('data-type', 'number');
		await expect(h.stage.locator('[data-field="cfg.a"]')).toHaveAttribute('data-type', 'text');
	});

	test('"" in a number field is an empty field', async ({ h }) => {
		const schema = { type: 'object', properties: { n: { type: 'number', title: 'N' }, note: { type: 'string', title: 'Note' }, steps: { type: 'array', items: { type: 'object', properties: { i: { type: 'integer' } } } } } };
		await mount(h, schema, { n: '', steps: [{ i: '', id: 1 }] });
		await expect(h.stage.locator('[data-field="n"]')).toHaveAttribute('data-type', 'number');
		await expect(h.stage.locator('[data-field="steps.0.i"]')).toHaveAttribute('data-type', 'number');
		await expect(f(h, 'n')).toHaveValue('');
		expect(await validate(h)).toBe(true);
		expect(await h.val('value')).toEqual({ steps: [{ id: 1 }] });
		expect(await h.val('valid')).toBe(true);
		await mount(h, { ...schema, required: ['n'] }, { n: '' });
		expect(await validate(h)).toBe(false);
		await expect(err(h, 'n')).toHaveText('N is required');
	});

	test('a select shows the value it has, also when that is not an option', async ({ h }) => {
		const kind = { enum: ['a', 'b'], title: 'Kind' };
		await mount(h, { type: 'object', properties: { kind, other: kind, steps: { type: 'array', items: { type: 'object', properties: { kind } } } } }, { kind: 'gone', steps: [{ kind: 'lost' }, { kind: 'a' }, {}] });
		for (const [name, text] of [['kind', 'gone'], ['other', 'Select…'], ['steps-0-kind', 'lost'], ['steps-1-kind', 'a'], ['steps-2-kind', 'Select…']]) await expect(f(h, name), name).toContainText(text);
	});
});

test.describe('what the user cannot correct does not block', () => {
	const schema = {
		type: 'object',
		properties: {
			note: { type: 'string', title: 'Note' },
			code: { type: 'string', title: 'Code', pattern: '^[A-Z]+$', readOnly: true },
			count: { type: 'integer', title: 'Count', readOnly: true },
			owner: { type: 'string', title: 'Owner', readOnly: true },
			steps: { type: 'array', title: 'Steps', items: { type: 'object', title: 'Step', properties: { op: { type: 'string', title: 'Op', minLength: 1 }, state: { enum: ['on', 'off'], title: 'State', readOnly: true } } } }
		},
		required: ['owner']
	};
	const value = { note: 'x', code: 'bad', count: '7', steps: [{ op: 'a', state: 'on' }, { op: 'b', state: 'gone' }] };

	test('SchemaForm: an illegal value in a readOnly field, also in a row that moved', async ({ h }) => {
		let d = await openForm(h, schema, value);
		await d.getByTestId('sf-field-note').fill('y');
		await d.getByRole('button', { name: 'Remove step 1' }).click();
		await d.getByTestId('sf-submit').click();
		await expect.poll(() => submitted(h)).toEqual([{ ...value, note: 'y', steps: [value.steps[1]] }]);
		// the rest is still checked
		d = await openForm(h, { ...schema, properties: { ...schema.properties, n2: { type: 'integer', maximum: 5 } } }, { ...value, n2: '9' });
		await d.getByTestId('sf-submit').click();
		await expect(d.locator('[data-field="n2"] [data-error="true"]')).not.toHaveCount(0);
		await expect(d.locator('[data-field="code"] [data-error="true"]')).toHaveCount(0);
		expect(await submitted(h)).toEqual([]);
	});

	test('SchemaFieldset: validate() and valid leave it out, but not what another field has', async ({ h }) => {
		await mount(h, schema, value);
		expect(await h.val('valid')).toBe(true);
		expect(await validate(h)).toBe(true);
		await h.stage.getByRole('button', { name: 'Remove step 1' }).click();
		expect(await validate(h)).toBe(true);
		await f(h, 'steps-0-op').fill('');
		await expect.poll(() => h.val('value')).toMatchObject({ steps: [{ state: 'gone' }] });
		await mount(h, { ...schema, required: ['owner', 'note'] }, { ...value, note: undefined });
		expect(await validate(h)).toBe(false);
		await expect(err(h, 'note')).not.toHaveCount(0);
		await expect(err(h, 'code')).toHaveCount(0);
		// a new row has no value of its own to excuse
		await mount(h, { type: 'object', properties: { steps: { ...schema.properties.steps, items: { ...schema.properties.steps.items, required: ['state'] } } } }, { steps: [] });
		await h.stage.getByRole('button', { name: 'Add step' }).click();
		expect(await validate(h)).toBe(false);
	});

	test('SchemaFieldset disabled as a whole: nothing to correct, until it is enabled', async ({ h }) => {
		await h.mount('SchemaFieldset', {}, { props: { schema, value: { ...value, note: 3 }, disabled: true }, bind: ['disabled'] });
		expect(await h.val('valid')).toBe(true);
		expect(await validate(h)).toBe(true);
		await h.set('disabled', false);
		await expect.poll(() => h.val('valid')).toBe(false);
	});

	test('a required field of an object that is null, and may be, is not required', async ({ h }) => {
		const auth = { anyOf: [{ type: 'object', title: 'Auth', properties: { user: { type: 'string', title: 'User' }, realm: { type: 'string', title: 'Realm' } }, required: ['user'] }, { type: 'null' }] };
		const schema = { type: 'object', properties: { auth }, required: ['auth'] };
		await mount(h, schema, { auth: null });
		expect(await h.val('valid')).toBe(true);
		expect(await validate(h)).toBe(true);
		expect(await h.val('value')).toEqual({ auth: null });
		// once there is an object, it needs its fields
		await f(h, 'auth.realm').fill('r');
		await expect.poll(() => h.val('value')).toEqual({ auth: { realm: 'r' } });
		expect(await validate(h)).toBe(false);
		await expect(err(h, 'auth.user')).not.toHaveCount(0);
		const d = await openForm(h, schema, { auth: null });
		await d.getByTestId('sf-submit').click();
		await expect.poll(() => submitted(h)).toEqual([{ auth: null }]);
		// missing altogether is not null
		await mount(h, schema, {});
		expect(await validate(h)).toBe(false);
	});
});

test.describe('null where the schema does not allow it is "not set"', () => {
	const FIELDS = {
		text: { type: 'string' }, textD: { type: 'string', minLength: 1, default: 'd' }, day: { type: 'string', format: 'date' }, n: { type: 'integer' }, nD: { type: 'integer', default: 3 },
		on: { type: 'boolean' }, onD: { type: 'boolean', default: true }, kind: { enum: ['a', 'b'] }, kindD: { enum: ['a', 'b'], default: 'b' }, map: { type: 'object', additionalProperties: { type: 'string' } }
	};
	const LISTS = { picks: { type: 'array', items: { enum: ['a'] } }, tags: { type: 'array', items: { type: 'string' } }, tagsD: { type: 'array', items: { type: 'string' }, default: ['t'] }, list: { type: 'array', items: { type: 'object', properties: { op: { type: 'string' } } } } };
	const nulls = (o: object) => Object.fromEntries(Object.keys(o).map((k) => [k, null]));
	const set = { textD: 'd', nD: 3, on: false, onD: true, kindD: 'b' };
	const schema = {
		type: 'object',
		properties: {
			note: { type: 'string' }, ...FIELDS, ...LISTS,
			sub: { type: 'object', properties: FIELDS }, gone: { type: 'object', properties: { a: { type: 'string' } } }, needs: { type: 'object', properties: { a: { type: 'string' } }, required: ['a'] },
			// null is kept where it is allowed, also in a required field
			keep: { type: 'object', properties: { n: { type: ['integer', 'null'], default: 1 }, on: { type: ['boolean', 'null'], default: true }, kind: { enum: ['a', null], default: 'a' }, tags: { type: ['array', 'null'], minItems: 1, items: { type: 'string' } }, rows: { type: ['array', 'null'], minItems: 1, items: { type: 'object', properties: { op: { type: 'string' } }, required: ['op'] } } }, required: ['n', 'on', 'kind', 'tags', 'rows'] },
			steps: { type: 'array', items: { type: 'object', properties: { ...FIELDS, limit: { type: ['integer', 'null'], default: 5 } }, required: ['limit'] } }
		},
		required: ['keep']
	};
	const keep = { n: null, on: null, kind: null, tags: null, rows: null };
	const value = { note: 'x', ...nulls(FIELDS), ...nulls(LISTS), sub: nulls(FIELDS), gone: null, needs: null, keep, steps: [{ ...nulls(FIELDS), limit: null, id: 1 }] };
	const expected = { note: 'y', ...set, tagsD: ['t'], sub: set, gone: {}, keep, steps: [{ ...set, limit: null, id: 1 }] };

	test('SchemaForm submits', async ({ h }) => {
		const d = await openForm(h, schema, value);
		await d.getByTestId('sf-field-note').fill('y');
		await d.getByTestId('sf-submit').click();
		await expect.poll(() => submitted(h)).toEqual([expected]);
	});

	test('SchemaFieldset is valid, and writes it with the first edit', async ({ h }) => {
		await mount(h, schema, value);
		expect(await h.val('value')).toEqual(value);
		await f(h, 'note').fill('y');
		await expect.poll(() => h.val('value')).toEqual(expected);
		expect(await validate(h)).toBe(true);
		expect(await h.val('valid')).toBe(true);
		// null typed into a JSON field that does not take it is a mistake
		await f(h, 'map').fill('null');
		expect(await validate(h)).toBe(false);
	});
});

test('SchemaForm rows: a value refreshed while the form is open gives each row its new keys', async ({ h }) => {
	const schema = { type: 'object', properties: { note: { type: 'string' }, steps: LIST } };
	await h.mount('SchemaForm', {}, { props: { schema, value: { rev: 1, steps: [{ op: 'a', id: 1, rev: 1 }, { op: 'b', id: 2, rev: 1 }, { op: 'c', id: 3, rev: 1 }] } }, bind: ['value'], fns: { onsubmit: `(ev) => (v) => ev('submit', v)` } });
	const d = h.stage.getByRole('dialog');
	await d.getByRole('button', { name: 'Remove step 1' }).click();
	await d.getByTestId('sf-field-steps-1-op').fill('C');
	await h.set('value', { rev: 2, steps: [{ op: 'a', id: 1, rev: 2 }, { op: 'b', id: 2, rev: 2 }, { op: 'c', id: 3, rev: 2, seen: true }] });
	await h.settle();
	await d.getByTestId('sf-submit').click();
	await expect.poll(() => submitted(h)).toEqual([{ rev: 2, steps: [{ op: 'b', id: 2, rev: 2 }, { op: 'C', id: 3, rev: 2, seen: true }] }]);
});

test('toValue: a newer original is matched row by row only where it is certain', async ({ h }) => {
	const out = await run<any>(h, `
		const of = (orig, edit, saved) => { const sf = s.schemaToFields(arg, { value: orig }); return sf.toValue({ value: edit(sf.toFlat(orig).value) }, saved); };
		const two = [{ op: 'b', id: 2 }, { op: 'c', id: 3 }];
		const swap = (r) => { r[0].op = 'c'; r[1].op = 'b'; return r; };
		return {
			// the two rows took each other's text, were saved, and are sent again
			swapped: of(two, swap, [{ op: 'c', id: 2, rev: 2 }, { op: 'b', id: 3, rev: 2 }]), swappedKind: of(two.map((r) => ({ ...r, t: 1 })), swap, [{ op: 'c', id: 2, t: 1, rev: 2 }, { op: 'b', id: 3, t: 1, rev: 2 }]),
			other: of(two, (r) => r, [{ op: 'b', id: 9 }, { op: 'c', id: 3, rev: 2 }]),
			twins: of([{ op: 'x', id: 1 }, { op: 'x', id: 2 }], (r) => r.slice(1), [{ op: 'x', id: 1, rev: 2 }, { op: 'x', id: 2, rev: 2 }]),
			first: of([{ op: 'a' }, { op: 'b' }], (r) => r, [{ op: 'a', id: 1 }, { op: 'b', id: 2 }])
		};`, LIST);
	expect(out).toEqual({
		swapped: [{ op: 'c', id: 2, rev: 2 }, { op: 'b', id: 3, rev: 2 }], swappedKind: [{ op: 'c', id: 2, t: 1, rev: 2 }, { op: 'b', id: 3, t: 1, rev: 2 }],
		other: [{ op: 'b', id: 2 }, { op: 'c', id: 3, rev: 2 }], twins: [{ op: 'x', id: 2, rev: 2 }], first: [{ op: 'a', id: 1 }, { op: 'b', id: 2 }]
	});
});

test('a JSON cell that does not parse loses its error when the owner takes its row away', async ({ h }) => {
	const schema = { type: 'object', properties: { steps: { type: 'array', items: { type: 'object', properties: { cfg: { type: 'object', title: 'Cfg' } } } } } };
	await h.mount('SchemaFieldset', {}, { props: { schema, value: { steps: [{ cfg: {} }, { cfg: {} }] } } });
	const box = h.stage.locator('[data-field="steps.1.cfg"] textarea');
	await box.fill('{');
	await box.blur();
	await expect(h.stage.locator('[data-field="steps.1.cfg"] [data-error="true"]')).not.toHaveCount(0);
	await h.set('value', { steps: [{ cfg: {} }] });
	await h.settle();
	await expect(h.stage.locator('[data-field^="steps.1"]')).toHaveCount(0);
	expect(await validate(h)).toBe(true);
});
