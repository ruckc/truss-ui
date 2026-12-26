import { formText, type FileField, type FormField, type FormStep, type JsonField, type RowsField } from './form.js';
import { labelFor } from './labels.js';

const WIZARD_DEFAULTS = { required: (label: string): string => `${label} is required` };
/** The default text of the error of an empty required field (`Wizard`'s `labels.required`). */
export const defaultRequiredText = WIZARD_DEFAULTS.required;

/**
 * The field kinds a `Wizard` renders: every `FormDialog` field kind except `rows`, `file` and `json`. A `Wizard` has no `when` (a step's
 * fields are fixed), so the key is typed out rather than silently ignored.
 */
export type WizardField = Exclude<FormField, RowsField | FileField | JsonField> extends infer F ? (F extends unknown ? Omit<F, 'when'> & { when?: never } : never) : never;

const BLANK: Record<WizardField['type'], () => unknown> = {
	text: () => '', textarea: () => '', number: () => null, select: () => undefined, combobox: () => '', multiselect: () => [],
	checkbox: () => false, switch: () => false, date: () => '', datetime: () => '', duration: () => null, tags: () => [], custom: () => undefined
};

const copy = (d: unknown) => (Array.isArray(d) ? [...d] : d);

/** The starting values: each field's `default` (a function receives the values resolved so far), else the empty value of its kind. */
export function initialValues(fields: readonly WizardField[], given: Record<string, unknown> = {}): Record<string, any> {
	const v: Record<string, any> = {};
	for (const f of fields) {
		const d: unknown = has(given, f.name) ? given[f.name] : typeof f.default === 'function' ? (f.default as (all: Record<string, unknown>) => unknown)(v) : f.default;
		v[f.name] = d === undefined ? BLANK[f.type]() : copy(d);
	}
	return v;
}
const has = (o: Record<string, unknown>, k: string) => o[k] !== undefined;

/** True when a required field has no value: a select is empty until chosen (`''` can be an option); text must not be blank. */
export function isEmpty(f: WizardField, v: unknown): boolean {
	if (f.type === 'select') return v === undefined;
	return v == null || v === false || (typeof v === 'string' ? !v.trim() : Array.isArray(v) && !v.length);
}

/** The index of the step a field is on; a field named in no step is on the last one. */
export function stepOf(steps: readonly FormStep[], fieldName: string): number {
	const i = steps.findIndex((s) => s.fields.includes(fieldName));
	return i < 0 ? steps.length - 1 : i;
}

/**
 * Messages by field name for the visible, enabled fields that `which` selects: `required`, then `validate` (sync or async).
 * `required` makes the message of an empty required field from its label (the app-wide `Wizard` label `required` by default).
 */
export async function validateFields(
	fields: readonly WizardField[],
	values: Record<string, any>,
	which: (f: WizardField) => boolean = () => true,
	required: (label: string) => string = labelFor('Wizard', 'required', WIZARD_DEFAULTS.required)
): Promise<Record<string, string>> {
	const found: Record<string, string> = {};
	await Promise.all(fields.map(async (f) => {
		if (!which(f) || f.visible?.(values) === false || f.disabled?.(values) === true) return;
		if (f.required && isEmpty(f, values[f.name])) { found[f.name] = required(formText(f.label, values)); return; }
		const m = await (f.validate as ((v: unknown, all: Record<string, unknown>) => unknown) | undefined)?.(values[f.name], values);
		if (m) found[f.name] = String(m);
	}));
	return found;
}

/** The first step (lowest index) that has an error among `errors` (keys are field names), or -1. */
export function firstErrorStep(steps: readonly FormStep[], errors: Record<string, string>): number {
	const at = Object.keys(errors).map((k) => stepOf(steps, k));
	return at.length ? Math.min(...at) : -1;
}
