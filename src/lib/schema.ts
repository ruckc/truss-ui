import type { FormField, FormOption, RowField } from './form.js';
import { labelFor } from './labels.js';
import { markRow, rowOrigin, type RowOrigin } from './row-origin.js';

/**
 * The texts of the validation messages of `validateSchema` (and so of `SchemaForm`). They are read at the moment a value is validated: set them with
 * `configureLabels({ Schema: { minLength: (n) => `Au moins ${n} caractères` } })`. A message that carries a value is a function.
 */
export type SchemaLabels = {
	/** `type` or `const` mismatch, from what is expected (`string or null`, `"a"`). */
	mustBe: (expected: string) => string;
	/** `enum` mismatch. */
	oneOf: string;
	/** `minLength`. */
	minLength: (n: number) => string;
	/** `maxLength`. */
	maxLength: (n: number) => string;
	/** `pattern` mismatch. */
	pattern: string;
	/** `format: date`. */
	date: string;
	/** `format: date-time`. */
	dateTime: string;
	/** `format: email`. */
	email: string;
	/** `format: uri`. */
	uri: string;
	/** `format: url`. */
	url: string;
	/** `minimum`. */
	minimum: (n: number) => string;
	/** `maximum`. */
	maximum: (n: number) => string;
	/** `exclusiveMinimum`. */
	exclusiveMinimum: (n: number) => string;
	/** `exclusiveMaximum`. */
	exclusiveMaximum: (n: number) => string;
	/** `multipleOf`. */
	multipleOf: (n: number) => string;
	/** `minItems`. */
	minItems: (n: number) => string;
	/** `maxItems`. */
	maxItems: (n: number) => string;
	/** `uniqueItems`. */
	uniqueItems: string;
	/** `additionalProperties: false`. */
	unexpected: string;
	/** `anyOf` with no match. */
	anyOf: string;
	/** `oneOf` without exactly one match. */
	oneOfShape: string;
};
const SCHEMA_DEFAULTS: SchemaLabels = {
	mustBe: (e) => `Must be ${e}`,
	oneOf: 'Must be one of the allowed values',
	minLength: (n) => `Must be at least ${n} characters`,
	maxLength: (n) => `Must be at most ${n} characters`,
	pattern: 'Does not match the required format',
	date: 'Must be a date (YYYY-MM-DD)',
	dateTime: 'Must be a date and time',
	email: 'Must be an email address',
	uri: 'Must be a URI',
	url: 'Must be a URL',
	minimum: (n) => `Must be at least ${n}`,
	maximum: (n) => `Must be at most ${n}`,
	exclusiveMinimum: (n) => `Must be greater than ${n}`,
	exclusiveMaximum: (n) => `Must be less than ${n}`,
	multipleOf: (n) => `Must be a multiple of ${n}`,
	minItems: (n) => `Add at least ${n}`,
	maxItems: (n) => `Add at most ${n}`,
	uniqueItems: 'Items must be unique',
	unexpected: 'Unexpected property',
	anyOf: 'Does not match any allowed shape',
	oneOfShape: 'Must match exactly one allowed shape'
};
const L = <K extends keyof SchemaLabels>(key: K): SchemaLabels[K] => labelFor('Schema', key, SCHEMA_DEFAULTS[key]);

/** A JSON Schema (draft 2020-12 / draft-07 subset) as a plain object. */
export type JsonSchema = { [key: string]: any };

/**
 * One validation problem. `path` is the dotted path of the value (`config.url`, `items.0.name`; `''` for the root), for display. `keys` is the same
 * path as a list of keys (`['config', 'url']`), which stays exact when a key itself contains a dot; `validateSchema` always sets it.
 */
export type SchemaIssue = { path: string; message: string; keys?: string[] };

const isObj = (v: unknown): v is Record<string, any> => typeof v === 'object' && v !== null && !Array.isArray(v);
const dig = (o: unknown, path: readonly string[]): unknown => path.reduce<any>((a, k) => (a == null ? undefined : a[k]), o);
const has = (o: unknown, path: readonly string[]): boolean => dig(o, path) !== undefined;

/** Follows a local `$ref` (`#/$defs/x`, `#/definitions/x`, `#/a/b`); `undefined` when it does not resolve. Sibling keywords of the `$ref` win. */
function deref(schema: unknown, root: JsonSchema, depth = 0): JsonSchema | undefined {
	if (!isObj(schema)) return undefined;
	const ref = schema.$ref;
	if (typeof ref !== 'string') return schema;
	if (depth > 20 || !ref.startsWith('#')) return undefined;
	const path = ref.slice(1).split('/').filter(Boolean).map((p) => decodeURIComponent(p).replace(/~1/g, '/').replace(/~0/g, '~'));
	const target = deref(dig(root, path), root, depth + 1);
	if (!target) return undefined;
	const { $ref: _ref, ...rest } = schema;
	return { ...target, ...rest };
}

// ---------------------------------------------------------------------------------------------------------------------
// validator

const FORMATS: Record<string, [RegExp, 'date' | 'dateTime' | 'email' | 'uri' | 'url']> = {
	date: [/^\d{4}-\d{2}-\d{2}$/, 'date'],
	'date-time': [/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/, 'dateTime'],
	email: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'email'],
	uri: [/^[a-z][a-z0-9+.-]*:[^\s]+$/i, 'uri'],
	url: [/^[a-z][a-z0-9+.-]*:[^\s]+$/i, 'url']
};

const typeOf = (v: unknown): string => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);
const isType = (v: unknown, t: string) => {
	const a = typeOf(v);
	return t === a || (t === 'integer' && a === 'number' && Number.isInteger(v)) || (t === 'number' && a === 'number');
};
const equal = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/**
 * Validates `value` against `schema` and returns every problem (none: valid). Supports `type` (also a list), `enum`, `const`, `required`,
 * `properties`, `additionalProperties`, `items`, `minItems`, `maxItems`, `uniqueItems`, `minLength`, `maxLength`, `pattern`, `format`
 * (date, date-time, email, uri), `minimum`, `maximum`, `exclusiveMinimum`, `exclusiveMaximum`, `multipleOf`, `anyOf`, `oneOf`, `allOf`
 * and local `$ref`. Other keywords are ignored. A `$ref` that does not resolve accepts anything.
 */
export function validateSchema(schema: JsonSchema, value: unknown): Required<SchemaIssue>[] {
	const out: Required<SchemaIssue>[] = [];
	const add = (path: string[], message: string): void => { out.push({ path: path.join('.'), message, keys: path }); };
	const check = (raw: unknown, v: unknown, path: string[], sink: typeof add): void => {
		const s = deref(raw, schema);
		if (!s) return;
		if (s.type !== undefined) {
			const types: string[] = Array.isArray(s.type) ? s.type : [s.type];
			if (!types.some((t) => isType(v, t))) return sink(path, L('mustBe')(types.join(' or ')));
		}
		if (Array.isArray(s.enum) && !s.enum.some((e: unknown) => equal(e, v))) return sink(path, L('oneOf'));
		if ('const' in s && !equal(s.const, v)) return sink(path, L('mustBe')(JSON.stringify(s.const)));
		if (typeof v === 'string') {
			if (typeof s.minLength === 'number' && v.length < s.minLength) sink(path, L('minLength')(s.minLength));
			if (typeof s.maxLength === 'number' && v.length > s.maxLength) sink(path, L('maxLength')(s.maxLength));
			if (typeof s.pattern === 'string') {
				let ok = true;
				try { ok = new RegExp(s.pattern, 'u').test(v); } catch { /* an invalid pattern accepts anything */ }
				if (!ok) sink(path, L('pattern'));
			}
			const f = FORMATS[s.format];
			if (f && v !== '' && !f[0].test(v)) sink(path, L(f[1]));
		}
		if (typeof v === 'number') {
			if (typeof s.minimum === 'number' && v < s.minimum) sink(path, L('minimum')(s.minimum));
			if (typeof s.maximum === 'number' && v > s.maximum) sink(path, L('maximum')(s.maximum));
			if (typeof s.exclusiveMinimum === 'number' && v <= s.exclusiveMinimum) sink(path, L('exclusiveMinimum')(s.exclusiveMinimum));
			if (typeof s.exclusiveMaximum === 'number' && v >= s.exclusiveMaximum) sink(path, L('exclusiveMaximum')(s.exclusiveMaximum));
			if (typeof s.multipleOf === 'number' && s.multipleOf > 0) {
				const q = v / s.multipleOf;
				if (Math.abs(q - Math.round(q)) > Math.max(1e-9, Math.abs(q) * 2 ** -50)) sink(path, L('multipleOf')(s.multipleOf));
			}
		}
		if (Array.isArray(v)) {
			if (typeof s.minItems === 'number' && v.length < s.minItems) sink(path, L('minItems')(s.minItems));
			if (typeof s.maxItems === 'number' && v.length > s.maxItems) sink(path, L('maxItems')(s.maxItems));
			if (s.uniqueItems && v.some((x, i) => v.findIndex((y) => equal(x, y)) !== i)) sink(path, L('uniqueItems'));
			if (isObj(s.items)) v.forEach((x, i) => check(s.items, x, [...path, String(i)], sink));
		}
		if (isObj(v)) {
			for (const k of Array.isArray(s.required) ? s.required : []) if (v[k] === undefined) sink([...path, k], 'Required');
			const props = isObj(s.properties) ? s.properties : {};
			for (const k of Object.keys(v)) {
				if (k in props) check(props[k], v[k], [...path, k], sink);
				else if (s.additionalProperties === false) sink([...path, k], L('unexpected'));
				else if (isObj(s.additionalProperties)) check(s.additionalProperties, v[k], [...path, k], sink);
			}
		}
		const fails = (sub: unknown) => { const n: SchemaIssue[] = []; check(sub, v, path, (p, m) => n.push({ path: p.join('.'), message: m })); return n; };
		if (Array.isArray(s.allOf)) for (const sub of s.allOf) check(sub, v, path, sink);
		// `[X, null]`: what is wrong with the X, rather than that nothing matches
		const only = (alts: unknown) => {
			const rest = isObj(v) && Array.isArray(alts) && alts.length === 2 ? alts.filter((a) => !(isObj(a) && a.type === 'null')) : [];
			return rest.length === 1 && deref(rest[0], schema) ? rest[0] : undefined;
		};
		for (const key of ['anyOf', 'oneOf'] as const) if (only(s[key])) check(only(s[key]), v, path, sink);
		if (Array.isArray(s.anyOf) && !only(s.anyOf) && !s.anyOf.some((sub: unknown) => !fails(sub).length)) sink(path, L('anyOf'));
		if (Array.isArray(s.oneOf) && !only(s.oneOf) && s.oneOf.filter((sub: unknown) => !fails(sub).length).length !== 1) sink(path, L('oneOfShape'));
	};
	check(schema, value, [], add);
	return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// schema -> fields

/** Options of `schemaToFields`. */
export type SchemaFieldsOptions = {
	/** The current value: it becomes the fields' defaults (over the schema's own `default`s), and `toValue` keeps the keys of it that the schema does not describe. */
	value?: unknown;
	/** Fields to leave out, by name (the dotted path, see `schemaToFields`). */
	omit?: readonly string[];
	/**
	 * What to do with an `anyOf` / `oneOf` that is not a list of `const`s or `[X, null]`. `'json'` (the default): a JSON field. `'first'`: the controls of one of
	 * the alternatives, the one that fits the current value. While the value is incomplete or invalid, that is the one whose `const` / `enum` properties (`kind`)
	 * it has, else the one that describes most of its keys, else the first. One that the value contradicts (its type, or another `kind`) is never taken: a JSON
	 * field when none is left. Alternatives beside `properties` (`anyOf: [{ required: [...] }, ...]`) only constrain it and do not choose a control. The value is
	 * still validated against all of them.
	 */
	alternatives?: 'json' | 'first';
	/**
	 * The `separators` of every tags field (an `array` of strings, nested ones too), e.g. `['Enter']` so that a comma can be part of a value. A property's own
	 * `x-truss-separators` (a non-empty list of strings) wins. Default: `TagInput`'s, `[',', 'Enter']`.
	 */
	listSeparators?: readonly string[];
};

/** The result of `schemaToFields`. */
export type SchemaFields = {
	/** The fields for `<FormDialog>`: nested objects become dotted names (`config.url`) under a `section` heading. */
	fields: FormField[];
	/**
	 * Rebuilds the nested value from the (flat) form values. A field that still holds what `original` gave it keeps that exact value, also when the control shows
	 * less of it (the seconds of a date-time) or the schema does not allow it. An optional field left empty is left out, unless `original` had `null` there; keys
	 * of `original` the schema does not describe are kept. So are those of each row: the rows of `toFlat` and of the form remember which one they were made from; a
	 * copied row is matched by its content, then by its place when none were taken out.
	 */
	toValue: (flat: Record<string, any>, original?: unknown) => unknown;
	/** The reverse: the flat form values for a nested value (what the defaults come from). */
	toFlat: (value: unknown) => Record<string, any>;
};

type Conv = {
	/** JSON value -> form value (`undefined`: no default). */
	from: (v: unknown) => unknown;
	/** form value -> JSON value (`undefined`: unset); `orig` is what the original value had at this place, `nulls` as in `jsonOf`. */
	to: (flat: unknown, orig: unknown, nulls?: boolean) => unknown;
	/** Whether the control can hold this JSON value (not null): show it, and give it back. Default: `from` has an answer. */
	holds?: (v: unknown) => boolean;
	/** Whether this JSON value stands for none at all: `null` or `""` where the schema does not allow it. The control is empty, or shows the default. */
	none?: (v: unknown) => boolean;
	/** Whether the schema allows `null`. */
	nullable?: boolean;
	/** Keeps untouched values itself (rows: cell by cell). */
	own?: boolean;
};
/** `must`: its object lists it as required, whether or not that object is. */
type Leaf = { name: string; path: string[]; field: FormField; conv: Conv; must: boolean };
type Spot = { raw: JsonSchema; path: string[]; key: string; required: boolean; must: boolean; section: string | undefined };

/**
 * A key with its dots escaped (`host.max_pages` -> `host\.max_pages`). Backslashes are doubled only where one would otherwise read as part of an escape
 * (before a dot, or at the end of the key), so the keys of a joined name can be told apart again.
 */
const escapeKey = (k: string) => k.replace(/(\\*)(\.|$)/g, (_, slashes: string, dot: string) => slashes + slashes + (dot && '\\.'));

/**
 * The form names of the leaves: their keys joined with dots. A key that contains a dot is written as it is too, unless that would read like another
 * field's name (or like a cell of a rows field, `steps.0.op`): then its dots are escaped (#392). A key that itself holds `\.` can read like an escaped one:
 * it gives way, so every name is unique, and a path without a dotted key always keeps its name.
 */
function namesOf(spots: readonly Spot[]): string[] {
	const plain = spots.map((s) => s.path.join('.') || 'value');
	const count = new Map<string, number>();
	for (const n of plain) count.set(n, (count.get(n) ?? 0) + 1);
	const dotted = spots.map((s) => s.path.some((k) => k.includes('.')));
	const clashes = spots.map((_, i) => dotted[i] && (count.get(plain[i])! > 1 || plain.some((p) => plain[i].startsWith(`${p}.`) && /^\d+\./.test(plain[i].slice(p.length + 1)))));
	const out = [...plain];
	const taken = new Set(plain.filter((_, i) => !dotted[i]));
	const name = (i: number, ...tries: string[]) => {
		let n = tries.find((t) => !taken.has(t)) ?? tries[tries.length - 1];
		while (taken.has(n)) n += '\\';
		taken.add((out[i] = n));
	};
	const escaped = (i: number) => spots[i].path.map(escapeKey).join('.');
	spots.forEach((_, i) => { if (clashes[i]) name(i, escaped(i)); });
	spots.forEach((_, i) => { if (dotted[i] && !clashes[i]) name(i, plain[i], escaped(i)); });
	return out;
}

const humanType = (s: JsonSchema): string | undefined => (Array.isArray(s.type) ? s.type.find((t: string) => t !== 'null') : (s.type ?? (s.properties ? 'object' : s.items ? 'array' : undefined)));

/** Strips `[X, null]` unions: returns the X schema (the outer title, description and default kept) and whether `null` was allowed. */
function unwrap(s: JsonSchema, root: JsonSchema): { s: JsonSchema; nullable: boolean } {
	for (const key of ['anyOf', 'oneOf'] as const) {
		const alts = s[key];
		if (Array.isArray(alts) && alts.length === 2) {
			const nulls = alts.filter((a) => isObj(a) && a.type === 'null');
			const rest = alts.filter((a) => !(isObj(a) && a.type === 'null'));
			const inner = nulls.length === 1 && rest.length === 1 ? deref(rest[0], root) : undefined;
			if (inner) {
				const { [key]: _alts, ...outer } = s;
				return { s: { ...inner, ...outer }, nullable: true };
			}
		}
	}
	if (Array.isArray(s.type) && s.type.includes('null')) {
		const types = s.type.filter((t: string) => t !== 'null');
		return { s: { ...s, type: types.length === 1 ? types[0] : types }, nullable: true };
	}
	return { s, nullable: false };
}

/** `enum` / `const` / `oneOf` of `const`s as options, or `undefined` when the schema is not a choice list. */
function choices(s: JsonSchema): { options: FormOption[]; values: Map<string, unknown> } | undefined {
	let list: { value: unknown; label?: string; description?: string }[] | undefined;
	if (Array.isArray(s.enum)) list = s.enum.filter((v: unknown) => v !== null).map((value: unknown) => ({ value }));
	else if ('const' in s) list = [{ value: s.const }];
	else if (Array.isArray(s.oneOf) && s.oneOf.length && s.oneOf.every((o: unknown) => isObj(o) && 'const' in o))
		list = s.oneOf.map((o: JsonSchema) => ({ value: o.const, label: o.title, description: o.description }));
	if (!list?.length || !list.every((x) => ['string', 'number', 'boolean'].includes(typeof x.value))) return undefined;
	const values = new Map<string, unknown>();
	const options = list.map((x) => {
		const key = String(x.value);
		values.set(key, x.value);
		const o: FormOption = { value: key, label: x.label ?? key };
		if (x.description) o.description = x.description;
		return o;
	});
	return { options, values };
}

const text = (v: unknown) => (typeof v === 'string' ? v : undefined);
const same: Conv = { from: (v) => v, to: (v) => v };
const primitive = (v: unknown) => ['string', 'number', 'boolean'].includes(typeof v);
const isBlank = (v: unknown) => v === undefined || v === null || v === '' || v === false || (Array.isArray(v) && !v.length);

/** The JSON value of a field: `orig` itself while the control still holds what it shows for it, so nothing the user did not touch is rewritten. A `null` the schema does not allow is left out, unless `nulls` is set. */
function jsonOf(conv: Conv, flat: unknown, orig: unknown, nulls = false): unknown {
	if (orig !== null && conv.none?.(orig)) return conv.to(flat, null); // (not undefined: a switch that was there is written, also when off)
	if (orig !== undefined && orig !== null && !conv.own) {
		const shown = conv.from(orig);
		if (shown === undefined ? isBlank(flat) : equal(flat, shown)) return orig;
	}
	if (orig === null && conv.nullable && flat !== false && isBlank(flat)) return null;
	const j = conv.to(flat, orig, nulls);
	return j === undefined && orig === null && (conv.nullable || nulls) ? null : j;
}

/** What a control that is empty holds, by field type, where a `default` would fill it otherwise. */
const EMPTY: Partial<Record<FormField['type'], unknown>> = { text: '', textarea: '', date: '', datetime: '', number: null, multiselect: [], tags: [], select: null };

const emptyToUnset = (v: unknown) => (v === '' || v === null || v === undefined ? undefined : v);

/** Whether a missing optional array should become `[]` rather than be left out: the schema requires items, or the original had one. */
const listOut = (list: unknown[], orig: unknown, min: number) => (list.length || min > 0 || Array.isArray(orig) ? list : undefined);

/**
 * `was` / `now`: what was decided at each place from the value there, in the fields that these replace and in these: which alternative was taken (its index,
 * or -1 for none), and that a value no control can hold made it a JSON field. A decision stays while the value is edited, so controls do not change under the
 * user's hands.
 */
type Ctx = { root: JsonSchema; first: boolean; was?: ReadonlyMap<string, number>; now: Map<string, number>; separators?: readonly string[] };

/** A schema taken out of `root`, with the definitions its local `$ref`s point to. */
const alone = (s: JsonSchema, root: JsonSchema): JsonSchema => ({ ...s, $defs: root.$defs, definitions: root.definitions });

/** What each property of an object schema (nested ones too) may hold when that is a list of choices, by path. */
function choicesIn(s: JsonSchema, root: JsonSchema, out = new Map<string, { path: string[]; values: unknown[] }>(), path: string[] = []) {
	for (const [k, p] of Object.entries(isObj(s.properties) ? s.properties : {})) {
		const sub = deref(p, root);
		const t = sub && unwrap(sub, root).s;
		const pick = t && choices(t);
		if (pick) out.set(JSON.stringify([...path, k]), { path: [...path, k], values: [...pick.values.values()] });
		else if (t && path.length < 4) choicesIn(t, root, out, [...path, k]);
	}
	return out;
}

/**
 * Which of the alternatives `forms` the values belong to, or -1. One that a value contradicts is out: another type, another `const`, or a value outside an
 * `enum` that tells the alternatives apart. `was` is the one taken before: it stays while its discriminator matches, and wins a tie, so an edit that makes the
 * value incomplete does not switch the controls.
 */
function alternativeFor(forms: JsonSchema[], given: unknown[], root: JsonSchema, was: number | undefined): number {
	const known = forms.map((f) => choicesIn(f, root));
	const list = forms.flatMap((f, i) => {
		const types = Array.isArray(f.type) ? f.type : [humanType(f)];
		const own = choices(f);
		if (!given.every((v) => types.some((t) => t === undefined || isType(v, t)) && (!own || [...own.values.values()].some((x) => equal(x, v))))) return [];
		let matched = 0;
		for (const [key, { path, values }] of known[i]) {
			if (values.length > 1 && known.filter((k) => k.has(key)).length < 2) continue;
			const there = given.map((v) => dig(v, path)).filter((v) => v !== undefined && v !== null);
			if (there.some((v) => !values.some((x) => equal(x, v)))) return [];
			if (there.length) matched++;
		}
		const keys = given.reduce<number>((n, v) => n + (isObj(v) && isObj(f.properties) ? Object.keys(v).filter((k) => k in f.properties).length : 0), 0);
		return [{ i, matched, keys, fits: given.every((v) => !validateSchema(alone(f, root), v).length) }];
	});
	const before = list.find((x) => x.i === was);
	if (before && (before.matched || before.fits)) return before.i;
	const better = (a: (typeof list)[number], b: (typeof list)[number]) => Number(b.fits) - Number(a.fits) || b.matched - a.matched || b.keys - a.keys || Number(b.i === was) - Number(a.i === was) || a.i - b.i;
	return list.sort(better)[0]?.i ?? -1;
}

/**
 * The schema a control is chosen from: `[X, null]` unwrapped and, with `alternatives: 'first'`, an `anyOf` / `oneOf` replaced by the alternative that fits
 * `values` (what is there now, in every row for a cell). Left as it is, so that it becomes a JSON field, when they contradict every alternative. `at` names
 * the place, for `ctx.was` / `ctx.now`.
 */
function shapeOf(raw: JsonSchema, ctx: Ctx, values: unknown[], at: string, depth = 0): JsonSchema {
	const { s } = unwrap(raw, ctx.root);
	const key = (['anyOf', 'oneOf'] as const).find((k) => Array.isArray(s[k]));
	if (!ctx.first || !key || depth > 20 || choices(s)) return s;
	const { [key]: alts, ...outer } = s;
	const forms = (alts as unknown[]).map((a) => deref(a, ctx.root)).filter((a): a is JsonSchema => !!a && a.type !== 'null');
	// alternatives beside a shape of its own (`properties`, or a `type` they do not repeat) only constrain it
	if (outer.properties || outer.items || (humanType(outer) && !forms.some(humanType))) return shapeOf(outer, ctx, values, at, depth + 1);
	const place = `${at}#${depth}`;
	const before = ctx.was?.get(place);
	const i = before === -1 ? -1 : alternativeFor(forms, values.filter((v) => v !== undefined && v !== null), ctx.root, before);
	ctx.now.set(place, i);
	if (i < 0) return s;
	return shapeOf({ ...forms[i], ...outer }, ctx, values, at, depth + 1);
}

/** Whether the place `at` is a JSON field because of what it holds (`bad`), or held when its field was first made. */
function asJson(ctx: Ctx, at: string, bad: boolean): boolean {
	const place = `${at}#json`;
	if (bad || ctx.was?.has(place)) ctx.now.set(place, 1);
	return ctx.now.has(place);
}

/** The field for one non-object schema (`rows` sub-fields use it too, passing `inRow`). `at` names its place, as in `shapeOf`. */
function leafOf(raw: JsonSchema, name: string, key: string, required: boolean, ctx: Ctx, values: unknown[], at: string, inRow: boolean): { field: FormField; conv: Conv } {
	const s = shapeOf(raw, ctx, values, at);
	const label: string = typeof s.title === 'string' ? s.title : key;
	const base = { name, label, ...(typeof s.description === 'string' ? { hint: s.description } : {}), ...(s.readOnly === true ? { disabled: () => true } : {}) };
	const json = (): { field: FormField; conv: Conv } => ({
		field: { ...base, type: 'json', required, ...('$ref' in s ? {} : { schema: s }) },
		conv: same
	});
	const t = humanType(s);
	const pick = choices(s);
	const min = (n: unknown) => (typeof n === 'number' ? n : undefined);
	let out: { field: FormField; conv: Conv };

	if (pick) {
		out = {
			field: { ...base, type: 'select', options: pick.options, required },
			conv: {
				from: (v) => (primitive(v) ? String(v) : undefined), to: (v) => (typeof v === 'string' ? pick.values.get(v) : undefined),
				// `"1"` is not the option `1`, but would look like it
				holds: (v) => primitive(v) && (!pick.values.has(String(v)) || pick.values.get(String(v)) === v)
			}
		};
	} else if (Array.isArray(s.anyOf) || Array.isArray(s.oneOf) || Array.isArray(s.allOf) || '$ref' in s || Array.isArray(s.type) || t === undefined) {
		out = json();
	} else if (t === 'string') {
		const long = s.format === 'textarea' || s['x-truss-control'] === 'textarea' || (typeof s.maxLength === 'number' && s.maxLength > 200);
		const date = s.format === 'date';
		const dt = s.format === 'date-time';
		const inputType = s.format === 'email' ? 'email' : s.format === 'uri' || s.format === 'url' ? 'url' : s['x-truss-control'] === 'password' || s.format === 'password' ? 'password' : 'text';
		const field: FormField = date ? { ...base, type: 'date', required } : dt ? { ...base, type: 'datetime', required } : long ? { ...base, type: 'textarea', required } : { ...base, type: 'text', inputType, required };
		const pattern = date ? /^(\d{4}-\d{2}-\d{2})?$/ : dt ? /^(\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}.*)?)?$/ : undefined;
		out = { field, conv: { from: dt ? (v) => text(v)?.slice(0, 16).replace(' ', 'T') : text, to: emptyToUnset, holds: (v) => typeof v === 'string' && (!pattern || pattern.test(v)) } };
	} else if (t === 'number' || t === 'integer') {
		out = {
			field: { ...base, type: 'number', required, min: min(s.minimum), max: min(s.maximum), step: t === 'integer' ? Math.max(1, Math.round(min(s.multipleOf) ?? 1)) : (min(s.multipleOf) ?? 'any') },
			conv: { from: (v) => (typeof v === 'number' ? v : undefined), to: emptyToUnset }
		};
	} else if (t === 'boolean') {
		out = {
			field: { ...base, type: s['x-truss-control'] === 'checkbox' ? 'checkbox' : 'switch' },
			// a switch cannot be "unset": it is left out only while off, optional, without default, and absent from the original. One that was null is off, and
			// holds null until it is touched
			conv: { from: (v) => (typeof v === 'boolean' || v === null ? v : undefined), to: (v, orig) => (v === true || required || orig !== undefined || s.default !== undefined ? (v ?? undefined) : undefined) }
		};
	} else if (t === 'array' && !inRow) {
		out = arrayOf(s, base, required, ctx, values.flatMap((v) => (Array.isArray(v) ? v : [])), at) ?? json();
	} else {
		out = json();
	}
	const refuses = (v: unknown) => validateSchema(alone(raw, ctx.root), v).length > 0;
	const noNull = refuses(null), noBlank = refuses('');
	const none = (v: unknown) => (v === null && noNull) || (v === '' && noBlank && out.field.type !== 'json');
	// a value the control cannot hold is JSON text, so it shows, and can be corrected
	if (asJson(ctx, at, values.some((v) => v !== undefined && v !== null && !none(v) && !(out.conv.holds ? out.conv.holds(v) : out.conv.from(v) !== undefined)))) out = json();
	const { from } = out.conv;
	out.conv = { ...out.conv, none, nullable: !noNull, from: (v) => (v === null && noNull ? undefined : from(v)) };
	// null is an answer where it is allowed: the control that shows it is empty, and may be
	if (!noNull && values.includes(null)) {
		if (required && 'required' in out.field) out.field.required = false;
		if (out.field.type === 'rows') out.field.min = undefined;
	}
	const dflt = s.default;
	if (dflt !== undefined && out.field.type !== 'json') {
		const flat = out.conv.from(dflt);
		if (flat !== undefined) (out.field as { default?: unknown }).default = flat;
	}
	return out;
}

function arrayOf(s: JsonSchema, base: Record<string, unknown>, required: boolean, ctx: Ctx, values: unknown[], at: string): { field: FormField; conv: Conv } | undefined {
	const items = deref(s.items, ctx.root);
	if (!items) return undefined;
	const minItems = typeof s.minItems === 'number' ? s.minItems : 0;
	const need = required && minItems > 0;
	const unwrapped = shapeOf(items, ctx, values, `${at}[]`);
	const pick = choices(unwrapped);
	if (pick) {
		return {
			field: { ...base, type: 'multiselect', label: base.label as string, name: base.name as string, options: pick.options, required: need },
			conv: {
				from: (v) => (Array.isArray(v) ? v.map(String) : undefined),
				// a value that is not an option stays until it is taken out
				to: (v, orig) => listOut(((v as string[]) ?? []).map((x) => (pick.values.has(x) ? pick.values.get(x) : Array.isArray(orig) ? orig.find((o) => String(o) === x) : undefined)).filter((x) => x !== undefined), orig, minItems),
				holds: (v) => Array.isArray(v) && new Set(v.map(String)).size === v.length && v.every((x) => primitive(x) && (!pick.values.has(String(x)) || pick.values.get(String(x)) === x))
			}
		};
	}
	if (humanType(unwrapped) === 'string' && !('$ref' in unwrapped) && !Array.isArray(unwrapped.anyOf)) {
		const own = s['x-truss-separators'];
		const separators: readonly string[] | undefined = Array.isArray(own) && own.length && own.every((x) => typeof x === 'string') ? own : ctx.separators;
		return {
			field: { ...base, type: 'tags', label: base.label as string, name: base.name as string, required: need, allowDuplicates: s.uniqueItems !== true, ...(separators ? { separators: [...separators] } : {}) },
			conv: { from: (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : undefined), to: (v, orig) => listOut((v as string[]) ?? [], orig, minItems), holds: (v) => Array.isArray(v) && v.every((x) => typeof x === 'string') }
		};
	}
	if (humanType(unwrapped) === 'object' && isObj(unwrapped.properties) && Object.keys(unwrapped.properties).length) {
		const req: string[] = Array.isArray(unwrapped.required) ? unwrapped.required : [];
		const subs = Object.entries(unwrapped.properties).map(([k, p]) => {
			const sub = deref(p, ctx.root) ?? (isObj(p) ? p : {});
			const { field, conv } = leafOf(sub, k, k, req.includes(k), ctx, values.map((v) => dig(v, [k])), `${at}[]${JSON.stringify(k)}`, true);
			return { k, field: field as RowField, conv };
		});
		const toRow = (row: Record<string, unknown>, orig: unknown, nulls?: boolean) => {
			const o: Record<string, unknown> = isObj(orig) ? { ...orig } : {};
			for (const { k, conv } of subs) {
				const j = jsonOf(conv, row[k], isObj(orig) ? orig[k] : undefined, nulls);
				if (j === undefined) delete o[k]; else o[k] = j;
			}
			return o;
		};
		const fromRow = (r: Record<string, unknown>) => Object.fromEntries(subs.flatMap(({ k, field, conv }) => {
			// null where a new row would show the default: the cell is empty
			const f = r[k] === null && conv.nullable && field.default !== undefined && field.type in EMPTY ? EMPTY[field.type] : conv.from(r[k]);
			return f === undefined ? [] : [[k, f]];
		}));
		const content = (row: Record<string, unknown>) => JSON.stringify(subs.map(({ k }) => (isBlank(row[k]) ? null : row[k])));
		/**
		 * The index in `left` of the newer version of each marked row that is not in `orig` as it was: the only one with the cells the row had, or has now, that also
		 * has a value no cell shows (an `id`) in common with it, one that no other row has.
		 */
		const renewed = (rows: Record<string, unknown>[], marks: (RowOrigin | undefined)[], from: (object | undefined)[], orig: unknown[], left: Map<string, number[]>): (number | undefined)[] => {
			const hidden = (o: object) => Object.entries(o).filter(([k]) => !subs.some((x) => x.k === k)).map((e) => JSON.stringify(e));
			const count = (list: object[]) => {
				const out = new Map<string, number>();
				for (const o of list) for (const h of hidden(o)) out.set(h, (out.get(h) ?? 0) + 1);
				return out;
			};
			const there = count(orig.filter(isObj)), marked = count(marks.filter((m) => !!m));
			return rows.map((row, n) => {
				const m = marks[n];
				if (!m || from[n]) return undefined;
				const own = hidden(m);
				const telling = own.filter((h) => there.get(h) === 1 && marked.get(h) === 1);
				const like = [...new Set([content(fromRow(m as Record<string, unknown>)), content(row)])].flatMap((c) => left.get(c) ?? []);
				const fit = like.filter((i) => !own.length || hidden(orig[i] as object).some((h) => telling.includes(h)));
				return fit.length === 1 ? fit[0] : undefined;
			});
		};
		/**
		 * For each row, the original row it came from, which gives it the keys no cell shows. Its mark says which; when `orig` is newer than the mark, that row as it
		 * is in `orig`, if it can be told (`renewed`), else the marked row itself. A row without a mark (copied, or written by hand)
		 * is matched by its content, unless several could be meant, else by its place, unless rows were taken out: no row gets the keys of another one.
		 */
		const origins = (rows: Record<string, unknown>[], orig: unknown[]): (object | undefined)[] => {
			const marks = rows.map(rowOrigin);
			/** The original rows that are not taken yet, by index. */
			const left = new Map(orig.flatMap((o, i) => (isObj(o) ? [[i, o] as const] : [])));
			const piles = (key: (o: Record<string, unknown>) => string) => {
				const out = new Map<string, number[]>();
				for (const [i, o] of left) {
					const k = key(o);
					if (!out.get(k)?.push(i)) out.set(k, [i]);
				}
				return out;
			};
			const whole = piles((o) => JSON.stringify(o));
			const take = (i = -1) => {
				const o = left.get(i);
				left.delete(i);
				return o;
			};
			const from = marks.map((m) => (m ? take(whole.get(JSON.stringify(m))?.shift()) : undefined));
			const cells = (o: object) => content(fromRow(o as Record<string, unknown>));
			if (marks.some((m, n) => m && !from[n])) renewed(rows, marks, from, orig, piles(cells)).forEach((i, n) => { from[n] ??= take(i); });
			const like = piles(cells);
			const open = rows.map((r, n) => (marks[n] === undefined ? content(r) : undefined));
			const wanted = new Map<string | undefined, number>();
			for (const c of open) wanted.set(c, (wanted.get(c) ?? 0) + 1);
			const found = open.map((c, n) => {
				if (c === undefined) return from[n] ?? marks[n] ?? undefined;
				const pile = like.get(c) ?? [];
				const enough = pile.length <= wanted.get(c)!;
				wanted.set(c, wanted.get(c)! - 1);
				return take(enough ? pile.shift() : undefined);
			});
			return found.map((o, n) => o ?? (marks[n] === undefined && rows.length >= orig.length ? left.get(n) : undefined));
		};
		return {
			field: {
				...base, type: 'rows', label: base.label as string, name: base.name as string, required: need, fields: subs.map((x) => x.field),
				min: minItems || undefined, max: typeof s.maxItems === 'number' ? s.maxItems : undefined, rowLabel: (typeof unwrapped.title === 'string' ? unwrapped.title : 'row').toLowerCase()
			},
			conv: {
				own: true,
				holds: (v) => Array.isArray(v) && v.every(isObj),
				from: (v) => (Array.isArray(v) ? v.flatMap((r) => (isObj(r) ? [markRow(fromRow(r), r)] : [])) : undefined),
				to: (v, orig, nulls) => {
					const rows = (v as Record<string, unknown>[]) ?? [];
					const from = Array.isArray(orig) ? origins(rows, orig) : [];
					return listOut(rows.map((row, i) => toRow(row, from[i] && JSON.parse(JSON.stringify(from[i])), nulls)), orig, minItems);
				}
			}
		};
	}
	return undefined;
}

/**
 * Maps a JSON Schema (draft 2020-12 / draft-07 subset) to `<FormDialog>` fields, plus `toValue` / `toFlat` to convert between the nested
 * value and the form's flat values. Pure: nothing is rendered.
 *
 * - `string` -> text (`format: email` / `uri` set the input type, `password`; `date` -> date, `date-time` -> datetime; `format: textarea`, `x-truss-control: "textarea"` or `maxLength > 200` -> textarea)
 * - `number` / `integer` -> number (`minimum`, `maximum`, `multipleOf` as the step; integers step by 1, other numbers are not rounded); `boolean` -> switch (`x-truss-control: "checkbox"` -> checkbox)
 * - `enum`, `const`, `oneOf` of `const`s (with `title`) -> select; `array` of those -> multiselect; `array` of strings -> tags (`x-truss-separators: ["Enter"]`, or the option `listSeparators`, chooses what ends a tag)
 * - `array` of objects with `properties` -> rows (`minItems`, `maxItems`); sub-properties that are not simple values become JSON sub-fields
 * - `object` with `properties` -> its fields with dotted names (`config.url`) under a `section` heading; scalars come before nested objects at each level
 * - `anyOf` / `oneOf` of `[X, null]` and `type: [X, "null"]` -> X, optional; `required`, `title`, `description`, `default` and `readOnly` (disabled) are carried over
 * - `null` and `""` stand for no value where the schema does not allow them; a value its control cannot hold otherwise (a string where the schema has a number) -> a `json` field, so it shows and can be corrected
 * - anything else (other `anyOf` / `oneOf` / `allOf`, an unresolved `$ref`, a free-form map, an unknown or missing `type`, arrays of anything else) -> a `json` field;
 *   with `alternatives: 'first'` an `anyOf` / `oneOf` gets the controls of one of its alternatives (see `SchemaFieldsOptions`)
 *
 * A field is named by its path, the keys joined with dots (`config.url`), and carries the keys in `path`. A key that contains a dot itself (`"host.max_pages"`)
 * is named as it is, unless that is also the name of another field (a nested `host: { max_pages }`): then its dots are escaped, `host\.max_pages`.
 *
 * Local `$ref`s (`#/$defs/x`, `#/definitions/x`) are followed. Every field also gets a `validate` for its own constraints; `validateSchema` checks the whole value.
 */
export function schemaToFields(schema: JsonSchema, options: SchemaFieldsOptions = {}): SchemaFields {
	const { fields, toValue, toFlat } = buildFields(schema, options);
	return { fields, toFlat, toValue: (flat, original) => toValue(flat, original, true) };
}

type BuiltFields = Omit<SchemaFields, 'toValue'> & {
	/** Leaves out a `null` of `original` that the schema does not allow, where the field is empty; with `nulls` it stays, as `schemaToFields` promises. */
	toValue: (flat: Record<string, any>, original?: unknown, nulls?: boolean) => unknown;
	taken: ReadonlyMap<string, number>;
};

/**
 * @internal `schemaToFields`, plus which alternatives it took (`taken`). Pass that as `was` when the fields are built again for another value of the same schema:
 * the alternative being edited then stays as long as the value does not say otherwise.
 */
export function buildFields(schema: JsonSchema, options: SchemaFieldsOptions, was?: ReadonlyMap<string, number>): BuiltFields {
	const root = schema;
	const ctx: Ctx = { root, first: options.alternatives === 'first', was, now: new Map(), separators: options.listSeparators };
	const omit = new Set(options.omit);
	const leaves: Leaf[] = [];
	const spots: Spot[] = [];
	const objects: { path: string[]; required: boolean; nullable: boolean; /** `{}` is valid. */ bare: boolean }[] = [];

	const addLeaf = ({ raw, path, key, required, must, section }: Spot, name: string) => {
		if (omit.has(name) || (path.length && omit.has(path.map(escapeKey).join('.')))) return;
		const now = dig(options.value, path);
		const { field, conv } = leafOf(raw, name, key, required, ctx, [now], JSON.stringify(path), false);
		const given = conv.from(now);
		const f = field as FormField & { default?: unknown; section?: string; validate?: unknown };
		if (given !== undefined) f.default = given;
		else if (now === null && conv.nullable) delete f.default; // empty, not the schema's default
		if (section) f.section = section;
		f.path = path;
		const s = shapeOf(raw, ctx, [now], JSON.stringify(path));
		if (f.type !== 'json' && f.type !== 'rows') {
			f.validate = (v: unknown) => {
				const j = jsonOf(conv, v, now);
				const message = j === undefined || (j === null && conv.nullable) ? undefined : validateSchema(s, j)[0]?.message;
				// what the chosen alternative refuses, another one may accept
				return message && ctx.first && !validateSchema(alone(raw, root), j).length ? undefined : message;
			};
		}
		leaves.push({ name, path, field: f, conv, must });
	};

	/** Whether `s` is an object with a field per property, and what is there now is (or can become) one. */
	const nests = (s: JsonSchema | undefined, path: string[]) => {
		const now = dig(options.value, path);
		const room = now === undefined || now === null || now === '' || isObj(now) || (!path.length && Array.isArray(now) && !now.length);
		return !!s && humanType(s) === 'object' && isObj(s.properties) && Object.keys(s.properties).length > 0 && !asJson(ctx, JSON.stringify(path), !room);
	};
	const walk = (raw: JsonSchema, path: string[], required: boolean, must: boolean, sections: string[], idle = false) => {
		const resolved = deref(raw, root);
		const s = resolved && shapeOf(resolved, ctx, [dig(options.value, path)], JSON.stringify(path));
		if (s && nests(s, path) && !Array.isArray(s.anyOf) && !Array.isArray(s.oneOf)) {
			const nullable = !validateSchema(alone(resolved!, root), null).length;
			objects.push({ path, required, nullable, bare: !validateSchema(alone(resolved!, root), {}).length });
			// nothing is asked of an object that is null, and may stay so (`toValue` leaves it); once it holds something, `validateSchema` asks for the rest
			const unasked = idle || (nullable && dig(options.value, path) === null);
			const req: string[] = Array.isArray(s.required) ? s.required : [];
			const entries = Object.entries(s.properties).map(([k, p]) => ({ k, p: deref(p, root) ?? (isObj(p) ? p : undefined) }));
			const isObject = ({ k, p }: { k: string; p: JsonSchema | undefined }) => {
				const c = p && shapeOf(p, ctx, [dig(options.value, [...path, k])], JSON.stringify([...path, k]));
				return nests(c, [...path, k]);
			};
			const scalars = entries.filter((e) => !isObject(e));
			const nested = entries.filter(isObject);
			for (const { k, p } of [...scalars, ...nested]) {
				const child = [...path, k];
				const isReq = required && req.includes(k);
				if (nested.some((e) => e.k === k)) {
					const t = typeof p!.title === 'string' ? p!.title : k;
					walk(p!, child, isReq, req.includes(k), [...sections, t], unasked);
				} else spots.push({ raw: p ?? {}, path: child, key: k, required: isReq && !unasked, must: req.includes(k), section: sections.join(' / ') || undefined });
			}
			return;
		}
		spots.push({ raw: resolved ?? raw, path, key: path[path.length - 1] ?? 'value', required: required && !idle, must, section: sections.join(' / ') || undefined });
	};
	walk(schema, [], true, true, []);
	const names = namesOf(spots);
	spots.forEach((s, i) => addLeaf(s, names[i]));

	const toFlat = (value: unknown) => {
		const flat: Record<string, any> = {};
		for (const l of leaves) {
			const f = l.conv.from(dig(value, l.path));
			if (f !== undefined) flat[l.name] = f;
		}
		return flat;
	};
	const toValue = (flat: Record<string, any>, original?: unknown, nulls = false) => {
		const rootLeaf = leaves.length === 1 && leaves[0].path.length === 0 ? leaves[0] : undefined;
		// copies: the result shares nothing with `original`
		const copy = () => (original === undefined ? undefined : JSON.parse(JSON.stringify(original)));
		const was = copy();
		if (rootLeaf) return jsonOf(rootLeaf.conv, flat[rootLeaf.name], was, nulls);
		const out: Record<string, any> = isObj(original) ? copy() : {};
		const under = (l: Leaf, path: string[]) => path.every((k, i) => l.path[i] === k);
		// a nested object that was null, and may be, stays null until one of its fields holds something else than at first
		const untouched = objects.filter((o) => o.path.length && o.nullable && dig(was, o.path) === null && leaves.filter((l) => under(l, o.path)).every((l) => {
			const first = (l.field as { default?: unknown }).default;
			return first === undefined ? isBlank(flat[l.name]) : flat[l.name] === undefined || equal(flat[l.name], first);
		}));
		const live = leaves.filter((l) => !untouched.some((o) => under(l, o.path)));
		for (const l of live) {
			const j = jsonOf(l.conv, flat[l.name], dig(was, l.path), nulls);
			const parent = l.path.slice(0, -1).reduce<Record<string, any>>((a, k) => (isObj(a[k]) ? a[k] : (a[k] = {})), out);
			const last = l.path[l.path.length - 1];
			if (j === undefined) delete parent[last]; else parent[last] = j;
		}
		// optional nested objects that ended up empty (and were not there before) are left out, deepest first
		for (const o of [...objects].sort((a, b) => b.path.length - a.path.length)) {
			if (!o.path.length || o.required || (has(original, o.path) && (dig(original, o.path) !== null || o.nullable || o.bare || nulls))) continue;
			const node = dig(out, o.path);
			if (isObj(node) && !Object.keys(node).length) delete (dig(out, o.path.slice(0, -1)) as Record<string, any>)[o.path[o.path.length - 1]];
		}
		// a switch that is off in an optional object that is there after all, and needs it
		for (const l of live) {
			const parent = dig(out, l.path.slice(0, -1));
			const key = l.path[l.path.length - 1];
			if (l.must && (l.field.type === 'switch' || l.field.type === 'checkbox') && flat[l.name] === false && isObj(parent) && parent[key] === undefined) parent[key] = false;
		}
		return out;
	};

	return { fields: leaves.map((l) => l.field), toValue, toFlat, taken: ctx.now };
}

/**
 * The form field name an issue belongs to: the longest prefix of `path` that is a field (`config.url`), or a sub-field of a row (`steps.0.name`).
 * `undefined` when no field shows it. Pass the issue itself, or its `keys`, to match key by key, which stays exact when a key contains a dot; a string is
 * compared with the field names.
 */
export function fieldKeyFor(fields: readonly FormField[], path: string | readonly string[] | SchemaIssue): string | undefined {
	if (typeof path !== 'string') {
		const issue = 'path' in path ? path : undefined;
		const keys = issue ? issue.keys : (path as readonly string[]);
		return keys ? fieldByKeys(fields, keys) : fieldKeyFor(fields, issue!.path);
	}
	const parts = path.split('.');
	for (let n = parts.length; n > 0; n--) {
		const k = parts.slice(0, n).join('.');
		if (fields.some((f) => f.name === k)) return k;
		const row = fields.find((f) => f.type === 'rows' && k.startsWith(`${f.name}.`));
		if (row && row.type === 'rows') {
			const rest = k.slice(row.name.length + 1).split('.');
			if (rest.length === 2 && /^\d+$/.test(rest[0]) && row.fields.some((s) => s.name === rest[1])) return k;
		}
	}
	return undefined;
}

/**
 * @internal Whether the user cannot do anything about an issue of `next`: its field (or cell) is disabled, and still holds what `original` gave it. `flat` are the
 * form values, their rows marked with where they came from; `disabled` says that the whole form is.
 */
export function beyondReach(fields: readonly FormField[], { keys }: Required<SchemaIssue>, flat: Record<string, any>, next: unknown, original: unknown, disabled = false): boolean {
	const f = fields.find((x) => x.path?.every((k, i) => k === keys[i]));
	if (!f) return false;
	const at = keys.slice(f.path!.length);
	const row = f.type === 'rows' && at.length ? (flat[f.name]?.[+at[0]] as Record<string, unknown> | undefined) : undefined;
	const cell = row && f.type === 'rows' ? f.fields.find((s) => s.name === at[1]) : undefined;
	if (!disabled && !f.disabled?.(flat) && !cell?.disabled?.(row!)) return false;
	const from = row && rowOrigin(row);
	if (from === null) return false; // a new row
	const before = from ? dig(from, at.slice(1)) : dig(original, keys);
	const now = dig(next, keys);
	return now === undefined ? isBlank(before) : equal(now, before); // a `null` that is not allowed is left out
}

/** `fieldKeyFor` for a path given as keys. A field that does not come from `schemaToFields` has no `path`: its name is compared with the joined keys. */
function fieldByKeys(fields: readonly FormField[], keys: readonly string[]): string | undefined {
	const at = (f: FormField, n: number) => (f.path ? f.path.length === n && f.path.every((k, i) => k === keys[i]) : f.name === keys.slice(0, n).join('.'));
	for (let n = keys.length; n > 0; n--) {
		const f = fields.find((x) => at(x, n));
		if (f) return f.name;
		const row = fields.find((x) => x.type === 'rows' && n > 1 && at(x, n - 2));
		if (row?.type === 'rows' && /^\d+$/.test(keys[n - 2]) && row.fields.some((s) => s.name === keys[n - 1])) return `${row.name}.${keys[n - 2]}.${keys[n - 1]}`;
	}
	return undefined;
}
