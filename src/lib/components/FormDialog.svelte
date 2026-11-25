<script module lang="ts">
	import type { JsonControlLabels } from './JsonControl.svelte';
	export type FormDialogLabels = {
		/** Text of the Next button (when no `nextLabel` is given). */
		next: string;
		/** Text of the Back button (when no `backLabel` is given). */
		back: string;
		/** Text of the submit button (when no `submitLabel` is given). */
		submit: string;
		/** Text of the cancel button (when no `cancelLabel` is given). */
		cancel: string;
		/** The error of a required field left empty, from the field's label. */
		required: (label: string) => string;
		/** The live-region summary of the validation errors: the count, then the messages. */
		errors: (count: number, messages: string[]) => string;
		/** Text of the button that re-derives a field. */
		resetToDerived: string;
		/** Accessible name of the button that re-derives a field, from the field's label. */
		resetField: (label: string) => string;
		/** Accessible name of a row of a rows field, from the field's label and the row number (1-based). */
		row: (label: string, n: number) => string;
		/** What one row is called in button names (when the field has no `rowLabel`). */
		rowName: string;
		/** Text of the button that removes a row. */
		remove: string;
		/** Accessible name of the button that removes a row, from the field's label and the row number (1-based). */
		removeRow: (label: string, n: number) => string;
		/** Text and accessible name of the button that adds a row (when the field has no `addLabel`), from the field's label. */
		add: (label: string) => string;
		/** Texts of JSON fields. */
		json: Partial<JsonControlLabels>;
	};
	const DEFAULTS: FormDialogLabels = {
		next: 'Next',
		back: 'Back',
		submit: 'Save',
		cancel: 'Cancel',
		required: (l) => `${l} is required`,
		errors: (n, m) => `${n === 1 ? '1 error' : `${n} errors`}: ${m.join('. ')}`,
		resetToDerived: 'Reset to derived',
		resetField: (l) => `Reset ${l} to derived`,
		row: (l, n) => `${l} ${n}`,
		rowName: 'row',
		remove: 'Remove',
		removeRow: (l, n) => `Remove ${l} ${n}`,
		add: (l) => `Add ${l}`,
		json: {}
	};
</script>

<script lang="ts" generics="const F extends readonly FormField[]">
	import { useLabels } from '../labels.js';
	import { tick, untrack, type Snippet } from 'svelte';
	import Button from './Button.svelte';
	import Checkbox from './Checkbox.svelte';
	import Combobox from './Combobox.svelte';
	import DatePicker from './DatePicker.svelte';
	import DateTimePicker from './DateTimePicker.svelte';
	import Dialog from './Dialog.svelte';
	import FileUpload from './FileUpload.svelte';
	import DurationInput from './DurationInput.svelte';
	import Input from './Input.svelte';
	import JsonControl from './JsonControl.svelte';
	import MultiSelect from './MultiSelect.svelte';
	import NumberInput from './NumberInput.svelte';
	import Select from './Select.svelte';
	import Stepper from './Stepper.svelte';
	import Switch from './Switch.svelte';
	import TagInput from './TagInput.svelte';
	import Textarea from './Textarea.svelte';
	import type { DialogIntent } from '../dialogs.svelte.js';
	import type { OptionGroup, UploadItem } from '../types.js';
	import type { FormButtonAttrs, FormCustomContext, JsonEditorContext, FormField, FormFieldPatch, FormLoadResult, FormLoadValues, FormOption, FormStep, FormSubmitResult, FormValues, RowField, RowsField } from '../form.js';

	/**
	 * A modal form built from the library's inputs, declared by `fields`. Each field renders the matching control
	 * (`text`, `textarea`, `number`, `select`, `combobox`, `multiselect`, `checkbox`, `switch`, `date`, `datetime`, `duration`,
	 * `tags`, `file`, `rows` (repeatable rows of any of these), or `custom` through the `custom` snippet) with its label, hint and error.
	 *
	 * Submitting (the button, or Enter in a single-line field; Ctrl/Cmd+Enter in a textarea) validates visible, enabled fields
	 * (`required`, then `validate`, sync or async) and focuses the first invalid one. Then `onsubmit(values)` runs: while it is pending the
	 * dialog stays open and busy; a throw or a returned `{ fieldErrors, error }` shows inline; otherwise the dialog closes and
	 * `onclose` receives the values. Cancel, Escape, the close button and a backdrop click close it with `null`.
	 * Values reset to each field's `default` whenever the dialog opens; a `default` may be a function, which runs on every open,
	 * and `load` can then fill in asynchronously fetched defaults (the fields are disabled meanwhile).
	 * A `required` select with no `default` (or a `default` of `undefined`) starts with no option chosen: `undefined`, shown as the placeholder.
	 *
	 * Each field sits in a wrapper with `data-field="<name>"`; its control carries `data-testid` (`testid`, else `form-field-<name>`). The description
	 * is linked with `aria-describedby`, controls get `aria-invalid`, `aria-required` and `aria-describedby` (hint, error), and a
	 * polite live region summarizes validation errors.
	 *
	 * With `steps` the fields are split over pages with a step indicator and Back / Next (Enter in a single-line field is Next); Next validates its own step,
	 * and the last step submits after validating every step.
	 *
	 * Use `dialogs.form()` for the promise-based form of the same dialog.
	 */
	let {
		open = $bindable(false),
		title,
		description,
		fields,
		steps,
		nextLabel,
		backLabel,
		submitLabel,
		cancelLabel,
		labels,
		intent = 'primary',
		size = 'md',
		submitAttrs,
		cancelAttrs,
		testid,
		load,
		onsubmit,
		onclose,
		custom,
		jsonEditor
	}: {
		/** Whether the dialog is shown. Bindable; values reset to the defaults each time it opens. */
		open?: boolean;
		/** Heading of the dialog. */
		title: string;
		/** Text above the fields, linked to the dialog with `aria-describedby`. */
		description?: string;
		/** The fields, in order. Declare the array in place (or `as const`) so the value type is inferred from it. */
		fields: F;
		/** Split the fields over steps with a step indicator and Back / Next. A field named in no step appears on the last one. Values and their types are unchanged. */
		steps?: readonly FormStep[];
		/** Label of the Next button on every step but the last. Defaults to "Next". */
		nextLabel?: string;
		/** Label of the Back button. Defaults to "Back". */
		backLabel?: string;
		/** Label of the submit button. Defaults to "Save". */
		submitLabel?: string;
		/** Label of the cancel button. Defaults to "Cancel". */
		cancelLabel?: string;
		intent?: DialogIntent;
		/** Dialog width, as on `<Dialog>`. Defaults to `md`. */
		size?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
		/** Extra attributes for the submit button, e.g. `{ 'data-testid': 'save' }`. */
		submitAttrs?: FormButtonAttrs;
		/** Extra attributes for the cancel button, e.g. `{ 'data-testid': 'cancel' }`. */
		cancelAttrs?: FormButtonAttrs;
		/**
		 * Prefix for the test ids, so several dialogs on one page (closed ones stay in the DOM) can be told apart:
		 * `testid="new-branch"` gives `new-branch-submit`, `new-branch-cancel` and `new-branch-field-<name>`.
		 * A field's own `testid`, and a `data-testid` in `submitAttrs` / `cancelAttrs`, win over the prefix.
		 * Without it the ids are `form-field-<name>`, and the buttons get none.
		 */
		testid?: string;
		/**
		 * Defaults fetched each time the dialog opens (the current branch head, a suggested name). Runs after the synchronous
		 * `default`s are applied; the fields and the submit button stay disabled while it is pending. The returned values
		 * (keyed by field `name`; `undefined` entries are ignored) replace those defaults. A rejection shows as the form
		 * error and leaves the synchronous defaults in place. Closing the dialog first discards a late result.
		 *
		 * It may instead return `{ values, fields }`: `values` as above, and `fields` keyed by field `name` with `options` (for a
		 * `select`, `combobox` or `multiselect`, e.g. fetched on open) and `description` (the field's help text), which replace the
		 * declared ones until the dialog is reopened. A result is read this way only when it has a `values` or `fields` key and no
		 * field is named `values` or `fields`.
		 */
		load?: () => Promise<FormLoadValues<F> | FormLoadResult<F>>;
		/**
		 * Called with the validated values. May be async: the dialog then stays open and busy (fields, Cancel, Escape and the
		 * close button disabled) until it settles. A thrown error, or a returned `{ fieldErrors, error }`, shows inline and keeps
		 * the dialog open. Otherwise the dialog closes.
		 */
		onsubmit?: (values: FormValues<F>) => unknown;
		/** Called after the dialog has closed: the submitted values, or `null` when it was dismissed (Cancel, Escape, close button, backdrop). */
		onclose?: (values: FormValues<F> | null) => void;
		/** Renders the control of every `type: 'custom'` field: put `id` on the control and spread `attrs` onto it. */
		custom?: Snippet<[FormCustomContext]>;
		/** The code editor of every `type: 'json'` field on desktop (wire `text` / `onchange`, put `id` on the editor and spread `attrs`); without it, or on a phone, those fields use a monospace textarea. */
		jsonEditor?: Snippet<[JsonEditorContext]>;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<FormDialogLabels>;
	} = $props();
	const L = useLabels('FormDialog', DEFAULTS, () => labels);

	const uid = $props.id();
	const formId = `${uid}-form`;
	const descId = `${uid}-desc`;

	const blank: Record<FormField['type'], () => unknown> = {
		text: () => '', textarea: () => '', number: () => null, select: () => undefined, combobox: () => '', multiselect: () => [],
		checkbox: () => false, switch: () => false, date: () => '', datetime: () => '', duration: () => null, tags: () => [], file: () => null, json: () => undefined, custom: () => undefined, rows: () => []
	};

	type Entry = { key: string; f: FormField | RowField; tid: string; off: boolean; rows?: boolean };
	type Cell = { key: string; tid: string; scope: Record<string, any>; patch: FormFieldPatch | undefined; put: (v: any) => void; reset: () => void };

	let values = $state<Record<string, any>>({});
	let errors = $state<Record<string, string>>({});
	// keys of `json` fields whose text does not parse (the field holds its last valid value meanwhile)
	let jsonBad = $state<Record<string, string>>({});
	// bumped on every reset: the JSON controls start over (text the user typed that does not parse is not in the values)
	let epoch = $state(0);
	let formError = $state<string>();
	let busy = $state(false);
	let loading = $state(false);
	let patches = $state.raw<Record<string, FormFieldPatch | undefined>>({});
	// keys of edited fields (a derived field stops following once edited) and stable ids of each rows field's rows
	let touched = $state<Record<string, true>>({});
	let rids = $state<Record<string, number[]>>({});
	let rid = 0;
	// what each `file` field's FileUpload lists (including rejected files), by field key; the value holds only the valid ones
	let uploads = $state<Record<string, UploadItem[]>>({});
	let gen = 0;
	let root = $state<HTMLElement>();
	let result: FormValues<F> | null = null;
	let was: boolean | undefined;
	let seq = 0;
	// multi-step: the shown step; a field not named in any step belongs to the last one
	let step = $state(0);
	// bumped once the fields of a restarted form are on screen, so their attributes are applied (the form is rebuilt from step 1)
	let painted = $state(0);
	const last = $derived(steps ? steps.length - 1 : 0);
	const stepOf = (name: string) => {
		const i = steps?.findIndex((s) => s.fields.includes(name)) ?? -1;
		return i < 0 ? last : i;
	};
	const onStep = (f: FormField) => !steps || stepOf(f.name) === step;
	const stepErrors = (i: number) => Object.keys(errors).some((k) => stepOf(k.split('.')[0]) === i);

	const copy = (d: unknown) => (Array.isArray(d) ? [...d] : d);
	function initial(f: FormField | RowField, v: Record<string, unknown>) {
		const d: unknown = typeof f.default === 'function' ? (f.default as (all: Record<string, unknown>) => unknown)(v) : f.default;
		if (f.type === 'rows') return rowsOf(f, (d as Record<string, unknown>[] | undefined) ?? [], false);
		return d === undefined ? (f.type === 'file' && f.multiple ? [] : blank[f.type]()) : copy(d);
	}
	/** Rows from partial rows (missing keys take the sub-field defaults), padded to `min`; `given` marks provided derived values as edited. */
	function rowsOf(f: RowsField, partial: readonly Record<string, unknown>[], given: boolean) {
		const rows = partial.map((p) => blankRow(f, p));
		while (rows.length < (f.min ?? 0)) rows.push(blankRow(f));
		rids[f.name] = rows.map(() => rid++);
		if (given) partial.forEach((p, i) => f.fields.forEach((sub) => { if (sub.derive && p[sub.name] !== undefined) touched[`${f.name}.${i}.${sub.name}`] = true; }));
		return rows;
	}
	function blankRow(f: RowsField, p?: Record<string, unknown>) {
		const row: Record<string, unknown> = {};
		for (const sub of f.fields) row[sub.name] = p?.[sub.name] !== undefined ? copy(p[sub.name]) : initial(sub, row);
		return row;
	}
	const same = (a: unknown, b: unknown): boolean =>
		Object.is(a, b) || (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => (Array.isArray(x) ? same(x, b[i]) : Object.is(x, b[i]))));
	/** Recomputes every derived field that the user has not edited (in field order, so one may derive from an earlier one). */
	function sync() {
		const apply = (scope: Record<string, any>, f: Exclude<FormField, RowsField> | RowField, key: string) => {
			if (!f.derive || touched[key]) return;
			const d = f.derive(scope);
			const next = d === undefined ? blank[f.type]() : copy(d);
			if (!same(scope[f.name], next)) scope[f.name] = next;
		};
		for (const f of fields) {
			if (f.type !== 'rows') apply(values, f, f.name);
			// before the first open (e.g. while rendering on the server) the rows are not built yet
			else ((values[f.name] as Record<string, any>[] | undefined) ?? []).forEach((row, i) => f.fields.forEach((sub) => apply(row, sub, `${f.name}.${i}.${sub.name}`)));
		}
	}
	function reset() {
		const v: Record<string, unknown> = {};
		if (step) void tick().then(() => painted++);
		step = 0;
		touched = {};
		rids = {};
		uploads = {};
		for (const f of fields) v[f.name] = initial(f, v);
		values = v;
		sync();
		errors = {};
		jsonBad = {};
		epoch++;
		formError = undefined;
		busy = false;
		loading = false;
		patches = {};
		const mine = ++gen;
		if (load) {
			loading = true;
			load().then(
				(res) => {
					if (mine !== gen) return;
					const structured = !!res && ('values' in res || 'fields' in res) && !fields.some((f) => f.name === 'values' || f.name === 'fields');
					const got = (structured ? (res as FormLoadResult<F>).values : res) as Record<string, unknown> | null | undefined;
					if (structured) patches = { ...(res as FormLoadResult<F>).fields };
					for (const f of fields) {
						const d = got?.[f.name];
						if (d === undefined) continue;
						values[f.name] = f.type === 'rows' ? rowsOf(f, d as Record<string, unknown>[], true) : copy(d);
						if (f.type !== 'rows' && f.derive) touched[f.name] = true;
					}
					sync();
					loading = false;
					void tick().then(refocus);
				},
				(err) => {
					if (mine !== gen) return;
					formError = err instanceof Error ? err.message : String(err);
					loading = false;
					void tick().then(refocus);
				}
			);
		}
	}
	// values start over every time the dialog opens (and once at creation, even when closed)
	$effect.pre(() => {
		if (was === undefined || (open && !was)) untrack(reset);
		if (was && !open) gen++; // a pending `load` is discarded once the dialog closes
		was = open;
	});

	const visible = (f: FormField) => f.visible?.(values) !== false;
	const disabled = (f: FormField) => f.disabled?.(values) === true;
	const rowVisible = (f: RowField, row: Record<string, any>) => f.visible?.(row) !== false;
	const rowDisabled = (f: RowField, row: Record<string, any>) => f.disabled?.(row) === true;
	// a select is empty until an option is chosen, and `''` can be an option
	const unset = (f: FormField | RowField, v: unknown) => (f.type === 'select' || f.type === 'json' ? v === undefined : empty(v));
	const empty = (v: unknown) => v == null || v === false || (typeof v === 'string' ? !v.trim() : Array.isArray(v) && !v.length);
	const label = (f: FormField | RowField) => (f.required ? `${f.label} *` : f.label);
	const options = (f: { options: readonly (FormOption | OptionGroup)[] }, patch?: FormFieldPatch) => [...(patch?.options ?? f.options)];
	const hintOf = (f: FormField | RowField, patch?: FormFieldPatch) => patch?.description ?? f.hint;
	const testidOf = (f: FormField) => f.testid ?? `${testid ?? 'form'}-field-${f.name}`;
	const rowKey = (f: RowsField, i: number, sub: RowField) => `${f.name}.${i}.${sub.name}`;
	const rowTid = (f: RowsField, i: number, sub: RowField) => `${testid ?? 'form'}-field-${f.name}-${i}-${sub.name}`;
	const rowName = (f: RowsField) => f.rowLabel ?? L.rowName;
	const canAdd = (f: RowsField) => f.max === undefined || (values[f.name] as unknown[]).length < f.max;
	const canRemove = (f: RowsField) => (values[f.name] as unknown[]).length > (f.min ?? 0);

	/** An edit by the user: stores it, clears the error, stops a derived field following, and refreshes the derived ones. */
	function edit(scope: Record<string, any>, name: string, key: string, v: unknown) {
		if (same(scope[name], v)) return;
		scope[name] = v;
		delete errors[key];
		touched[key] = true;
		sync();
	}
	const set = (name: string, v: unknown) => edit(values, name, name, v);
	function restore(key: string) {
		delete touched[key];
		delete errors[key];
		sync();
	}

	function addRow(f: RowsField) {
		if (!canAdd(f)) return;
		const rows = values[f.name] as Record<string, unknown>[];
		rows.push(blankRow(f));
		rids[f.name].push(rid++);
		sync();
		const i = rows.length - 1;
		void tick().then(() => rowFocus(f, i));
	}
	function removeRow(f: RowsField, i: number) {
		if (!canRemove(f)) return;
		(values[f.name] as unknown[]).splice(i, 1);
		rids[f.name].splice(i, 1);
		for (const rec of [errors, touched, uploads, jsonBad] as Record<string, unknown>[]) {
			const moved = Object.entries(rec).filter(([k]) => k.startsWith(`${f.name}.`));
			for (const [k] of moved) delete rec[k];
			for (const [k, v] of moved) {
				const [n, ...sub] = k.slice(f.name.length + 1).split('.');
				if (+n !== i) rec[`${f.name}.${+n > i ? +n - 1 : +n}.${sub.join('.')}`] = v;
			}
		}
		sync();
		void tick().then(() => {
			const w = root?.querySelector<HTMLElement>(`[data-field="${CSS.escape(f.name)}"]`);
			const next = w?.querySelector<HTMLButtonElement>(`[data-row="${i}"] [data-rows-remove]:not(:disabled)`);
			(next ?? w?.querySelector<HTMLElement>('[data-rows-add]'))?.focus();
		});
	}
	function rowFocus(f: RowsField, i: number) {
		const row = (values[f.name] as Record<string, any>[])[i];
		const first = f.fields.find((sub) => rowVisible(sub, row) && !rowDisabled(sub, row));
		(first ? controlOf(rowKey(f, i, first)) : root?.querySelector<HTMLElement>(`[data-field="${CSS.escape(f.name)}"] [data-rows-add]`))?.focus();
	}

	/** Every control that is on screen, in order: top-level fields, and the sub-fields of each row (a `rows` field first, for its own error). */
	function entries(): Entry[] {
		const out: Entry[] = [];
		for (const f of fields) {
			if (!visible(f) || !onStep(f)) continue;
			if (f.type !== 'rows') { out.push({ key: f.name, f, tid: testidOf(f), off: disabled(f) }); continue; }
			out.push({ key: f.name, f, tid: testidOf(f), off: disabled(f), rows: true });
			(values[f.name] as Record<string, any>[]).forEach((row, i) => {
				for (const sub of f.fields) if (rowVisible(sub, row)) out.push({ key: rowKey(f, i, sub), f: sub, tid: rowTid(f, i, sub), off: disabled(f) || rowDisabled(sub, row) });
			});
		}
		return out;
	}

	// the fields that open a new `section` (a heading is shown above them)
	const headings = $derived.by(() => {
		const out = new Set<string>();
		let prev: string | undefined;
		for (const f of fields) {
			if (!visible(f) || !onStep(f)) continue;
			if (f.section && f.section !== prev) out.add(f.name);
			prev = f.section;
		}
		return out;
	});

	const announcement = $derived.by(() => {
		const list = Object.values(errors);
		return list.length ? L.errors(list.length, list) : '';
	});

	/** The element that takes focus and the ARIA attributes of a field: its first input, else its first button. */
	function controlOf(name: string): HTMLElement | undefined {
		const w = root?.querySelector<HTMLElement>(`[data-field="${CSS.escape(name)}"]`);
		if (w?.dataset.type === 'rows') return w.querySelector<HTMLElement>('[data-rows-add]') ?? undefined;
		if (w?.dataset.type === 'file') return w.querySelector<HTMLElement>('[role=button]') ?? undefined;
		return (w?.querySelector<HTMLElement>('input:not([type=hidden]), textarea') ?? w?.querySelector<HTMLElement>('button')) ?? undefined;
	}

	// Not every input forwards ARIA attributes, so state, requiredness and hints are applied to the control here.
	$effect(() => {
		void painted;
		for (const { key, f, tid, rows } of entries()) {
			if (rows) continue;
			const msg = errors[key];
			const c = controlOf(key);
			if (!c) continue;
			if (f.type !== 'custom') c.setAttribute('data-testid', tid);
			if (msg) c.setAttribute('aria-invalid', 'true');
			else c.removeAttribute('aria-invalid');
			if (f.required) c.setAttribute('aria-required', 'true');
			else c.removeAttribute('aria-required');
			const hints = [...c.closest('[data-field]')!.querySelectorAll<HTMLElement>('.tr-hint')];
			hints.forEach((h) => { h.id ||= `${uid}-hint${seq++}`; });
			// a control that describes itself (Input, checkbox, switch) keeps its own list
			if (c.hasAttribute('aria-describedby') && !('ffDesc' in c.dataset)) continue;
			if (hints.length) {
				c.setAttribute('aria-describedby', hints.map((h) => h.id).join(' '));
				c.dataset.ffDesc = '';
			} else {
				c.removeAttribute('aria-describedby');
				delete c.dataset.ffDesc;
			}
		}
	});

	function refocus() {
		if (!open) return;
		const first = entries().find((e) => !e.off && !e.rows);
		if (first) controlOf(first.key)?.focus();
	}
	// Initial focus: the first field you can type into.
	$effect(() => {
		if (!open) return;
		untrack(refocus);
	});

	function focusInvalid() {
		const bad = entries().find((e) => errors[e.key]);
		(bad ? controlOf(bad.key) : root?.closest('dialog')?.querySelector<HTMLElement>('[data-submit]'))?.focus();
	}

	/** Messages for the visible, enabled fields that `which` selects: `required`, then `validate`. */
	async function validate(which: (f: FormField) => boolean) {
		const found: Record<string, string> = {};
		const check = async (f: FormField | RowField, key: string, scope: Record<string, any>) => {
			const v = scope[f.name];
			if (jsonBad[key]) found[key] = jsonBad[key];
			else if (f.required && unset(f, v)) found[key] = L.required(f.label);
			else {
				const m = await (f.validate as ((v: unknown, all: Record<string, unknown>) => unknown) | undefined)?.(v, scope);
				if (m) found[key] = String(m);
			}
		};
		await Promise.all(
			fields.map(async (f) => {
				if (!which(f) || !visible(f) || disabled(f)) return;
				await check(f, f.name, values);
				if (f.type !== 'rows') return;
				await Promise.all((values[f.name] as Record<string, any>[]).flatMap((row, i) =>
					f.fields.filter((sub) => rowVisible(sub, row) && !rowDisabled(sub, row)).map((sub) => check(sub, rowKey(f, i, sub), row))
				));
			})
		);
		return found;
	}

	/** Shows step `i` and puts focus on its first field. */
	async function go(i: number) {
		step = i;
		await tick();
		refocus();
	}

	async function submit(e?: Event) {
		e?.preventDefault();
		if (busy || loading) return;
		busy = true;
		formError = undefined;
		let found: Record<string, string> = {};
		let next: FormValues<F> | null = null;
		const paging = !!steps && step < last;
		try {
			// Next checks this step only; the submit checks every step
			found = await validate(paging ? onStep : () => true);
			if (!paging && !Object.keys(found).length) {
				next = $state.snapshot(values) as FormValues<F>;
				const r = (await onsubmit?.(next)) as FormSubmitResult;
				Object.assign(found, r?.fieldErrors);
				formError = r?.error;
			}
		} catch (err) {
			formError = err instanceof Error ? err.message : String(err);
		}
		errors = found;
		busy = false;
		if (Object.keys(found).length || formError) {
			// an error on an earlier step: go back to it
			const bad = fields.find((f) => Object.keys(found).some((k) => k === f.name || k.startsWith(`${f.name}.`)));
			if (bad && steps) step = stepOf(bad.name);
			await tick();
			focusInvalid();
			return;
		}
		if (paging) return go(step + 1);
		result = next;
		open = false; // close natively first so focus returns to the opener; `onclose` then reports
	}

	function closed() {
		const r = result;
		result = null;
		onclose?.(r);
	}

	// While submitting the dialog cannot be dismissed: Escape's `cancel` event is vetoed here, and the
	// close button / backdrop click (which write `open`) are ignored by the binding below.
	$effect(() => {
		const dlg = root?.closest('dialog');
		const veto = (e: Event) => { if (busy) e.preventDefault(); };
		dlg?.addEventListener('cancel', veto);
		return () => dlg?.removeEventListener('cancel', veto);
	});
</script>

{#snippet field(f: Exclude<FormField, RowsField> | RowField, c: Cell & { off: boolean })}
	{@const dis = c.off}
	{@const value = c.scope[f.name]}
	{@const hint = hintOf(f, c.patch)}
	{@const err = errors[c.key]}
	<div class="ff" data-field={c.key} data-type={f.type}>
		{#if f.type === 'text'}
			<Input type={f.inputType ?? 'text'} label={label(f)} {hint} error={err} placeholder={f.placeholder} disabled={dis} bind:value={() => value, c.put} />
		{:else if f.type === 'textarea'}
			<Textarea
				label={label(f)} {hint} error={err} placeholder={f.placeholder} disabled={dis}
				bind:value={() => value, c.put}
				onkeydown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit(e); }}
			/>
		{:else if f.type === 'number'}
			<NumberInput label={label(f)} {hint} error={err} placeholder={f.placeholder} min={f.min} max={f.max} step={f.step} disabled={dis} bind:value={() => value, c.put} />
		{:else if f.type === 'select'}
			<Select label={label(f)} error={err} placeholder={f.placeholder} options={options(f, c.patch)} disabled={dis} bind:value={() => value, c.put} />
		{:else if f.type === 'combobox'}
			<Combobox label={label(f)} error={err} placeholder={f.placeholder} options={options(f, c.patch)} loadOptions={f.loadOptions} allowCustom={f.allowCustom} disabled={dis} bind:value={() => value, c.put} />
		{:else if f.type === 'multiselect'}
			<MultiSelect label={label(f)} error={err} placeholder={f.placeholder} options={options(f, c.patch)} allowCreate={f.allowCreate} disabled={dis} bind:value={() => value, c.put} />
		{:else if f.type === 'checkbox'}
			<Checkbox label={label(f)} description={hint} disabled={dis} bind:checked={() => value, c.put} />
		{:else if f.type === 'switch'}
			<Switch label={label(f)} description={hint} disabled={dis} bind:checked={() => value, c.put} />
		{:else if f.type === 'date'}
			<DatePicker label={label(f)} error={err} placeholder={f.placeholder} min={f.min} max={f.max} disabled={dis} bind:value={() => value, c.put} />
		{:else if f.type === 'datetime'}
			<DateTimePicker label={label(f)} error={err} min={f.min} max={f.max} disabled={dis} bind:value={() => value, c.put} />
		{:else if f.type === 'duration'}
			<DurationInput label={label(f)} error={err} placeholder={f.placeholder} min={f.min} max={f.max} disabled={dis} bind:value={() => value, c.put} />
		{:else if f.type === 'tags'}
			<TagInput label={label(f)} error={err} placeholder={f.placeholder} allowDuplicates={f.allowDuplicates} disabled={dis} bind:value={() => value, c.put} />
		{:else if f.type === 'file'}
			<div class="tr-field">
				<div class="tr-label">{label(f)}</div>
				<FileUpload
					label={label(f)} {hint} accept={f.accept} multiple={f.multiple === true} maxSize={f.maxSize} maxFiles={f.maxFiles} prompt={f.prompt} disabled={dis}
					bind:files={() => uploads[c.key] ?? [], (items) => {
						uploads[c.key] = items;
						const ok = items.filter((x) => x.status !== 'error').map((x) => x.file);
						c.put(f.multiple ? ok : (ok[0] ?? null));
					}}
				/>
			</div>
		{:else if f.type === 'json'}
			{#key epoch}<JsonControl
				field={f} label={label(f)} {hint} error={err} disabled={dis} {value} put={c.put} id="{uid}-{c.key}"
				bad={(m) => { if (m) { jsonBad[c.key] = m; errors[c.key] = m; } else { delete jsonBad[c.key]; delete errors[c.key]; } }}
				attrs={{ 'data-testid': c.tid, 'aria-invalid': err ? true : undefined, 'aria-required': f.required ? true : undefined, disabled: dis ? true : undefined }}
				editor={jsonEditor} labels={L.json}
			/>{/key}
		{:else if custom}
			{@const cid = `${uid}-${f.name}`}
			<div class="tr-field">
				<label class="tr-label" for={cid}>{label(f)}</label>
				{@render custom({
					field: f,
					value,
					set: c.put,
					error: err,
					id: cid,
					all: values,
					disabled: dis,
					attrs: { 'data-testid': c.tid, 'aria-invalid': err ? true : undefined, 'aria-required': f.required ? true : undefined, disabled: dis ? true : undefined }
				})}
			</div>
		{/if}
		{#if hint && !['text', 'textarea', 'number', 'checkbox', 'switch', 'file', 'json'].includes(f.type)}<div class="tr-hint">{hint}</div>{/if}
		{#if err && ['checkbox', 'switch', 'file', 'custom'].includes(f.type)}<div class="tr-hint" data-error="true">{err}</div>{/if}
		{#if f.derive && touched[c.key]}
			<button type="button" class="reset" aria-label={L.resetField(f.label)} data-testid="{c.tid}-reset" disabled={dis} onclick={c.reset}>{L.resetToDerived}</button>
		{/if}
	</div>
{/snippet}

<Dialog
	bind:open={() => open, (v) => { if (!(busy && !v)) open = v; }}
	{title}
	{size}
	onclose={closed}
	aria-describedby={description ? descId : undefined}
>
	<div bind:this={root} class="body">
		{#if description}<p class="desc" id={descId}>{description}</p>{/if}
		{#if steps}
			<Stepper
				steps={steps.map((s, i) => ({ id: String(i), label: s.title, description: s.description, error: stepErrors(i) }))}
				bind:current={() => step, (i) => void go(i)}
				clickable={!busy && !loading}
			/>
		{/if}
		<form id={formId} novalidate aria-busy={busy || loading || undefined} onsubmit={submit}>
			<fieldset disabled={busy || loading}>
				{#each fields as f (f.name)}
					{#if visible(f) && onStep(f)}
						{#if headings.has(f.name)}<h3 class="sec" data-section={f.section}>{f.section}</h3>{/if}
						{#if f.type === 'rows'}
							{@const rl = rowName(f)}
							{@const tid = testidOf(f)}
							<div class="ff rows" data-field={f.name} data-type="rows" role="group" aria-labelledby="{uid}-{f.name}-lbl">
								<div class="tr-label" id="{uid}-{f.name}-lbl">{label(f)}</div>
								{#each rids[f.name] as rk, i (rk)}
									{@const row = values[f.name][i]}
									<div class="row" role="group" aria-label={L.row(rl, i + 1)} data-row={i}>
										<div class="cells">
											{#each f.fields as sub (sub.name)}
												{#if rowVisible(sub, row)}
													{@render field(sub, {
														key: rowKey(f, i, sub), tid: rowTid(f, i, sub), scope: row, patch: patches[f.name]?.fields?.[sub.name],
														off: disabled(f) || rowDisabled(sub, row),
														put: (v) => edit(row, sub.name, rowKey(f, i, sub), v),
														reset: () => restore(rowKey(f, i, sub))
													})}
												{/if}
											{/each}
										</div>
										<Button
											variant="minimal" intent="neutral" icon="cross" aria-label={L.removeRow(rl, i + 1)} data-testid="{tid}-remove-{i}" data-rows-remove
											disabled={disabled(f) || !canRemove(f)} onclick={() => removeRow(f, i)}
										>{L.remove}</Button>
									</div>
								{/each}
								<div>
									<Button
										variant="outlined" intent="neutral" icon="plus" aria-label={f.addLabel ?? L.add(rl)} data-testid="{tid}-add" data-rows-add
										disabled={disabled(f) || !canAdd(f)} onclick={() => addRow(f)}
									>{f.addLabel ?? L.add(rl)}</Button>
								</div>
								{#if hintOf(f, patches[f.name])}<div class="tr-hint">{hintOf(f, patches[f.name])}</div>{/if}
								{#if errors[f.name]}<div class="tr-hint" data-error="true">{errors[f.name]}</div>{/if}
							</div>
						{:else}
							{@render field(f, { key: f.name, tid: testidOf(f), scope: values, patch: patches[f.name], off: disabled(f), put: (v) => set(f.name, v), reset: () => restore(f.name) })}
						{/if}
					{/if}
				{/each}
			</fieldset>
			{#if formError}<p class="fail" role="alert">{formError}</p>{/if}
		</form>
		<div class="sr" role="status" aria-live="polite">{announcement}</div>
	</div>
	{#snippet footer()}
		<Button data-testid={testid ? `${testid}-cancel` : undefined} {...cancelAttrs} variant="minimal" intent="neutral" disabled={busy} onclick={() => (open = false)}>{cancelLabel ?? L.cancel}</Button>
		{#if steps && step > 0}
			<Button data-testid={testid ? `${testid}-back` : undefined} variant="outlined" intent="neutral" disabled={busy || loading} onclick={() => go(step - 1)}>{backLabel ?? L.back}</Button>
		{/if}
		{#if steps && step < last}
			<Button data-testid={testid ? `${testid}-next` : undefined} type="submit" form={formId} loading={busy} disabled={loading} {intent} data-submit>{nextLabel ?? L.next}</Button>
		{:else}
			<Button data-testid={testid ? `${testid}-submit` : undefined} {...submitAttrs} type="submit" form={formId} loading={busy} disabled={loading} {intent} data-submit>{submitLabel ?? L.submit}</Button>
		{/if}
	{/snippet}
</Dialog>

<style>
	.body { display: flex; flex-direction: column; gap: 12px; }
	.desc { margin: 0; line-height: 1.45; overflow-wrap: anywhere; }
	form { min-width: 0; }
	fieldset { display: flex; flex-direction: column; gap: 14px; margin: 0; padding: 0; border: 0; min-width: 0; }
	.sec { margin: 6px 0 -4px; font-size: 0.9375rem; font-weight: 600; }
	.rows { display: flex; flex-direction: column; gap: 8px; }
	.row { display: flex; gap: 8px; align-items: flex-end; padding: 8px; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
	.cells { display: flex; flex: 1; flex-wrap: wrap; gap: 10px; min-width: 0; }
	.cells > :global(.ff) { flex: 1 1 10rem; min-width: 0; }
	.reset { align-self: flex-start; margin-top: 2px; padding: 0; border: 0; background: none; color: var(--tr-primary, inherit); font: inherit; font-size: 0.8125rem; text-decoration: underline; cursor: pointer; }
	.fail { margin: 12px 0 0; color: var(--tr-danger); font-size: 0.875rem; overflow-wrap: anywhere; }
	.sr { position: absolute; top: 0; left: 0; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
</style>
