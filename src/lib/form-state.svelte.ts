import { tick } from 'svelte';
import type { FormField, FormFieldPatch, RowField, RowsField } from './form.js';
import type { UploadItem } from './types.js';
import { markRow, rowOrigin, type RowOrigin } from './row-origin.js';

type Scope = Record<string, any>;

/** One control (or `rows` group) on screen: its key (`name`, or `name.<row>.<sub>`), the values it belongs to, its test id and whether it is disabled. */
export type FormEntry = { key: string; f: FormField | RowField; scope: Scope; tid: string; off: boolean; rows?: boolean };

const blank: Record<FormField['type'], () => unknown> = {
	text: () => '', textarea: () => '', number: () => null, select: () => undefined, combobox: () => '', multiselect: () => [],
	checkbox: () => false, switch: () => false, date: () => '', datetime: () => '', duration: () => null, tags: () => [], file: () => null, json: () => undefined, custom: () => undefined, rows: () => []
};
const copy = (d: unknown) => (Array.isArray(d) ? [...d] : d);
const same = (a: unknown, b: unknown): boolean =>
	Object.is(a, b) || (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => (Array.isArray(x) ? same(x, b[i]) : Object.is(x, b[i]))));
const empty = (v: unknown) => v == null || v === false || (typeof v === 'string' ? !v.trim() : Array.isArray(v) && !v.length);
/** Whether a field has no value. A select is empty until an option is chosen, and `''` can be an option. */
const unset = (f: FormField | RowField, v: unknown) => (f.type === 'select' || f.type === 'json' ? v === undefined : empty(v));

type Options = {
	fields: () => readonly FormField[];
	/** Whether a field is on screen at all (the current step), on top of its own `visible`. */
	shown?: (f: FormField) => boolean;
	/** Prefix of the test ids. */
	testid: () => string;
	/** The error of a required field left empty, from its label. */
	required: (label: string) => string;
	/** Runs after every change by the user (an edit, a row added or removed, a derived field restored). */
	edited?: () => void;
};

/**
 * @internal The values of a form made of `FormField`s and what the user did to them, shared by `FormDialog` and `SchemaFieldset`; `internal/FormFields.svelte`
 * renders it. Keys are the field's `name`, and `<name>.<row>.<sub>` for a cell of a `rows` field.
 */
export class FormState {
	values = $state<Scope>({});
	/** Messages set from outside (a submit, the server) or by a JSON field; an edit of the field clears its own. */
	errors = $state<Record<string, string>>({});
	/** Keys of `json` fields whose text does not parse (the field holds its last valid value meanwhile). */
	jsonBad = $state<Record<string, string>>({});
	/** Keys of edited fields: a derived field stops following once edited. */
	touched = $state<Record<string, true>>({});
	/** Keys of fields the focus has left. */
	left = $state<Record<string, true>>({});
	/** Stable ids of each `rows` field's rows. */
	rids = $state<Record<string, number[]>>({});
	/** Where each of those rows came from (see `row-origin.ts`). Not reactive: it changes only together with the rows or the fields. */
	origins: Record<string, (RowOrigin | undefined)[]> = {};
	/** What each `file` field's FileUpload lists (including rejected files); the value holds only the valid ones. */
	uploads = $state<Record<string, UploadItem[]>>({});
	/** What `load` changed about the fields. */
	patches = $state.raw<Record<string, FormFieldPatch | undefined>>({});
	/** Bumped on every reset: the JSON controls start over (text the user typed that does not parse is not in the values). */
	epoch = $state(0);
	/** Bumped once the fields of a restarted form are on screen, so their attributes are applied. */
	painted = $state(0);
	/** The element that holds the fields. */
	root = $state<HTMLElement>();
	#rid = 0;
	#o: Options;

	constructor(o: Options) {
		this.#o = o;
	}

	get fields() {
		return this.#o.fields();
	}
	#initial(f: FormField | RowField, v: Scope): unknown {
		const d: unknown = typeof f.default === 'function' ? (f.default as (all: Scope) => unknown)(v) : f.default;
		if (f.type === 'rows') return this.#rowsOf(f, (d as Scope[] | undefined) ?? [], false);
		return d === undefined ? (f.type === 'file' && f.multiple ? [] : blank[f.type]()) : copy(d);
	}
	/** Rows from partial rows (missing keys take the sub-field defaults), padded to `min`; `given` marks provided derived values as edited. */
	#rowsOf(f: RowsField, partial: readonly Scope[], given: boolean) {
		const rows = partial.map((p) => this.#blankRow(f, p));
		while (rows.length < (f.min ?? 0)) rows.push(this.#blankRow(f));
		this.rids[f.name] = rows.map(() => this.#rid++);
		this.origins[f.name] = rows.map((_, i) => (partial[i] ? rowOrigin(partial[i]) : null));
		if (given) partial.forEach((p, i) => f.fields.forEach((sub) => { if (sub.derive && p[sub.name] !== undefined) this.touched[`${f.name}.${i}.${sub.name}`] = true; }));
		return rows;
	}
	#blankRow(f: RowsField, p?: Scope) {
		const row: Scope = {};
		for (const sub of f.fields) row[sub.name] = p?.[sub.name] !== undefined ? copy(p[sub.name]) : this.#initial(sub, row);
		return row;
	}
	/** Recomputes every derived field that the user has not edited (in field order, so one may derive from an earlier one). */
	sync() {
		const apply = (scope: Scope, f: Exclude<FormField, RowsField> | RowField, key: string) => {
			if (!f.derive || this.touched[key]) return;
			const d = f.derive(scope);
			const next = d === undefined ? blank[f.type]() : copy(d);
			if (!same(scope[f.name], next)) scope[f.name] = next;
		};
		for (const f of this.fields) {
			if (f.type !== 'rows') apply(this.values, f, f.name);
			else this.rows(f).forEach((row, i) => f.fields.forEach((sub) => apply(row, sub, this.rowKey(f, i, sub))));
		}
	}
	/** Every field back to its default, with nothing edited and no errors. */
	reset() {
		const v: Scope = {};
		this.touched = {};
		this.left = {};
		this.rids = {};
		this.origins = {};
		this.uploads = {};
		for (const f of this.fields) v[f.name] = this.#initial(f, v);
		this.values = v;
		this.sync();
		this.errors = {};
		this.jsonBad = {};
		this.epoch++;
		this.patches = {};
	}
	/** Takes the values that `load` provided, which count as edits for derived fields. */
	load(got: Scope | null | undefined) {
		for (const f of this.fields) {
			const d = got?.[f.name];
			if (d === undefined) continue;
			this.values[f.name] = f.type === 'rows' ? this.#rowsOf(f, d as Scope[], true) : copy(d);
			if (f.type !== 'rows' && f.derive) this.touched[f.name] = true;
		}
		this.sync();
	}
	/** The values as plain data, the rows marked with where they came from. */
	flat(): Scope {
		const v = $state.snapshot(this.values) as Scope;
		for (const f of this.fields) if (f.type === 'rows') (v[f.name] as Scope[] | undefined)?.forEach((row, i) => {
			const from = this.origins[f.name]?.[i];
			if (from !== undefined) markRow(row, from);
		});
		return v;
	}
	/** Takes the fields' defaults (JSON values) where they differ from what is shown, and leaves everything else alone, errors and text being typed included. */
	refill() {
		const json = (v: unknown) => JSON.stringify(v);
		for (const f of this.fields) {
			const rids = this.rids[f.name];
			const next = this.#initial(f, this.values);
			if (json(next) !== json(this.values[f.name])) {
				this.values[f.name] = next;
				this.#forget((k) => k === f.name || k.startsWith(`${f.name}.`));
			} else if (rids) this.rids[f.name] = rids;
		}
		// text that does not parse, in a field that is not JSON any more
		const editors = new Set(this.entries(() => true).filter((e) => e.f.type === 'json').map((e) => e.key));
		this.#forget((k) => k in this.jsonBad && !editors.has(k));
	}
	#forget(drop: (key: string) => boolean) {
		for (const rec of [this.errors, this.jsonBad] as Record<string, unknown>[]) for (const k of Object.keys(rec)) if (drop(k)) delete rec[k];
	}

	// (before the first open, e.g. while a dialog renders on the server, the rows are not built yet)
	rows = (f: RowsField) => (this.values[f.name] as Scope[] | undefined) ?? [];
	visible = (f: FormField) => f.visible?.(this.values) !== false;
	/** Visible, and on the current step. */
	shown = (f: FormField) => this.visible(f) && this.#o.shown?.(f) !== false;
	disabled = (f: FormField) => f.disabled?.(this.values) === true;
	rowVisible = (f: RowField, row: Scope) => f.visible?.(row) !== false;
	rowDisabled = (f: RowField, row: Scope) => f.disabled?.(row) === true;
	rowKey = (f: RowsField, i: number, sub: RowField) => `${f.name}.${i}.${sub.name}`;
	testidOf = (f: FormField) => f.testid ?? `${this.#o.testid()}-field-${f.name}`;
	rowTestid = (f: RowsField, i: number, sub: RowField) => `${this.#o.testid()}-field-${f.name}-${i}-${sub.name}`;
	canAdd = (f: RowsField) => f.max === undefined || this.rows(f).length < f.max;
	canRemove = (f: RowsField) => this.rows(f).length > (f.min ?? 0);

	/** An edit by the user: stores it, clears the error, stops a derived field following, and refreshes the derived ones. */
	edit(scope: Scope, name: string, key: string, v: unknown) {
		if (same(scope[name], v)) return;
		scope[name] = v;
		delete this.errors[key];
		this.touched[key] = true;
		this.sync();
		this.#o.edited?.();
	}
	/** A derived field follows the others again. */
	restore(key: string) {
		delete this.touched[key];
		delete this.errors[key];
		this.sync();
		this.#o.edited?.();
	}
	/** The parse error of a `json` field, or none. */
	json(key: string, message: string | undefined) {
		if (message) this.jsonBad[key] = this.errors[key] = message;
		else { delete this.jsonBad[key]; delete this.errors[key]; }
	}
	addRow(f: RowsField) {
		if (!this.canAdd(f)) return;
		// (a rows field that came after the values were filled has none yet)
		this.values[f.name] ??= [];
		this.rids[f.name] ??= [];
		this.origins[f.name] ??= [];
		const rows = this.rows(f);
		rows.push(this.#blankRow(f));
		this.rids[f.name].push(this.#rid++);
		this.origins[f.name].push(null);
		delete this.errors[f.name];
		this.sync();
		this.#o.edited?.();
		const i = rows.length - 1;
		void tick().then(() => this.#rowFocus(f, i));
	}
	removeRow(f: RowsField, i: number) {
		if (!this.canRemove(f)) return;
		this.rows(f).splice(i, 1);
		this.rids[f.name].splice(i, 1);
		this.origins[f.name].splice(i, 1);
		delete this.errors[f.name];
		for (const rec of [this.errors, this.touched, this.left, this.uploads, this.jsonBad] as Record<string, unknown>[]) {
			const moved = Object.entries(rec).filter(([k]) => k.startsWith(`${f.name}.`));
			for (const [k] of moved) delete rec[k];
			for (const [k, v] of moved) {
				const [n, ...sub] = k.slice(f.name.length + 1).split('.');
				if (+n !== i) rec[`${f.name}.${+n > i ? +n - 1 : +n}.${sub.join('.')}`] = v;
			}
		}
		this.sync();
		this.#o.edited?.();
		void tick().then(() => {
			const w = this.#wrapper(f.name);
			const next = w?.querySelector<HTMLButtonElement>(`[data-row="${i}"] [data-rows-remove]:not(:disabled)`);
			(next ?? w?.querySelector<HTMLElement>('[data-rows-add]'))?.focus();
		});
	}
	#rowFocus(f: RowsField, i: number) {
		const row = this.rows(f)[i];
		const first = f.fields.find((sub) => this.rowVisible(sub, row) && !this.rowDisabled(sub, row));
		(first ? this.controlOf(this.rowKey(f, i, first)) : this.#wrapper(f.name)?.querySelector<HTMLElement>('[data-rows-add]'))?.focus();
	}

	/** Every control that is on screen (or the visible ones `which` selects), in order: top-level fields, and the sub-fields of each row (a `rows` field first, for its own error). */
	entries(which: (f: FormField) => boolean = this.shown): FormEntry[] {
		const out: FormEntry[] = [];
		for (const f of this.fields) {
			if (!this.visible(f) || !which(f)) continue;
			const off = this.disabled(f);
			out.push({ key: f.name, f, scope: this.values, tid: this.testidOf(f), off, rows: f.type === 'rows' });
			if (f.type !== 'rows') continue;
			this.rows(f).forEach((row, i) => {
				for (const sub of f.fields) if (this.rowVisible(sub, row)) out.push({ key: this.rowKey(f, i, sub), f: sub, scope: row, tid: this.rowTestid(f, i, sub), off: off || this.rowDisabled(sub, row) });
			});
		}
		return out;
	}

	/** What is wrong with a field's value: text that does not parse, then `required`, then its `validate` (whose answer may be a promise). */
	problem(f: FormField | RowField, key: string, scope: Scope): unknown {
		const v = scope[f.name];
		if (this.jsonBad[key]) return this.jsonBad[key];
		if (f.required && unset(f, v)) return this.#o.required(f.label);
		return (f.validate as ((v: unknown, all: Scope) => unknown) | undefined)?.(v, scope);
	}

	#wrapper = (key: string) => this.root?.querySelector<HTMLElement>(`[data-field="${CSS.escape(key)}"]`);
	/** The element that takes focus and the ARIA attributes of a field: its first input, else its first button. */
	controlOf(key: string): HTMLElement | undefined {
		const w = this.#wrapper(key);
		if (w?.dataset.type === 'rows') return w.querySelector<HTMLElement>('[data-rows-add]') ?? undefined;
		if (w?.dataset.type === 'file') return w.querySelector<HTMLElement>('[role=button]') ?? undefined;
		return (w?.querySelector<HTMLElement>('input:not([type=hidden]), textarea') ?? w?.querySelector<HTMLElement>('button')) ?? undefined;
	}
}
