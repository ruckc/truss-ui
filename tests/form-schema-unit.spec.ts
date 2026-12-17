import { test, expect, type Harness } from './fixtures';

// schemaToFields, validateSchema and fieldKeyFor (#229), run inside the harness page so the library code is covered.

const run = <T>(h: Harness, body: string, arg?: unknown): Promise<T> =>
	h.page.evaluate(([src, a]) => new Function('s', 'arg', `return (${src})(s, arg)`)((window as any).__h.lib.schema, a), [`(s, arg) => { ${body} }`, arg] as const) as Promise<T>;

const fieldsOf = (h: Harness, schema: unknown, options?: unknown) =>
	run<any[]>(h, 'return s.schemaToFields(arg.schema, arg.options).fields.map(f => JSON.parse(JSON.stringify({ ...f, validate: typeof f.validate, disabled: typeof f.disabled, fields: f.fields && f.fields.map(x => ({ ...x, validate: undefined, disabled: typeof x.disabled })) })));', { schema, options });
const by = (list: any[], name: string) => list.find((f) => f.name === name);

test.describe('schemaToFields', () => {
	test('maps strings, formats and constraints', async ({ h }) => {
		const f = await fieldsOf(h, {
			type: 'object', required: ['name'],
			properties: {
				name: { type: 'string', title: 'Full name', description: 'Who', minLength: 2 },
				mail: { type: 'string', format: 'email' }, site: { type: 'string', format: 'uri' }, pw: { type: 'string', 'x-truss-control': 'password' },
				bio: { type: 'string', maxLength: 500 }, memo: { type: 'string', format: 'textarea' }, day: { type: 'string', format: 'date' }, at: { type: 'string', format: 'date-time' },
				ro: { type: 'string', readOnly: true }
			}
		});
		expect(by(f, 'name')).toMatchObject({ type: 'text', label: 'Full name', hint: 'Who', required: true, validate: 'function' });
		expect(by(f, 'mail')).toMatchObject({ type: 'text', inputType: 'email', label: 'mail', required: false });
		expect(by(f, 'site')).toMatchObject({ inputType: 'url' });
		expect(by(f, 'pw')).toMatchObject({ inputType: 'password' });
		expect(by(f, 'bio').type).toBe('textarea');
		expect(by(f, 'memo').type).toBe('textarea');
		expect(by(f, 'day').type).toBe('date');
		expect(by(f, 'at').type).toBe('datetime');
		expect(by(f, 'ro').disabled).toBe('function');
	});

	test('maps numbers, integers and booleans', async ({ h }) => {
		const f = await fieldsOf(h, {
			type: 'object',
			properties: {
				n: { type: 'number', minimum: 1, maximum: 9, multipleOf: 0.5 }, i: { type: 'integer', default: 3 }, i2: { type: 'integer', multipleOf: 5 }, n2: { type: 'number' },
				b: { type: 'boolean' }, c: { type: 'boolean', 'x-truss-control': 'checkbox', default: true }
			}
		});
		expect(by(f, 'n')).toMatchObject({ type: 'number', min: 1, max: 9, step: 0.5 });
		expect(by(f, 'i')).toMatchObject({ type: 'number', step: 1, default: 3 });
		expect(by(f, 'i2').step).toBe(5);
		expect(by(f, 'n2').step).toBeUndefined();
		expect(by(f, 'b').type).toBe('switch');
		expect(by(f, 'c')).toMatchObject({ type: 'checkbox', default: true });
	});

	test('maps enums, const lists, nullable unions and local refs', async ({ h }) => {
		const f = await fieldsOf(h, {
			type: 'object',
			$defs: { color: { enum: ['red', 'green'] }, pt: { type: 'object', properties: { x: { type: 'number' } } } },
			properties: {
				e: { enum: ['a', 'b', 3] }, k: { const: 'only' },
				o: { oneOf: [{ const: 'x', title: 'Ex', description: 'the x' }, { const: 'y' }] },
				nul: { anyOf: [{ type: 'string', maxLength: 4 }, { type: 'null' }], title: 'Maybe' }, nul2: { type: ['integer', 'null'] }, nul3: { oneOf: [{ type: 'null' }, { type: 'boolean' }] },
				c: { $ref: '#/$defs/color' }, p: { $ref: '#/$defs/pt' }, missing: { $ref: '#/$defs/nope' }, remote: { $ref: 'http://x/y' },
				mixed: { enum: [{ a: 1 }] }
			}
		});
		expect(by(f, 'e').options.map((o: any) => o.value)).toEqual(['a', 'b', '3']);
		expect(by(f, 'k').options).toHaveLength(1);
		expect(by(f, 'o').options).toEqual([{ value: 'x', label: 'Ex', description: 'the x' }, { value: 'y', label: 'y' }]);
		expect(by(f, 'nul')).toMatchObject({ type: 'text', label: 'Maybe' });
		expect(by(f, 'nul2').type).toBe('number');
		expect(by(f, 'nul3').type).toBe('switch');
		expect(by(f, 'c').type).toBe('select');
		expect(by(f, 'p.x').type).toBe('number');
		expect(by(f, 'missing').type).toBe('json');
		expect(by(f, 'remote').type).toBe('json');
		expect(by(f, 'missing').schema).toBeUndefined();
		expect(by(f, 'mixed').type).toBe('json');
	});

	test('maps arrays: multiselect, tags, rows and the JSON fallback', async ({ h }) => {
		const f = await fieldsOf(h, {
			type: 'object', required: ['tags'],
			properties: {
				scopes: { type: 'array', items: { enum: ['r', 'w'] } },
				tags: { type: 'array', items: { type: 'string' }, minItems: 1, uniqueItems: true }, loose: { type: 'array', items: { type: 'string' } },
				rows: {
					type: 'array', minItems: 1, maxItems: 3, items: { title: 'Step', type: 'object', required: ['op'], properties: { op: { enum: ['a', 'b'] }, note: { type: 'string' }, deep: { type: 'object', properties: { z: { type: 'string' } } }, list: { type: 'array', items: { type: 'string' } } } }
				},
				nums: { type: 'array', items: { type: 'number' } }, noitems: { type: 'array' }, bare: { type: 'array', items: { type: 'object' } }
			}
		});
		expect(by(f, 'scopes').type).toBe('multiselect');
		expect(by(f, 'tags')).toMatchObject({ type: 'tags', required: true, allowDuplicates: false });
		expect(by(f, 'loose')).toMatchObject({ type: 'tags', required: false, allowDuplicates: true });
		const rows = by(f, 'rows');
		expect(rows).toMatchObject({ type: 'rows', min: 1, max: 3, rowLabel: 'step', required: false });
		expect(rows.fields.map((x: any) => `${x.name}:${x.type}:${!!x.required}`)).toEqual(['op:select:true', 'note:text:false', 'deep:json:false', 'list:json:false']);
		expect(by(f, 'nums').type).toBe('json');
		expect(by(f, 'noitems').type).toBe('json');
		expect(by(f, 'bare').type).toBe('json');
	});

	test('nested objects become dotted names with section headings, scalars first', async ({ h }) => {
		const f = await fieldsOf(h, {
			type: 'object', required: ['config'],
			properties: {
				config: { type: 'object', title: 'Connection', required: ['url'], properties: { url: { type: 'string' }, auth: { title: 'Auth', type: 'object', properties: { user: { type: 'string' } } }, port: { type: 'integer' } } },
				name: { type: 'string' }
			}
		});
		expect(f.map((x) => `${x.name}|${x.section ?? ''}|${!!x.required}`)).toEqual(['name||false', 'config.url|Connection|true', 'config.port|Connection|false', 'config.auth.user|Connection / Auth|false']);
	});

	test('falls back to JSON for unsupported shapes and non-object roots', async ({ h }) => {
		const f = await fieldsOf(h, {
			type: 'object',
			properties: {
				any: { anyOf: [{ type: 'string' }, { type: 'number' }] }, all: { allOf: [{ type: 'string' }] }, map: { type: 'object', additionalProperties: { type: 'string' } },
				free: { type: 'object' }, untyped: {}, nul: { type: 'null' }, multi: { type: ['string', 'number'] }, weird: { type: 'wat' }, inferred: { properties: { a: { type: 'string' } } }
			}
		});
		for (const n of ['any', 'all', 'map', 'free', 'untyped', 'nul', 'multi', 'weird']) expect(by(f, n).type).toBe('json');
		expect(by(f, 'map').schema).toEqual({ type: 'object', additionalProperties: { type: 'string' } });
		expect(by(f, 'inferred.a').type).toBe('text');
		const root = await fieldsOf(h, { type: 'array', items: { type: 'string' } });
		expect(root).toHaveLength(1);
		expect(root[0]).toMatchObject({ name: 'value', type: 'tags' });
		expect((await fieldsOf(h, { type: 'object' }))[0]).toMatchObject({ name: 'value', type: 'json' });
	});

	test("alternatives: 'first' takes the controls of the alternative that fits the value, else of the first (#382)", async ({ h }) => {
		const schema = {
			type: 'object', $defs: { port: { type: 'integer', minimum: 1 } },
			properties: {
				t: { title: 'T', anyOf: [{ type: 'string', format: 'email' }, { $ref: '#/$defs/port' }, { type: 'null' }, { type: 'string', pattern: '^@' }] },
				o: { oneOf: [{ type: 'object', title: 'A', properties: { kind: { const: 'a' }, x: { type: 'string' } } }, { type: 'object', properties: { kind: { const: 'b' }, y: { type: 'number' } } }] },
				own: { type: 'object', properties: { p: { type: 'string' }, q: { type: 'string' } }, anyOf: [{ required: ['p'] }, { required: ['q'] }] },
				narrowed: { type: 'string', anyOf: [{ minLength: 3 }, { pattern: '^x' }] },
				rows: { type: 'array', items: { type: 'object', properties: { v: { anyOf: [{ type: 'string' }, { type: 'number' }] } } } },
				list: { type: 'array', items: { anyOf: [{ type: 'string' }, { type: 'object' }] } }, all: { allOf: [{ type: 'string' }] }, none: { anyOf: [{ type: 'null' }] }
			}
		};
		const types = async (value?: unknown) => Object.fromEntries((await fieldsOf(h, schema, { alternatives: 'first', value })).map((f) => [f.name, f.type]));
		expect(await types()).toEqual({ t: 'text', narrowed: 'text', rows: 'rows', list: 'tags', all: 'json', none: 'json', 'o.kind': 'select', 'o.x': 'text', 'own.p': 'text', 'own.q': 'text' });
		const given = await types({ t: 5, o: { kind: 'b' }, list: [{ a: 1 }] });
		expect(given).toMatchObject({ t: 'number', list: 'json', 'o.kind': 'select', 'o.y': 'number' });
		// a value that fits no alternative is not lost: it stays JSON
		expect(await types({ t: [1], o: 'x' })).toMatchObject({ t: 'json', o: 'json' });
		const cell = async (rows: unknown) => (await fieldsOf(h, schema, { alternatives: 'first', value: { rows } })).find((f) => f.name === 'rows').fields[0].type;
		expect(await cell([{ v: 1 }, { v: 2 }, {}])).toBe('number');
		expect(await cell([{ v: 1 }, { v: 'a' }])).toBe('json');
		// every one of them is a JSON field without the option
		expect(by(await fieldsOf(h, schema), 't').type).toBe('json');
		// a value another alternative accepts passes the field's own check
		const out = await run<any>(h, `const v = (x) => s.schemaToFields(arg, { alternatives: 'first' }).fields.find((f) => f.name === 't').validate(x) ?? null; return [v('a@b.co'), v('@me'), v('nope')];`, schema);
		expect(out).toEqual([null, null, 'Must be an email address']);
	});

	test("alternatives: 'first' never takes an alternative that the value contradicts (#382)", async ({ h }) => {
		const alt = (kind: unknown, props: object, required: string[] = []) => ({ type: 'object', required: ['kind', ...required], properties: { kind, ...props } });
		const schema = {
			type: 'object', $defs: { s3: { const: 's3' } },
			properties: {
				u: { oneOf: [alt({ const: 'pg' }, { url: { type: 'string' } }, ['url']), alt({ $ref: '#/$defs/s3' }, { bucket: { type: 'string' }, tier: { enum: ['hot', 'cold'] } }, ['bucket'])] },
				e: { anyOf: [alt({ enum: ['a', 'b'] }, { x: { type: 'string' } }, ['x']), alt({ enum: ['c'] }, { y: { type: 'string' } }, ['y'])] },
				deep: { anyOf: [{ type: 'object', required: ['z'], properties: { meta: { type: 'object', properties: { v: { const: 1 } } }, z: { type: 'string' } } }, { type: 'object', required: ['w'], properties: { meta: { type: 'object', properties: { v: { const: 2 } } }, w: { type: 'string' } } }] },
				keys: { anyOf: [{ type: 'object', required: ['url'], properties: { url: { type: 'string' } } }, { type: 'object', required: ['path'], properties: { path: { type: 'string' }, mode: { type: 'string' } } }] },
				mode: { anyOf: [{ enum: ['auto', 'off'] }, { type: 'integer' }] },
				rows: { type: 'array', items: { oneOf: [alt({ const: 'p' }, { q: { type: 'string' } }, ['q']), alt({ const: 'r' }, { s: { type: 'string' } }, ['s'])] } }
			}
		};
		const names = async (value: unknown) => (await fieldsOf(h, schema, { alternatives: 'first', value })).map((f) => `${f.name}:${f.type}`);
		const of = async (key: string, v: unknown) => (await names({ [key]: v })).filter((n) => n.startsWith(key)).map((n) => n.slice(key.length));
		expect(await of('u', { kind: 's3' })).toEqual(['.kind:select', '.bucket:text', '.tier:select']);
		expect(await of('u', { kind: 'gcs' })).toEqual([':json']);
		// a value outside an enum that tells nothing apart is that field's problem
		expect(await of('u', { kind: 's3', tier: 'warm' })).toEqual(['.kind:select', '.bucket:text', '.tier:select']);
		expect(await of('e', { kind: 'c' })).toEqual(['.kind:select', '.y:text']);
		expect(await of('e', { kind: 'd' })).toEqual([':json']);
		expect(await of('deep', { meta: { v: 2 } })).toEqual(['.w:text', '.meta.v:select']);
		// no discriminator: the alternative that knows most of the keys
		expect(await of('keys', { mode: 'fast' })).toEqual(['.path:text', '.mode:text']);
		expect(await of('mode', 'nope')).toEqual([':json']);
		expect(await of('mode', 5)).toEqual([':number']);
		const cells = async (rows: unknown) => { const f = by(await fieldsOf(h, schema, { alternatives: 'first', value: { rows } }), 'rows'); return f.fields?.map((x: any) => x.name) ?? f.type; };
		expect(await cells([{ kind: 'r' }])).toEqual(['kind', 's']);
		expect(await cells([{ kind: 'r' }, { kind: 'p' }])).toBe('json');
	});

	test('options: value fills defaults, schema default is the fallback, omit drops fields', async ({ h }) => {
		const schema = {
			type: 'object',
			properties: { a: { type: 'string', default: 'dflt' }, b: { type: 'string', default: 'dflt' }, at: { type: 'string', format: 'date-time' }, rows: { type: 'array', items: { type: 'object', properties: { k: { type: 'string' }, n: { type: 'integer' } } } }, j: { type: 'object', additionalProperties: true }, skip: { type: 'string' }, s: { enum: ['x', 'y'], default: 'y' } }
		};
		const f = await fieldsOf(h, schema, { value: { b: 'given', at: '2026-05-01T10:30:00Z', rows: [{ k: 'one', n: 2 }, 'junk'], j: { q: 1 } }, omit: ['skip'] });
		expect(by(f, 'a').default).toBe('dflt');
		expect(by(f, 'b').default).toBe('given');
		expect(by(f, 'at').default).toBe('2026-05-01T10:30');
		expect(by(f, 'rows').default).toEqual([{ k: 'one', n: 2 }]);
		expect(by(f, 'j').default).toEqual({ q: 1 });
		expect(by(f, 'skip')).toBeUndefined();
		expect(by(f, 's').default).toBe('y');
	});

	test('toValue and toFlat: unset keys are omitted, nulls kept, unknown keys preserved', async ({ h }) => {
		const out = await run<any>(h, `
			const schema = { type: 'object', required: ['name', 'config'], properties: {
				name: { type: 'string' }, note: { type: 'string' }, n: { type: 'number' }, on: { type: 'boolean' }, off: { type: 'boolean', default: false }, req: { type: 'boolean' },
				kind: { enum: ['a', 1] }, tags: { type: 'array', items: { type: 'string' } }, scopes: { type: 'array', items: { enum: [1, 2] } },
				rows: { type: 'array', items: { type: 'object', required: ['k'], properties: { k: { type: 'string' }, m: { type: 'string' }, n: { type: 'integer' } } } },
				cfg: { type: 'object', properties: { x: { type: 'string' } } }, config: { type: 'object', properties: { url: { type: 'string' }, auth: { type: 'object', properties: { u: { type: 'string' } } } } },
				j: { type: 'object', additionalProperties: true }
			} };
			const sf = s.schemaToFields(schema);
			const empty = { name: 'x', note: '', n: null, on: false, off: false, req: false, kind: undefined, tags: [], scopes: [], rows: [], cfg: { x: '' }, 'cfg.x': '', 'config.url': '', 'config.auth.u': '', j: undefined };
			const a = sf.toValue(empty);
			const orig = { name: 'old', note: null, n: null, tags: ['t'], scopes: [], rows: [{ k: 'a', m: null, extra: 1 }], on: true, unknown: { keep: 1 }, cfg: { x: 'v' }, j: null };
			const b = sf.toValue({ ...empty, name: 'new', tags: [], 'cfg.x': '', rows: [{ k: 'a', m: '', n: null }, { k: 'b', m: 'q', n: 4 }] }, orig);
			const c = sf.toValue({ ...empty, on: true, req: true, kind: '1', scopes: ['2', '1'], tags: ['z'], 'config.url': 'u', 'config.auth.u': 'me', rows: [{ k: 'r', m: 's', n: 1 }] });
			const flat = sf.toFlat({ name: 'n', kind: 'a', tags: ['q', 3], scopes: [1], rows: [{ k: 'k' }], config: { url: 'u' }, on: true, n: 'bad' });
			return { a, b, c, flat };
		`);
		expect(out.a).toEqual({ name: 'x', off: false, config: {} });
		expect(out.b).toEqual({ name: 'new', note: null, n: null, tags: [], scopes: [], on: false, off: false, unknown: { keep: 1 }, j: null, cfg: {}, config: {}, rows: [{ k: 'a', m: null, extra: 1 }, { k: 'b', m: 'q', n: 4 }] });
		expect(out.c).toEqual({ name: 'x', on: true, off: false, req: true, kind: 1, tags: ['z'], scopes: [2, 1], rows: [{ k: 'r', m: 's', n: 1 }], config: { url: 'u', auth: { u: 'me' } } });
		expect(out.flat).toEqual({ name: 'n', kind: 'a', tags: ['q'], scopes: ['1'], rows: [{ k: 'k' }], 'config.url': 'u', on: true });
	});

	test('toValue of a non-object root and of a null-keeping root', async ({ h }) => {
		const out = await run<any>(h, `
			const sf = s.schemaToFields({ type: 'array', items: { type: 'string' } });
			return [sf.toValue({ value: ['a'] }), sf.toValue({ value: [] }), sf.toValue({ value: [] }, null), sf.toValue({ value: [] }, [])];
		`);
		expect(out).toEqual([['a'], undefined, null, []]);
	});

	test('a field validate reports its own constraints', async ({ h }) => {
		const out = await run<any>(h, `
			const f = (n) => s.schemaToFields({ type: 'object', properties: { a: { type: 'string', minLength: 3, format: 'email' }, n: { type: 'integer', minimum: 2 }, e: { enum: ['x'] } } }).fields.find(x => x.name === n);
			return [f('a').validate('ab'), f('a').validate(''), f('a').validate('abc@x.io'), f('n').validate(1), f('n').validate(null), f('n').validate(5)];
		`);
		expect(out).toEqual(['Must be at least 3 characters', undefined, undefined, 'Must be at least 2', undefined, undefined]);
	});
});

test.describe('keys that contain a dot (#392)', () => {
	const clash = {
		type: 'object',
		properties: {
			'host.max_pages': { type: 'integer', title: 'Dotted', minimum: 1 },
			'host.only': { type: 'string' },
			host: { type: 'object', properties: { max_pages: { type: 'integer', title: 'Nested', minimum: 1 }, 'a\\.b': { type: 'string' } } },
			steps: { type: 'array', items: { type: 'object', properties: { op: { type: 'string', minLength: 2 }, 'x.y': { type: 'string', minLength: 2 } } } },
			'steps.0.op': { type: 'string' }
		}
	};

	test('a dotted key is named as it is while that is unambiguous, and escaped when it would read like another field', async ({ h }) => {
		expect((await fieldsOf(h, clash)).map((f) => f.name)).toEqual(['host\\.max_pages', 'host.only', 'steps', 'steps\\.0\\.op', 'host.max_pages', 'host.a\\.b']);
		// without the nested object nothing is ambiguous: the name is the key, as before
		const f = await fieldsOf(h, { type: 'object', properties: { 'host.max_pages': { type: 'integer' }, 'back\\slash': { type: 'string' } } });
		expect(f.map((x) => [x.name, x.path])).toEqual([['host.max_pages', ['host.max_pages']], ['back\\slash', ['back\\slash']]]);
		// two dotted keys that join to the same name are told apart too
		expect((await fieldsOf(h, { type: 'object', properties: { 'a.b': { type: 'object', properties: { c: { type: 'string' } } }, a: { type: 'object', properties: { 'b.c': { type: 'string' } } } } })).map((x) => x.name)).toEqual(['a\\.b.c', 'a.b\\.c']);
	});

	test('names stay unique when a key also holds a backslash', async ({ h }) => {
		const str = { type: 'string' };
		const nested = { type: 'object', properties: { b: str } };
		const names = async (properties: object) => (await fieldsOf(h, { type: 'object', properties })).map((x) => [x.path, x.name]);
		for (const properties of [{ 'a\\.b': str, 'a.b': str, a: nested }, { 'a.b': str, 'a\\.b': str, a: nested, 'a\\': nested }]) {
			const list = await names(properties);
			expect(new Set(list.map((x) => x[1])).size, JSON.stringify(list)).toBe(list.length);
			// a path without a dotted key is never renamed
			for (const [path, name] of list) if (!path.some((k: string) => k.includes('.'))) expect(name).toBe(path.join('.'));
		}
		expect(await names({ 'a\\.b': str })).toEqual([[['a\\.b'], 'a\\.b']]);
	});

	test('each field reads and writes its own value, and omit takes the escaped name', async ({ h }) => {
		const out = await run<any>(h, `
			const sf = s.schemaToFields(arg, { value: { 'host.max_pages': 1, host: { max_pages: 2 } } });
			const omitted = (o) => s.schemaToFields(arg, { omit: [o] }).fields.map((f) => f.name);
			return {
				defaults: sf.fields.filter((f) => f.default !== undefined).map((f) => [f.name, f.default]),
				value: sf.toValue({ ...sf.toFlat({ 'host.max_pages': 1, host: { max_pages: 2 } }), 'host.max_pages': 20 }),
				nested: omitted('host.max_pages'), dotted: omitted('host\\\\.max_pages'), plain: omitted('host\\\\.only')
			};`, clash);
		expect(out.defaults).toEqual([['host\\.max_pages', 1], ['host.max_pages', 2]]);
		expect(out.value).toEqual({ 'host.max_pages': 1, host: { max_pages: 20 } });
		expect(out.nested).not.toContain('host.max_pages');
		expect(out.nested).toContain('host\\.max_pages');
		expect(out.dotted).not.toContain('host\\.max_pages');
		expect(out.dotted).toContain('host.max_pages');
		expect(out.plain).not.toContain('host.only');
	});

	test('an issue finds its own field, key by key', async ({ h }) => {
		const out = await run<any>(h, `
			const { fields } = s.schemaToFields(arg);
			const value = { 'host.max_pages': 0, host: { max_pages: 0 }, steps: [{ op: 'x', 'x.y': 'x' }] };
			const issues = s.validateSchema(arg, value);
			return {
				issues: issues.map((i) => [i.path, i.keys]),
				keys: issues.map((i) => s.fieldKeyFor(fields, i)), list: issues.map((i) => s.fieldKeyFor(fields, i.keys)),
				text: s.fieldKeyFor(fields, { path: 'host.only', message: '' }) ?? null,
				// fields that were written by hand have no path: their names are compared
				byName: [['config', 'url'], ['a.b'], ['rows', '1', 'k'], ['rows', 'x', 'k'], ['rows', '1', 'z'], ['no'], []].map((k) => s.fieldKeyFor([{ name: 'config.url', type: 'text' }, { name: 'a.b', type: 'text' }, { name: 'rows', type: 'rows', fields: [{ name: 'k', type: 'text' }] }], k) ?? null),
				root: s.fieldKeyFor(s.schemaToFields({ type: 'array', items: { type: 'object', properties: { k: { type: 'string' } } } }).fields, ['2', 'k'])
			};`, clash);
		expect(out.issues).toEqual([['host.max_pages', ['host.max_pages']], ['host.max_pages', ['host', 'max_pages']], ['steps.0.op', ['steps', '0', 'op']], ['steps.0.x.y', ['steps', '0', 'x.y']]]);
		expect(out.keys).toEqual(['host\\.max_pages', 'host.max_pages', 'steps.0.op', 'steps.0.x.y']);
		expect(out.list).toEqual(out.keys);
		expect(out.text).toBe('host.only');
		expect(out.byName).toEqual(['config.url', 'a.b', 'rows.1.k', 'rows', 'rows', null, null]);
		expect(out.root).toBe('value.2.k');
	});
});

test.describe('validateSchema', () => {
	const issues = (h: Harness, schema: unknown, value: unknown) => run<any[]>(h, 'return s.validateSchema(arg.schema, arg.value);', { schema, value });
	const msgs = async (h: Harness, schema: unknown, value: unknown) => (await issues(h, schema, value)).map((i) => `${i.path}|${i.message}`);

	test('types, enum and const', async ({ h }) => {
		expect(await msgs(h, { type: 'string' }, 1)).toEqual(['|Must be string']);
		expect(await msgs(h, { type: ['string', 'null'] }, null)).toEqual([]);
		expect(await msgs(h, { type: 'integer' }, 1.5)).toEqual(['|Must be integer']);
		expect(await msgs(h, { type: 'integer' }, 2)).toEqual([]);
		expect(await msgs(h, { type: 'number' }, 'x')).toEqual(['|Must be number']);
		expect(await msgs(h, { enum: ['a', { b: 1 }] }, { b: 1 })).toEqual([]);
		expect(await msgs(h, { enum: ['a'] }, 'z')).toEqual(['|Must be one of the allowed values']);
		expect(await msgs(h, { const: 5 }, 6)).toEqual(['|Must be 5']);
		expect(await msgs(h, { type: 'array' }, {})).toEqual(['|Must be array']);
	});

	test('strings: length, pattern and formats', async ({ h }) => {
		const s = { type: 'string', minLength: 2, maxLength: 4, pattern: '^[a-z]+$' };
		expect(await msgs(h, s, 'A')).toEqual(['|Must be at least 2 characters', '|Does not match the required format']);
		expect(await msgs(h, s, 'abcdef')).toEqual(['|Must be at most 4 characters']);
		expect(await msgs(h, { type: 'string', pattern: '(' }, 'x')).toEqual([]);
		for (const [format, bad, good] of [['email', 'no', 'a@b.co'], ['uri', 'nope', 'https://x.io'], ['url', 'nope', 'ftp://x'], ['date', '2026-1-1', '2026-01-01'], ['date-time', 'x', '2026-01-01T10:00']]) {
			expect((await msgs(h, { type: 'string', format }, bad)).length, format).toBe(1);
			expect(await msgs(h, { type: 'string', format }, good), format).toEqual([]);
		}
		expect(await msgs(h, { type: 'string', format: 'email' }, '')).toEqual([]);
		expect(await msgs(h, { type: 'string', format: 'weird' }, 'x')).toEqual([]);
	});

	test('numbers: bounds and multipleOf', async ({ h }) => {
		const s = { type: 'number', minimum: 1, maximum: 5, exclusiveMinimum: 0, exclusiveMaximum: 6, multipleOf: 0.5 };
		expect(await msgs(h, s, 0)).toEqual(['|Must be at least 1', '|Must be greater than 0']);
		expect(await msgs(h, s, 7.25)).toEqual(['|Must be at most 5', '|Must be less than 6', '|Must be a multiple of 0.5']);
		expect(await msgs(h, s, 2.5)).toEqual([]);
		expect(await msgs(h, { type: 'number', multipleOf: 0.1 }, 0.3)).toEqual([]);
	});

	test('arrays and objects, with dotted paths', async ({ h }) => {
		const s = {
			type: 'object', required: ['a', 'list'], additionalProperties: false,
			properties: { a: { type: 'string' }, list: { type: 'array', minItems: 1, maxItems: 2, uniqueItems: true, items: { type: 'object', required: ['k'], properties: { k: { type: 'string' } } } }, m: { type: 'object', additionalProperties: { type: 'number' } }, ref: { $ref: '#/$defs/n' }, bad: { $ref: '#/nope' } },
			$defs: { n: { type: 'integer' } }
		};
		expect(await msgs(h, s, {})).toEqual(['a|Required', 'list|Required']);
		expect(await msgs(h, s, { a: 'x', list: [], extra: 1 })).toEqual(['list|Add at least 1', 'extra|Unexpected property']);
		expect(await msgs(h, s, { a: 'x', list: [{ k: 1 }, {}, {}], m: { q: 'z' }, ref: 1.5, bad: 7 })).toEqual(['list|Add at most 2', 'list|Items must be unique', 'list.0.k|Must be string', 'list.1.k|Required', 'list.2.k|Required', 'm.q|Must be number', 'ref|Must be integer']);
	});

	test('anyOf, oneOf and allOf', async ({ h }) => {
		const any = { anyOf: [{ type: 'string' }, { type: 'number' }] };
		expect(await msgs(h, any, 1)).toEqual([]);
		expect(await msgs(h, any, true)).toEqual(['|Does not match any allowed shape']);
		const one = { oneOf: [{ type: 'number' }, { type: 'integer' }] };
		expect(await msgs(h, one, 1)).toEqual(['|Must match exactly one allowed shape']);
		expect(await msgs(h, one, 1.5)).toEqual([]);
		expect(await msgs(h, { allOf: [{ type: 'string', minLength: 3 }, { maxLength: 4 }] }, 'abcde')).toEqual(['|Must be at most 4 characters']);
	});
});

test.describe('fieldKeyFor', () => {
	test('finds the field an issue path belongs to', async ({ h }) => {
		const out = await run<any>(h, `
			const fields = [{ name: 'a', type: 'text' }, { name: 'config.url', type: 'text' }, { name: 'j', type: 'json' }, { name: 'steps', type: 'rows', fields: [{ name: 'op', type: 'text' }] }];
			return ['a', 'config.url', 'config', 'j.deep.x', 'steps', 'steps.0.op', 'steps.0.zz', 'steps.0', 'nope', ''].map(p => s.fieldKeyFor(fields, p) ?? null);
		`);
		expect(out).toEqual(['a', 'config.url', null, 'j', 'steps', 'steps.0.op', 'steps', 'steps', null, null]);
	});
});
