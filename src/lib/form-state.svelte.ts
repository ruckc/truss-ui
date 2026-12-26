import { tick } from 'svelte';
import { DEV } from 'esm-env';
import { formLeaves, formText, type ColumnsField, type FormField, type FormFieldPatch, type FormItem, type RowField, type RowsField } from './form.js';
import type { UploadItem } from './types.js';
import { markRow, rowOrigin, type RowOrigin } from './row-origin.js';

type Scope = Record<string, any>;

/** One control (or `rows` group) on screen: its key (`name`, or `name.<row>.<sub>`), the values it belongs to, its test id and whether it is disabled. */
export type FormEntry = { key: string; f: FormField | RowField; scope: Scope; tid: string; off: boolean; rows?: boolean };

const blank: Record<Exclude<FormField['type'], 'rows'>, () => unknown> = {
	text: () => '', textarea: () => '', number: () => null, select: () => undefined, combobox: () => '', multiselect: () => [],
	checkbox: () => false, switch: () => false, date: () => '', datetime: () => '', duration: () => null, tags: () => [], file: () => null, json: () => undefined, custom: () => undefined
};
const copy = (d: unknown) => (Array.isArray(d) ? [...d] : d);
const same = (a: unknown, b: unknown): boolean =>
	Object.is(a, b) || (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => same(x, b[i])));
const empty = (v: unknown) => v == null || v === false || (typeof v === 'string' ? !v.trim() : Array.isArray(v) && !v.length);
/** Whether a field has no value. A select is empty until an option is chosen, and `''` can be an option. */
const unset = (f: FormField | RowField, v: unknown) => (f.type === 'select' || f.type === 'json' ? v === undefined : empty(v));

type Options = {
	/** The entries of `fields`: fields, and (#419) `content` and `columns` groups. */
	fields: () => readonly FormItem[];
	/** Whether an entry is on screen at all (the current step), on top of its own `visible` and `when`. A field in a `columns` group is asked about through its group. */
	shown?: (f: FormItem) => boolean;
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
	#errors = $state<Record<string, string>>({});
	/**
	 * Messages set from outside (a submit, the server) or by a JSON field; an edit of the field clears its own. Replacing the whole record
	 * (a submit's validation, a reset) also drops every async revalidation still on its way.
	 */
	get errors() {
		return this.#errors;
	}
	set errors(v: Record<string, string>) {
		this.#era++;
		this.#errors = v;
	}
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
	/** Bumped, by key, each time a field's `dependsOn` values change (#411): its control starts over (a combobox forgets the options it loaded). */
	gens = $state<Record<string, number>>({});
	/** The JSON of each dependent field's `dependsOn` values as last seen, by the values (or row) object it lives in. */
	#deps = new WeakMap<Scope, Record<string, string>>();
	/**
	 * A token per key, bumped by every revalidation and by everything else that decides the field's message (an edit, a restore, a JSON
	 * parse error, a reset by a dependency), so the answer of a slow async `validate` started for an older value is dropped.
	 */
	#checks = new Map<string, number>();
	/** Bumped when the messages are replaced wholesale: every pending revalidation is dropped. */
	#era = 0;
	/** `dependsOn` names already warned about as matching no field (development builds only). */
	#warned = new Set<string>();
	#rid = 0;
	#o: Options;
	/** The entries, the fields that hold values (`columns` opened, `content` left out), and the `columns` group of each name inside one. */
	#tree = $derived.by(() => {
		const items = this.#o.fields();
		const group = new Map<string, ColumnsField>();
		for (const it of items) if (it.type === 'columns') for (const sub of it.fields) group.set(sub.name, it);
		return { items, leaves: formLeaves(items), group };
	});

	constructor(o: Options) {
		this.#o = o;
	}

	/** The fields that hold values, in order (the fields of `columns` groups included). */
	get fields(): FormField[] {
		return this.#tree.leaves;
	}
	/** The entries as given: fields, `content` and `columns` groups. */
	get items(): readonly FormItem[] {
		return this.#tree.items;
	}
	/** The `columns` group a field or `content` sits in. */
	groupOf = (name: string) => this.#tree.group.get(name);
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
	/**
	 * Recomputes every derived field that the user has not edited (in field order, so one may derive from an earlier one), then applies
	 * `dependsOn` (#411): a field whose dependencies changed is reset or revalidated, which may change what others derive or depend on, so
	 * it repeats until nothing moves. `follow: false` only records the dependencies' values as the new baseline (values from `load`).
	 */
	sync(follow = true) {
		const apply = (scope: Scope, f: Exclude<FormField, RowsField> | RowField, key: string) => {
			if (!f.derive || this.touched[key]) return;
			const d = f.derive(scope);
			const next = d === undefined ? blank[f.type]() : copy(d);
			if (!same(scope[f.name], next)) scope[f.name] = next;
		};
		for (let pass = 0; ; pass++) {
			for (const f of this.fields) {
				if (f.type !== 'rows') apply(this.values, f, f.name);
				else this.rows(f).forEach((row, i) => f.fields.forEach((sub) => apply(row, sub, this.rowKey(f, i, sub))));
			}
			// (a cycle of dependencies cannot loop forever: after a few rounds the values are only recorded)
			if (!this.#follow(follow && pass < 8)) break;
		}
		this.#dropAbsent();
	}
	/** A field that `when` takes out of the form loses its message, and a validation of it still on its way is dropped (#419). */
	#dropAbsent() {
		for (const f of this.fields) {
			if (!this.present(f)) this.#forget((k) => k === f.name || k.startsWith(`${f.name}.`));
			else if (f.type === 'rows') this.rows(f).forEach((row, i) => f.fields.forEach((sub) => {
				if (sub.when?.(row) === false) { const key = this.rowKey(f, i, sub); this.#forget((k) => k === key); }
			}));
		}
	}
	/** Compares each dependent field's `dependsOn` values with the last seen ones and resets or revalidates it when they differ. Returns whether a value was reset. */
	#follow(apply: boolean): boolean {
		let moved = false, remount = false;
		const visit = (scope: Scope, f: FormField | RowField, key: string, live: boolean, names: readonly { name: string }[], inRow = false) => {
			if (!f.dependsOn?.length) return;
			if (DEV) this.#checkDeps(f, names, inRow);
			let seen = this.#deps.get(scope);
			if (!seen) this.#deps.set(scope, (seen = {}));
			const now = JSON.stringify(f.dependsOn.map((n) => $state.snapshot(scope[n]) ?? null));
			const was = seen[f.name];
			seen[f.name] = now;
			if (!apply || was === undefined || was === now) return;
			this.gens[key] = (this.gens[key] ?? 0) + 1;
			if (!remount) { remount = true; void tick().then(() => this.painted++); } // the new control gets its attributes
			if (f.dependencyChange === 'revalidate') return this.#recheck(f, key, scope, live);
			const next = this.#initial(f, scope);
			delete this.touched[key];
			delete this.uploads[key];
			this.#forget((k) => k === key || k.startsWith(`${key}.`));
			if (!same(scope[f.name], next)) { scope[f.name] = next; moved = true; }
		};
		for (const f of this.fields) {
			const live = this.visible(f) && !this.disabled(f);
			visit(this.values, f, f.name, live, this.fields);
			if (f.type === 'rows') this.rows(f).forEach((row, i) => f.fields.forEach((sub) => visit(row, sub, this.rowKey(f, i, sub), live && this.rowVisible(sub, row) && !this.rowDisabled(sub, row), f.fields, true)));
		}
		return moved;
	}
	/** Validates a field again after a dependency changed, when it is on screen and was edited or already shows an error. */
	#recheck(f: FormField | RowField, key: string, scope: Scope, live: boolean) {
		if (!live || !(this.touched[key] || this.errors[key])) return;
		const n = this.#stamp(key), era = this.#era;
		const show = (m: unknown) => {
			if (this.#checks.get(key) !== n || this.#era !== era) return;
			if (m) this.errors[key] = String(m);
			else delete this.errors[key];
		};
		const m = this.problem(f, key, scope);
		if (typeof (m as PromiseLike<unknown> | undefined)?.then === 'function') Promise.resolve(m).then(show, () => {});
		else show(m);
	}
	/** Drops the pending revalidations inside the rows of the rows field `name` (`name.<row>.<field>`), whose keys move when a row is removed. */
	#forgetChecks(name: string) {
		for (const k of this.#checks.keys()) if (k.startsWith(`${name}.`)) this.#stamp(k);
	}
	/** A new token for `key`: a revalidation of it still on its way is dropped. */
	#stamp(key: string) {
		const n = (this.#checks.get(key) ?? 0) + 1;
		this.#checks.set(key, n);
		return n;
	}
	/** Development builds: warns once about a `dependsOn` name that matches no field (a typo would otherwise never reset or revalidate anything). */
	#checkDeps(f: FormField | RowField, names: readonly { name: string }[], inRow: boolean) {
		for (const d of f.dependsOn!) {
			const id = `${f.name}\0${d}`;
			if (this.#warned.has(id) || names.some((x) => x.name === d)) continue;
			this.#warned.add(id);
			console.warn(`[truss] form field "${f.name}" has dependsOn "${d}", but there is no field named "${d}"${inRow ? ' in its row' : ''}; it is ignored.`);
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
		this.sync(false);
	}
	/** The values as plain data, the rows marked with where they came from. A field that `when` takes out of the form is left out (#419). */
	flat(): Scope {
		const v = $state.snapshot(this.values) as Scope;
		for (const f of this.fields) {
			if (!this.present(f)) { delete v[f.name]; continue; }
			if (f.type === 'rows') (v[f.name] as Scope[] | undefined)?.forEach((row, i) => {
				const live = this.rows(f)[i];
				for (const sub of f.fields) if (live && sub.when?.(live) === false) delete row[sub.name];
				const from = this.origins[f.name]?.[i];
				if (from !== undefined) markRow(row, from);
			});
		}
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
		this.#follow(false);
		// text that does not parse, in a field that is not JSON any more
		const editors = new Set(this.entries(() => true).filter((e) => e.f.type === 'json').map((e) => e.key));
		this.#forget((k) => k in this.jsonBad && !editors.has(k));
	}
	#forget(drop: (key: string) => boolean) {
		for (const k of this.#checks.keys()) if (drop(k)) this.#stamp(k);
		for (const rec of [this.errors, this.jsonBad] as Record<string, unknown>[]) for (const k of Object.keys(rec)) if (drop(k)) delete rec[k];
	}

	// (before the first open, e.g. while a dialog renders on the server, the rows are not built yet)
	rows = (f: RowsField) => (this.values[f.name] as Scope[] | undefined) ?? [];
	/** In the form: neither its own `when` nor its `columns` group's says otherwise (#419). */
	present = (f: FormField) => f.when?.(this.values) !== false && this.groupOf(f.name)?.when?.(this.values) !== false;
	/** In the form, and not hidden by `visible`. */
	visible = (f: FormField) => this.present(f) && f.visible?.(this.values) !== false;
	/** Visible, and on the current step. */
	shown = (f: FormField) => this.visible(f) && this.#o.shown?.(this.groupOf(f.name) ?? f) !== false;
	/** Whether an entry is on screen: a field as `shown`; `content` by its `when`; a `columns` group by its `when` and while one of its entries is. */
	itemShown = (it: FormItem): boolean => {
		if (it.type === 'columns') return it.when?.(this.values) !== false && this.#o.shown?.(it) !== false && it.fields.some((sub) => this.itemShown(sub));
		if (it.type !== 'content') return this.shown(it);
		const g = this.groupOf(it.name);
		return it.when?.(this.values) !== false && g?.when?.(this.values) !== false && this.#o.shown?.(g ?? it) !== false;
	};
	disabled = (f: FormField) => f.disabled?.(this.values) === true;
	/** A field's label, read with the values it lives in (a function label, #419). */
	labelOf = (f: FormField | RowField, scope: Scope = this.values) => formText(f.label, scope);
	rowVisible = (f: RowField, row: Scope) => f.when?.(row) !== false && f.visible?.(row) !== false;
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
		this.#stamp(key);
		delete this.errors[key];
		this.touched[key] = true;
		this.sync();
		this.#o.edited?.();
	}
	/** A derived field follows the others again. */
	restore(key: string) {
		this.#stamp(key);
		delete this.touched[key];
		delete this.errors[key];
		this.sync();
		this.#o.edited?.();
	}
	/** The parse error of a `json` field, or none. */
	json(key: string, message: string | undefined) {
		this.#stamp(key);
		if (message) this.jsonBad[key] = this.errors[key] = message;
		else { delete this.jsonBad[key]; delete this.errors[key]; }
	}
	addRow(f: RowsField) {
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
		this.rows(f).splice(i, 1);
		this.rids[f.name].splice(i, 1);
		this.origins[f.name].splice(i, 1);
		// the keys of later rows move: a pending revalidation of this field's rows would land on the wrong row (other fields' are kept)
		this.#forgetChecks(f.name);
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
		if (f.required && unset(f, v)) return this.#o.required(this.labelOf(f, scope));
		return (f.validate as ((v: unknown, all: Scope) => unknown) | undefined)?.(v, scope);
	}

	#wrapper = (key: string) => this.root?.querySelector<HTMLElement>(`[data-field="${CSS.escape(key)}"]`);
	/** The element that takes focus and the ARIA attributes of a field: its first input, else its first button. */
	controlOf(key: string): HTMLElement | undefined {
		const w = this.#wrapper(key);
		if (w?.dataset.type === 'rows') return w.querySelector<HTMLElement>('[data-rows-add]')!;
		if (w?.dataset.type === 'file') return w.querySelector<HTMLElement>('[role=button]')!;
		return (w?.querySelector<HTMLElement>('input:not([type=hidden]), textarea') ?? w?.querySelector<HTMLElement>('button')) ?? undefined;
	}
}
