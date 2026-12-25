import type { Snippet } from 'svelte';
import type { HTMLButtonAttributes } from 'svelte/elements';
import type { DialogIntent } from './dialogs.svelte.js';
import type { LoadPage, LoadResult } from './option-groups.js';
import type { OptionGroup } from './types.js';

/** An option of a `select`, `combobox` or `multiselect` field. */
export type FormOption = { value: string; label: string; description?: string; disabled?: boolean };

/** What a `validate` callback may return: an error message to block the submit, or nothing when the value is fine. */
export type FormMessage = string | null | undefined | false | void;

/** The current value of every field, keyed by `name`. Passed to `validate`, `disabled` and `visible`. */
export type FormAll = Record<string, any>;

/**
 * A fixed default value, or a function that returns one. The function runs every time the dialog opens and receives the
 * values resolved so far (fields before this one, in `fields` order), so a default can depend on earlier fields.
 * A function is always called: to default a `custom` field to a function value, wrap it.
 */
export type FormDefault<D> = D | ((all: FormAll) => D);

/** HTML attributes for the submit or cancel button (`data-testid`, `aria-label`, `class`, ...). The wiring (`type`, `form`, `disabled`, `onclick`) stays under the dialog's control. */
export type FormButtonAttrs = Omit<HTMLButtonAttributes, 'children' | 'type' | 'form' | 'disabled' | 'onclick'>;

type Common<V> = {
	/** Key of this field in the result values. Must be unique within `fields`. */
	name: string;
	/** Visible label. A required field shows `*` after it and gets `aria-required`. */
	label: string;
	/** The field must have a value (non-blank text, a chosen option, a number, at least one tag, a checked box); it is skipped while hidden or disabled. */
	required?: boolean;
	/** Help text under the field (the description of a `checkbox`/`switch`), linked to the control with `aria-describedby`. */
	hint?: string;
	/** Group heading: a heading with this text is shown above the first of a run of top-level fields that share it (nested objects of a JSON Schema). Ignored in a `rows` sub-field. */
	section?: string;
	/** The keys that lead to this field's value in a nested object (set by `schemaToFields`). The form does not use it: `fieldKeyFor` does, to find the field an issue belongs to. Ignored in a `rows` sub-field. */
	path?: readonly string[];
	/**
	 * Value of `data-testid` on the field's control (the input, textarea, or the select / date / duration trigger button),
	 * so `getByTestId` lands where you type. Defaults to `<testid>-field-<name>` (the dialog's `testid`, else `form`). A `custom` field gets it in `attrs`
	 * (`data-testid`) to spread onto your control. The wrapper keeps `data-field="<name>"` for locating the whole field.
	 */
	testid?: string;
	/** Runs on submit after the `required` check, sync or async. Return a message to keep the dialog open with the error shown on this field. `all` holds every field's current value. */
	validate?: (value: V, all: FormAll) => FormMessage | Promise<FormMessage>;
	/** Return true to disable the field (it keeps its value, and is not validated). Re-evaluated whenever any value changes. */
	disabled?: (all: FormAll) => boolean;
	/** Return false to hide the field (it keeps its value, and is not validated). Re-evaluated whenever any value changes. */
	visible?: (all: FormAll) => boolean;
	/**
	 * Makes the field follow other values: while the user has not edited it, its value is `derive(values)`, recomputed
	 * whenever any value changes (a slug from the name). The first edit by the user (touched) stops this; a small "Reset to derived"
	 * button then appears and restores it. A value provided by `load` counts as an edit. Inside a `rows` field `values` are the row's.
	 */
	derive?: (all: FormAll) => V;
	/**
	 * The `name`s of the fields this one depends on (#411). When any of their values changes (an edit, a derived value following, a row
	 * added or removed), this field goes back to its `default` (a function `default` runs again with the current values), loses its error,
	 * and follows its `derive` again; with `dependencyChange: 'revalidate'` it keeps its value instead and is validated again if it was
	 * edited or shows an error. Either way a `combobox` drops the options it loaded, so its `loadOptions` asks again, with the new values,
	 * the next time the list opens. Values that `load` provides clear nothing (an edit form opens on a saved, consistent record).
	 * Dependencies are compared by their JSON value; a chain (A clears B, B clears C) settles in one change. Inside a `rows` field the
	 * names are the row's sub-fields. Used by `<FormDialog>`, `dialogs.form()` and `SchemaFieldset`; `Wizard` ignores it.
	 */
	dependsOn?: readonly string[];
	/** What a change of a `dependsOn` field does: `'reset'` (default) puts this field back to its default, `'revalidate'` keeps the value and checks it again. */
	dependencyChange?: 'reset' | 'revalidate';
};

/** A single-line text field. Value: `string`. */
export type TextField = Common<string> & { type: 'text'; default?: FormDefault<string>; placeholder?: string; /** Native input type, e.g. `email` or `password`. */ inputType?: 'text' | 'email' | 'password' | 'url' | 'tel' };
/** A multi-line text field (Enter adds a line; Ctrl/Cmd+Enter submits). Value: `string`. */
export type TextareaField = Common<string> & { type: 'textarea'; default?: FormDefault<string>; placeholder?: string };
/** A number field. Value: `number | null` (`null` when empty), or `number` when `required: true`. The value is rounded to the decimals of `step`, so to whole numbers by default; `step: 'any'` keeps what was typed. */
export type NumberField = Common<number | null> & { type: 'number'; default?: FormDefault<number | null>; placeholder?: string; min?: number; max?: number; step?: number | 'any' };
/** A single choice from `options`. Value: the chosen option's `value`, or `undefined` while nothing is chosen (the placeholder shows; with `required` it must be chosen before submit). So `default` may be `undefined` (or omitted) even on a `required` select; the submitted value is then always an option's `value`. `''` is an ordinary option value. While an optional select holds a value its list starts with a "None" choice (the `none` label) that empties it. */
export type SelectField = Common<string> & { type: 'select'; options: readonly (FormOption | OptionGroup)[]; default?: FormDefault<string>; placeholder?: string };
/** A searchable text field with suggestions from `options`. Value: `string`. */
export type ComboboxField = Common<string> & {
	type: 'combobox'; options: readonly (FormOption | OptionGroup)[]; default?: FormDefault<string>; placeholder?: string;
	/** Accept free text as the value. */ allowCustom?: boolean;
	/**
	 * Async source (server search) instead of filtering `options`. Receives the typed query, an `AbortSignal` for stale requests, the page
	 * to load (`LoadPage`; a loader may ignore it) and a snapshot of the form's current values (`all`; the row's inside a `rows` field), so
	 * the options can depend on other fields (#411). It runs each time the list opens and as you type. List the fields it reads in
	 * `dependsOn`: a change then clears a choice that may no longer be allowed and drops the options already loaded. Returns the options,
	 * or `{ options, total, nextCursor }` to page them as `Combobox.loadOptions` does. A two-argument loader returning an array still works.
	 */
	loadOptions?: (query: string, signal: AbortSignal, page: LoadPage, all: FormAll) => Promise<LoadResult<FormOption | OptionGroup>>;
};
/** Several choices from `options`. Value: `string[]` of option values. */
export type MultiselectField = Common<string[]> & { type: 'multiselect'; options: readonly (FormOption | OptionGroup)[]; default?: FormDefault<readonly string[]>; placeholder?: string; /** Offer to create new values from typed text. */ allowCreate?: boolean };
/** A checkbox. Value: `boolean`. With `required` it must be checked. */
export type CheckboxField = Common<boolean> & { type: 'checkbox'; default?: boolean };
/** A switch. Value: `boolean`. With `required` it must be on. */
export type SwitchField = Common<boolean> & { type: 'switch'; default?: boolean };
/** A date picker. Value: `YYYY-MM-DD`, or `''` when empty. */
export type DateField = Common<string> & { type: 'date'; default?: FormDefault<string>; min?: string; max?: string; placeholder?: string };
/** A date and time picker. Value: local `YYYY-MM-DDTHH:MM`, or `''` when empty. */
export type DateTimeField = Common<string> & { type: 'datetime'; default?: FormDefault<string>; min?: string; max?: string };
/** A duration input. Value: seconds, `number | null` (`number` when `required: true`). */
export type DurationField = Common<number | null> & { type: 'duration'; default?: FormDefault<number | null>; min?: number; max?: number; placeholder?: string };
/** A tag list. Value: `string[]`. */
export type TagsField = Common<string[]> & { type: 'tags'; default?: FormDefault<readonly string[]>; placeholder?: string; allowDuplicates?: boolean };
/**
 * A field whose control you render with the `custom` snippet of `<FormDialog>` / `dialogs.form()`.
 * Value: `unknown` (whatever the snippet passes to `set`); starts at `default`.
 */
export type CustomField = Common<unknown> & { type: 'custom'; default?: FormDefault<unknown> };

/**
 * A JSON value edited as text: the editor from the `jsonEditor` snippet of `<FormDialog>` on desktop, else a monospace textarea (a phone, or when no editor is given).
 * The text is parsed as you type and an invalid document shows an inline error and blocks the submit. Value: the parsed JSON (`undefined` while the text is empty; with `required` it must not be).
 */
export type JsonField = Common<unknown> & {
	type: 'json';
	default?: FormDefault<unknown>;
	placeholder?: string;
	/** Passed to the `jsonEditor` snippet (a JSON Schema for diagnostics and completion in the editor). */
	schema?: object;
};

/** What the `jsonEditor` snippet receives for each `type: 'json'` field. Wire `text` to the editor and call `onchange` with every edit. */
export type JsonEditorContext = {
	field: JsonField;
	/** The current text (formatted JSON, or whatever the user typed while it does not parse). */
	text: string;
	/** Report the editor's new text. */
	onchange: (text: string) => void;
	/** The error to show: the parse error, else the field's own error. */
	error: string | undefined;
	/** Put on the editor's focusable element: the label points at it. */
	id: string;
	/** `data-testid`, `aria-invalid`, `aria-describedby`, `aria-required` and `disabled` for the editor's element. */
	attrs: { 'data-testid': string; 'aria-invalid'?: true; 'aria-describedby'?: string; 'aria-required'?: true; disabled?: true };
	disabled: boolean;
	/** The accessible name. */
	label: string;
};

/**
 * A file chooser backed by `FileUpload` (click, keyboard, drag and drop). Value: `File | null` (`File` when `required: true`), or `File[]` with `multiple: true`.
 * Files that fail `accept`, `maxSize` or `maxFiles` are listed with their error and left out of the value. `required` needs at least one valid file.
 */
export type FileField = Common<File | File[] | null> & {
	type: 'file';
	/** A file field starts empty. */
	default?: undefined;
	/** Accepted types, e.g. `.csv,image/*,application/pdf`. */
	accept?: string;
	/** Allow several files; the value is then `File[]`. Default: one file, a new choice replacing the current one. */
	multiple?: boolean;
	/** Largest file, in bytes. */
	maxSize?: number;
	/** Most files (with `multiple`). */
	maxFiles?: number;
	/** Replaces the "Drop files here or browse" text. */
	prompt?: string;
};

/** The field kinds that may appear inside a `rows` field (anything but `custom` and nested `rows`). */
export type RowField =
	| TextField | TextareaField | NumberField | SelectField | ComboboxField | MultiselectField
	| CheckboxField | SwitchField | DateField | DateTimeField | DurationField | TagsField | FileField | JsonField;

/**
 * Repeatable rows: each row renders `fields` (any field type but `custom` and `rows`), with Add and Remove buttons.
 * Value: an array with one object per row, keyed by the sub-fields' `name` (typed from `fields`).
 * In a sub-field, `validate`, `visible`, `disabled`, `default` and `derive` receive the row's values as `all`.
 * Sub-field errors are shown in their row; test ids are `<testid>-field-<name>-<row>-<sub>` (row from 0), and the buttons
 * `<testid>-field-<name>-add` and `<testid>-field-<name>-remove-<row>`. `required` means at least one row; `validate` gets all the rows.
 */
export type RowsField<S extends readonly RowField[] = readonly RowField[]> = Omit<Common<Array<Record<string, any>>>, 'derive'> & {
	type: 'rows';
	/** The sub-fields of every row, in order. Declare in place (or `as const`) so the row type is inferred. */
	fields: S;
	/** Fewest rows: the form opens with at least this many, and Remove is disabled at it. Default 0. */
	min?: number;
	/** Most rows: Add is disabled at it. Default unlimited. */
	max?: number;
	/** Accessible name of the Add button. Defaults to `Add <rowLabel>`. */
	addLabel?: string;
	/** What one row is called in button names: Remove button reads `Remove <rowLabel> 2`. Defaults to `row`. */
	rowLabel?: string;
	/** Initial rows (each a partial row; missing keys take the sub-field's default), or a function returning them. Default: `min` blank rows. */
	default?: FormDefault<ReadonlyArray<Record<string, any>>>;
};

/**
 * Identity helper that keeps a field's literal `name`, `type` and option values, for fields built in shared helper functions:
 * `const nameField = () => defineField({ name: 'name', type: 'text', label: 'Name', required: true })`.
 * Without it (or `as const`) a returned object literal widens `name` to `string` and the inferred values lose their keys.
 */
export function defineField<const T extends FormField>(field: T): T {
	return field;
}

/** `defineField` for a list: keeps the literal names and types, so `FormValues<typeof list>` is exact. Spread it into `fields`. */
export function defineFields<const F extends readonly FormField[]>(fields: F): F {
	return fields;
}

/** One field of a form. `type` selects the control and the value type. */
export type FormField =
	| TextField | TextareaField | NumberField | SelectField | ComboboxField | MultiselectField
	| CheckboxField | SwitchField | DateField | DateTimeField | DurationField | TagsField | FileField | JsonField | CustomField | RowsField;

/** The `type` of every field kind. */
export type FormFieldType = FormField['type'];

/** Option values of a `select`: the literal union when `options` lists some, else `string` (an empty array, e.g. options supplied by `load`, would infer `never`). */
type OptionValue<O extends readonly (FormOption | OptionGroup)[]> = [EntryValue<O[number]>] extends [never] ? string : EntryValue<O[number]>;
/** The option value(s) of one entry: a plain option's `value`, or every value inside a group. */
type EntryValue<E> = E extends { options: readonly { value: infer V }[] } ? V : E extends { value: infer V } ? V : never;

type Needed<E, V, Empty> = E extends { required: true } ? V : V | Empty;

/** The value type a single field produces. */
export type FieldValue<E extends FormField> =
	E extends { type: 'text' | 'textarea' | 'combobox' | 'date' | 'datetime' } ? string
	: E extends { type: 'number' | 'duration' } ? Needed<E, number, null>
	: E extends { type: 'select'; options: infer O extends readonly (FormOption | OptionGroup)[] } ? Needed<E, OptionValue<O>, undefined>
	: E extends { type: 'multiselect' | 'tags' } ? string[]
	: E extends { type: 'file'; multiple: true } ? File[]
	: E extends { type: 'file' } ? Needed<E, File, null>
	: E extends { type: 'checkbox' | 'switch' } ? boolean
	: E extends { type: 'json' } ? unknown
	: E extends { type: 'rows'; fields: infer S extends readonly RowField[] } ? Array<FormValues<S>>
	: unknown;

type Flat<T> = { [K in keyof T]: T[K] } & {};

/**
 * The result of a form: an object keyed by each field's `name`, with a value type per field `type`
 * (see the field types). Infers literal names and option values from `fields` declared in place.
 */
export type FormValues<F extends readonly FormField[]> = Flat<{ [E in F[number] as E['name']]: FieldValue<E> }>;

/** Values `load` may provide: like `FormValues`, but a `rows` field takes partial rows (missing keys keep the sub-field's default). */
export type FormLoadValues<F extends readonly FormField[]> = Flat<{ [E in F[number] as E['name']]?: E extends { type: 'rows'; fields: infer S extends readonly RowField[] } ? Array<Partial<FormValues<S>>> : FieldValue<E> }>;

/** What `onsubmit` may return to keep the dialog open and show errors inline. Anything else (including nothing) closes it. */
export type FormSubmitResult = { /** Messages by field `name`. */ fieldErrors?: Record<string, string>; /** A message for the form as a whole, shown above the footer. */ error?: string } | void | undefined | null;

/** Context passed to the `custom` snippet for each `type: 'custom'` field. */
export type FormCustomContext = {
	field: CustomField;
	/** Current value. */
	value: unknown;
	/** Current value of every field, keyed by `name`. */
	all: FormAll;
	/** Update the value (clears this field's error). */
	set: (value: unknown) => void;
	/** The error message of this field, if any. */
	error: string | undefined;
	/** Put on the control: the `<label>` of the field points at it. */
	id: string;
	/** Spread onto the control: `data-testid` (the field's `testid`), `aria-invalid`, `aria-describedby`, `aria-required` and `disabled`. */
	attrs: { 'data-testid': string; 'aria-invalid'?: true; 'aria-describedby'?: string; 'aria-required'?: true; disabled?: true };
	disabled: boolean;
};

/** What `load` may change about one field besides its value, once it has fetched it. */
export type FormFieldPatch = {
	/** Replaces the options of a `select`, `combobox` or `multiselect` field (fetched on open). Ignored for other types. */
	options?: readonly (FormOption | OptionGroup)[];
	/** Replaces the field's `hint` (shown as its help text). */
	description?: string;
	/** For a `rows` field: patches of its sub-fields by `name`, applied to every row. */
	fields?: Record<string, Omit<FormFieldPatch, 'fields'>>;
};

/**
 * The structured result of `load`: `values` replace the defaults, `fields` patches fields by `name`. A plain `{ [name]: value }` object
 * is still accepted; it is read as structured only when it has a `values` or `fields` key and no field is named like that.
 */
export type FormLoadResult<F extends readonly FormField[] = readonly FormField[]> = {
	values?: FormLoadValues<F>;
	fields?: { [K in F[number]['name']]?: FormFieldPatch };
};

/** One page of a multi-step form: the title shown in the step indicator and the `name`s of the fields on it. */
export type FormStep = {
	title: string;
	/** Shown under the title in the step indicator. */
	description?: string;
	/** Field `name`s on this step, in the order the `fields` array gives. A field named in no step appears on the last one. */
	fields: readonly string[];
};

/** Options shared by `<FormDialog>` and `dialogs.form()`. */
export type FormOptions<F extends readonly FormField[] = readonly FormField[]> = {
	/** Heading of the dialog. */
	title: string;
	/** Text above the fields, linked to the dialog with `aria-describedby`. */
	description?: string;
	fields: F;
	/**
	 * Split the fields over steps (see `FormStep`). A step indicator shows the progress; Back and Next move between steps (Enter in a
	 * single-line field is Next), and Next validates only the visible, enabled fields of its step. The last step's button is the submit
	 * button, which validates every step (and returns to the first step with an error) before `onsubmit`. Values, `derive`, `rows`, `file` and
	 * `load` work as in a single-step form; the value type is unchanged. Closing the dialog and reopening it starts at step 1.
	 */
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
	/** Prefix for test ids: `new-branch` gives `new-branch-submit`, `new-branch-cancel` and `new-branch-field-<name>`. A field's `testid` or a `data-testid` in the button attrs wins. */
	testid?: string;
	/** Fetches defaults each time the dialog opens; fields and submit are disabled until it settles. Returned values (by field `name`) replace the synchronous defaults; `{ values, fields }` can also set per-field `options` and `description`; a rejection shows as the form error. */
	load?: () => Promise<FormLoadValues<F> | FormLoadResult<F>>;
	/**
	 * Called with the validated values. May be async: the dialog then stays open and busy (fields, Cancel, Escape and the
	 * close button disabled) until it settles. A thrown error, or a returned `{ fieldErrors, error }`, shows inline and keeps
	 * the dialog open. Otherwise the dialog closes.
	 */
	onsubmit?: (values: FormValues<F>) => unknown;
	/** Renders the control of every `type: 'custom'` field. */
	custom?: Snippet<[FormCustomContext]>;
	/** The code editor for `type: 'json'` fields on desktop (see `JsonEditorContext`); without it, or on a phone, a monospace textarea. */
	jsonEditor?: Snippet<[JsonEditorContext]>;
};
