import type { Snippet } from 'svelte';
import type { DialogIntent } from './dialogs.svelte.js';

/** An option of a `select`, `combobox` or `multiselect` field. */
export type FormOption = { value: string; label: string; description?: string; disabled?: boolean };

/** What a `validate` callback may return: an error message to block the submit, or nothing when the value is fine. */
export type FormMessage = string | null | undefined | false | void;

/** The current value of every field, keyed by `name`. Passed to `validate`, `disabled` and `visible`. */
export type FormAll = Record<string, any>;

type Common<V> = {
	/** Key of this field in the result values. Must be unique within `fields`. */
	name: string;
	/** Visible label. A required field shows `*` after it and gets `aria-required`. */
	label: string;
	/** The field must have a value (non-blank text, a chosen option, a number, at least one tag, a checked box); it is skipped while hidden or disabled. */
	required?: boolean;
	/** Help text under the field (the description of a `checkbox`/`switch`), linked to the control with `aria-describedby`. */
	hint?: string;
	/**
	 * Value of `data-testid` on the field's wrapper element. Defaults to `form-field-<name>`.
	 * The control inside is reachable by its label (`getByLabel`).
	 */
	testid?: string;
	/** Runs on submit after the `required` check, sync or async. Return a message to keep the dialog open with the error shown on this field. `all` holds every field's current value. */
	validate?: (value: V, all: FormAll) => FormMessage | Promise<FormMessage>;
	/** Return true to disable the field (it keeps its value, and is not validated). Re-evaluated whenever any value changes. */
	disabled?: (all: FormAll) => boolean;
	/** Return false to hide the field (it keeps its value, and is not validated). Re-evaluated whenever any value changes. */
	visible?: (all: FormAll) => boolean;
};

/** A single-line text field. Value: `string`. */
export type TextField = Common<string> & { type: 'text'; default?: string; placeholder?: string; /** Native input type, e.g. `email` or `password`. */ inputType?: 'text' | 'email' | 'password' | 'url' | 'tel' };
/** A multi-line text field (Enter adds a line; Ctrl/Cmd+Enter submits). Value: `string`. */
export type TextareaField = Common<string> & { type: 'textarea'; default?: string; placeholder?: string };
/** A number field. Value: `number | null` (`null` when empty), or `number` when `required: true`. */
export type NumberField = Common<number | null> & { type: 'number'; default?: number | null; placeholder?: string; min?: number; max?: number; step?: number };
/** A single choice from `options`. Value: the chosen option's `value`, or `''` when nothing is chosen. */
export type SelectField = Common<string> & { type: 'select'; options: readonly FormOption[]; default?: string; placeholder?: string };
/** A searchable text field with suggestions from `options`. Value: `string`. */
export type ComboboxField = Common<string> & { type: 'combobox'; options: readonly FormOption[]; default?: string; placeholder?: string; /** Accept free text as the value. */ allowCustom?: boolean };
/** Several choices from `options`. Value: `string[]` of option values. */
export type MultiselectField = Common<string[]> & { type: 'multiselect'; options: readonly FormOption[]; default?: readonly string[]; placeholder?: string; /** Offer to create new values from typed text. */ allowCreate?: boolean };
/** A checkbox. Value: `boolean`. With `required` it must be checked. */
export type CheckboxField = Common<boolean> & { type: 'checkbox'; default?: boolean };
/** A switch. Value: `boolean`. With `required` it must be on. */
export type SwitchField = Common<boolean> & { type: 'switch'; default?: boolean };
/** A date picker. Value: `YYYY-MM-DD`, or `''` when empty. */
export type DateField = Common<string> & { type: 'date'; default?: string; min?: string; max?: string; placeholder?: string };
/** A date and time picker. Value: local `YYYY-MM-DDTHH:MM`, or `''` when empty. */
export type DateTimeField = Common<string> & { type: 'datetime'; default?: string; min?: string; max?: string };
/** A duration input. Value: seconds, `number | null` (`number` when `required: true`). */
export type DurationField = Common<number | null> & { type: 'duration'; default?: number | null; min?: number; max?: number; placeholder?: string };
/** A tag list. Value: `string[]`. */
export type TagsField = Common<string[]> & { type: 'tags'; default?: readonly string[]; placeholder?: string; allowDuplicates?: boolean };
/**
 * A field whose control you render with the `custom` snippet of `<FormDialog>` / `dialogs.form()`.
 * Value: `unknown` (whatever the snippet passes to `set`); starts at `default`.
 */
export type CustomField = Common<unknown> & { type: 'custom'; default?: unknown };

/** One field of a form. `type` selects the control and the value type. */
export type FormField =
	| TextField | TextareaField | NumberField | SelectField | ComboboxField | MultiselectField
	| CheckboxField | SwitchField | DateField | DateTimeField | DurationField | TagsField | CustomField;

/** The `type` of every field kind. */
export type FormFieldType = FormField['type'];

type Needed<E, V, Empty> = E extends { required: true } ? V : V | Empty;

/** The value type a single field produces. */
export type FieldValue<E extends FormField> =
	E extends { type: 'text' | 'textarea' | 'combobox' | 'date' | 'datetime' } ? string
	: E extends { type: 'number' | 'duration' } ? Needed<E, number, null>
	: E extends { type: 'select'; options: infer O extends readonly { value: string }[] } ? Needed<E, O[number]['value'], ''>
	: E extends { type: 'multiselect' | 'tags' } ? string[]
	: E extends { type: 'checkbox' | 'switch' } ? boolean
	: unknown;

type Flat<T> = { [K in keyof T]: T[K] } & {};

/**
 * The result of a form: an object keyed by each field's `name`, with a value type per field `type`
 * (see the field types). Infers literal names and option values from `fields` declared in place.
 */
export type FormValues<F extends readonly FormField[]> = Flat<{ [E in F[number] as E['name']]: FieldValue<E> }>;

/** What `onsubmit` may return to keep the dialog open and show errors inline. Anything else (including nothing) closes it. */
export type FormSubmitResult = { /** Messages by field `name`. */ fieldErrors?: Record<string, string>; /** A message for the form as a whole, shown above the footer. */ error?: string } | void | undefined | null;

/** Context passed to the `custom` snippet for each `type: 'custom'` field. */
export type FormCustomContext = {
	field: CustomField;
	/** Current value. */
	value: unknown;
	/** Update the value (clears this field's error). */
	set: (value: unknown) => void;
	/** The error message of this field, if any. */
	error: string | undefined;
	/** Put on the control: the `<label>` of the field points at it. */
	id: string;
	/** Spread onto the control: `aria-invalid`, `aria-describedby`, `aria-required` and `disabled`. */
	attrs: { 'aria-invalid'?: true; 'aria-describedby'?: string; 'aria-required'?: true; disabled?: true };
	disabled: boolean;
};

/** Options shared by `<FormDialog>` and `dialogs.form()`. */
export type FormOptions<F extends readonly FormField[] = readonly FormField[]> = {
	/** Heading of the dialog. */
	title: string;
	/** Text above the fields, linked to the dialog with `aria-describedby`. */
	description?: string;
	fields: F;
	/** Label of the submit button. Defaults to "Save". */
	submitLabel?: string;
	/** Label of the cancel button. Defaults to "Cancel". */
	cancelLabel?: string;
	intent?: DialogIntent;
	/** Dialog width, as on `<Dialog>`. Defaults to `md`. */
	size?: 'sm' | 'md' | 'lg';
	/**
	 * Called with the validated values. May be async: the dialog then stays open and busy (fields, Cancel, Escape and the
	 * close button disabled) until it settles. A thrown error, or a returned `{ fieldErrors, error }`, shows inline and keeps
	 * the dialog open. Otherwise the dialog closes.
	 */
	onsubmit?: (values: FormValues<F>) => unknown;
	/** Renders the control of every `type: 'custom'` field. */
	custom?: Snippet<[FormCustomContext]>;
};
