<script lang="ts">
	import { useLabels } from '../labels.js';
	import { tick, untrack, type Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import FormFields from './internal/FormFields.svelte';
	import { FIELDS_DEFAULTS, type FormFieldsLabels } from './form-labels.js';
	import { FormState } from '../form-state.svelte.js';
	import { beyondReach, buildFields, fieldKeyFor, validateSchema, type JsonSchema, type SchemaFieldsOptions } from '../schema.js';
	import type { JsonEditorContext } from '../form.js';

	/**
	 * The fields of a JSON Schema (draft 2020-12 / draft-07 subset) inline, next to the other fields of your own form or page: no dialog, no `<form>` and no
	 * buttons. `value` is the nested object, updated on every edit. The controls are those of `SchemaForm` (see `schemaToFields` for the mapping): text,
	 * numbers, switches, selects for `enum` and `oneOf` of `const`s (with their `title`), multiselects, tags, rows, and nested objects as sections. An `anyOf` / `oneOf`
	 * gets the controls of the alternative the value belongs to (see `SchemaFieldsOptions`), and what no control can show is JSON text (`JsonControl`).
	 *
	 * An edit changes what was edited: every other value stays exactly as it was, also one the schema does not allow (it shows an error).
	 * Only `null` where the schema does not allow it means "not set": the first edit writes the field's default, `false` for a switch, or leaves the property
	 * out. An optional field left
	 * empty is left out of `value`, and keys the schema does not describe are kept. A field shows what is wrong with it once the
	 * focus has left it, or after `validate()`; `errors` (by path, from a server) show at once, until the field is edited. Before you save, call
	 * `validate()` (through `bind:this`): it returns whether everything is valid, else shows every error and focuses the first.
	 */
	let {
		schema,
		value = $bindable(),
		errors,
		valid = $bindable(),
		onchange,
		options,
		listSeparators,
		disabled = false,
		headingLevel = 3,
		testid = 'schema',
		jsonEditor,
		labels,
		class: klass,
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'class' | 'onchange'> & {
		/** The JSON Schema describing `value`. `title` and `description` per property become labels and hints. A schema with other content starts the fields over. */
		schema: JsonSchema;
		/**
		 * The nested value. Bindable. Every edit writes a new object. The schema's `default`s are shown, but written only with the first edit or by `validate()`, so
		 * mounting never changes your data. Set it from outside at any time: the fields that differ are updated. A field
		 * that became JSON text, for a value its control could not hold, stays that. To edit another record, wrap the component in `{#key id}`.
		 */
		value?: any;
		/** Messages by dotted path (`config.url`, `steps.0.op`), e.g. from the server after a save. They show at once, each until its field is edited or `validate()` runs; pass a new object to show them again. One that belongs to no field shows below the fields. */
		errors?: Record<string, string | undefined>;
		/**
		 * Whether `value` as it is bound is valid now, shown errors or not (`errors` does not count). Written by the component: use it with `bind:valid`. A value that
		 * lacks something the fields already show (a required switch that is off, a required field with a `default`) is not valid until that is written to it, by the
		 * first edit or by `validate()`. What is wrong in a disabled field (`readOnly`, or `disabled` for all) whose value the user did not change does not count, as the
		 * user could not correct it. So to save, call `validate()` rather than disable the button while this is false.
		 */
		valid?: boolean;
		/** Called with the new value after every edit by the user, once `value` is updated. Not called while a JSON field does not parse, nor for changes to `value` from outside. */
		onchange?: (value: any) => void;
		/** Options of `schemaToFields`: `omit` leaves fields out, `alternatives: 'json'` edits every `anyOf` / `oneOf` as JSON. */
		options?: Omit<SchemaFieldsOptions, 'value'>;
		/**
		 * What ends a value in every list field (an `array` of strings, a `TagInput`), nested ones too: keys and characters, as `TagInput`'s `separators`. E.g.
		 * `['Enter']`, so that "Augusta, Georgia" is one value, typed or pasted. A property's own `x-truss-separators` in the schema wins; the prop wins over `options.listSeparators`. Default: `[',', 'Enter']`.
		 */
		listSeparators?: readonly string[];
		/** Disables every field. */
		disabled?: boolean;
		/** Level of the section headings of nested objects. */
		headingLevel?: 2 | 3 | 4 | 5 | 6;
		/** Prefix of the test ids: `<testid>-field-<dotted.path>`. */
		testid?: string;
		/** The code editor for JSON fields on desktop (see `FormDialog`'s `jsonEditor`). */
		jsonEditor?: Snippet<[JsonEditorContext]>;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. They are read under the name `FormDialog`, so what `configureLabels` sets for it applies here too. */
		labels?: Partial<FormFieldsLabels>;
		/** Extra class for the root `<div>`, which also takes the other attributes. */
		class?: string;
	} = $props();
	const L = useLabels('FormDialog', FIELDS_DEFAULTS, () => labels);
	const uid = $props.id();

	const build = (was?: ReadonlyMap<string, number>) => buildFields(schema, { alternatives: 'first', ...options, listSeparators: listSeparators ?? options?.listSeparators, value: $state.snapshot(value) }, was);
	// written out again only when `schema`, `options` or `listSeparators` change, not on every edit
	const signature = $derived(JSON.stringify([schema, options, listSeparators]));
	const form = new FormState({ fields: () => built.fields, testid: () => testid, required: (l) => L.required(l), edited: push });

	let built = $state.raw(build());
	// the value the fields were built from: what it has beside the schema is kept, and so are its nulls
	let origin: unknown = $state.raw($state.snapshot(value));
	// what `value` and the schema were when they were last read (or written) here, to tell a change from outside
	let known = JSON.stringify(untrack(() => value));
	let schemaKnown = untrack(() => signature);
	/** `validate()` ran: every error shows. */
	let all = $state(false);
	/** Messages of `errors` that belong to no field. */
	let loose = $state.raw<string[]>([]);

	function take(given: typeof errors) {
		const own: Record<string, string> = { ...form.jsonBad };
		const others: string[] = [];
		for (const [path, message] of Object.entries(given ?? {})) {
			if (!message) continue;
			const key = fieldKeyFor(built.fields, path);
			if (key) own[key] ??= message;
			else others.push(path ? `${path}: ${message}` : message);
		}
		form.errors = own;
		loose = others;
	}
	// also on the server
	form.reset();
	untrack(() => take(errors));

	$effect.pre(() => {
		const now = JSON.stringify(value), schemaNow = signature;
		untrack(() => {
			if (schemaNow === schemaKnown && now === known) return;
			known = now;
			origin = $state.snapshot(value);
			built = build(schemaNow === schemaKnown ? built.taken : undefined);
			if (schemaNow === schemaKnown) return form.refill();
			schemaKnown = schemaNow;
			all = false;
			form.reset();
			take(errors);
		});
	});
	// a new object shows its messages again, also when they are the same; so does a change inside a reactive one
	let seen = untrack(() => [errors, JSON.stringify(errors)]);
	$effect.pre(() => {
		const given = [errors, JSON.stringify(errors)];
		if (given.every((x, i) => x === seen[i])) return;
		seen = given;
		untrack(() => take(errors));
	});

	const flat = $derived(form.flat());
	/** The value as the fields show it. */
	const next = $derived(built.toValue(flat, origin));
	function write() {
		const now = JSON.stringify(next);
		if (now === known) return false;
		known = now;
		value = next;
		return true;
	}
	function push() {
		if (write()) onchange?.(next);
	}

	const issuesOf = (v: unknown, was: unknown) => validateSchema(schema, v).filter((i) => !beyondReach(built.fields, i, flat, v, was, disabled));
	/** What is wrong, shown or not: by field key, and what no field shows. */
	const problems = $derived.by(() => {
		const own: Record<string, string> = {};
		for (const e of form.entries()) {
			const m = e.off || disabled ? form.jsonBad[e.key] : form.problem(e.f, e.key, e.scope);
			if (m) own[e.key] = String(m);
		}
		const others: string[] = [];
		const issues = issuesOf(next, origin).map((i) => ({ ...i, key: fieldKeyFor(built.fields, i) }));
		for (const i of issues) if (i.key) own[i.key] ??= i.message;
		for (const i of issues) {
			// a problem of a whole object ("does not match any allowed shape") that one of its fields explains is not repeated
			if (i.key || built.fields.some((f) => i.keys.every((k, n) => f.path?.[n] === k) && Object.keys(own).some((k) => k === f.name || k.startsWith(`${f.name}.`)))) continue;
			others.push(i.path ? `${i.path}: ${i.message}` : i.message);
		}
		return { own, others };
	});
	const ok = $derived(!Object.keys(problems.own).length && !problems.others.length);
	/** The bound value is what the fields show, or at least valid as it is. */
	const bound = $derived(JSON.stringify(value) === JSON.stringify(next) || !issuesOf($state.snapshot(value), next).length);
	$effect.pre(() => { valid = ok && bound; });

	const errorOf = (key: string) => form.errors[key] ?? (all || form.left[key] ? problems.own[key] : undefined);
	const bottom = $derived([...loose, ...(all ? problems.others : [])]);
	const announcement = $derived.by(() => {
		const list = all ? [...Object.values(problems.own), ...problems.others] : [];
		return list.length ? L.errors(list.length, list) : '';
	});

	/** The focus left a field (or a whole `rows` group): from now on it shows its error. */
	function leave(e: FocusEvent) {
		const to = e.relatedTarget as Node | null;
		for (let w = (e.target as Element).closest<HTMLElement>('[data-field]'); w; w = w.parentElement!.closest<HTMLElement>('[data-field]'))
			if (!w.contains(to)) form.left[w.dataset.field!] = true;
	}

	/**
	 * Checks everything: shows every error and moves the focus to the first field with one. Returns whether the value is valid, leaving out what is wrong in a
	 * disabled field whose value the user did not change; `value` then also holds the schema's defaults that the fields show. Errors passed in `errors` are
	 * cleared, so a save can be tried again.
	 */
	export function validate(): boolean {
		form.errors = { ...form.jsonBad };
		loose = [];
		all = !ok;
		write();
		if (ok) return true;
		const bad = form.entries().find((e) => problems.own[e.key]);
		if (bad) void tick().then(() => form.controlOf(bad.key)?.focus());
		return false;
	}
</script>

<div {...rest} bind:this={form.root} class={['sf', klass]} onfocusout={(e) => { leave(e); rest.onfocusout?.(e); }}>
	<FormFields {form} labels={L} {uid} {errorOf} {disabled} {headingLevel} {jsonEditor} />
	{#if bottom.length}<div class="fail" role="alert">{#each bottom as m, i (i)}<p>{m}</p>{/each}</div>{/if}
	<div class="sr" role="status" aria-live="polite">{announcement}</div>
</div>

<style>
	.sf { position: relative; display: flex; flex-direction: column; gap: 14px; min-width: 0; }
	.fail { color: var(--tr-danger); font-size: 0.875rem; overflow-wrap: anywhere; }
	.fail p { margin: 0; }
	.sr { position: absolute; top: 0; left: 0; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
</style>
