import type { JsonControlLabels } from './JsonControl.svelte';

/** The texts of form fields, shared by `FormDialog` (and `SchemaForm`) and `SchemaFieldset`. Both read them under the name `FormDialog`. */
export type FormFieldsLabels = {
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
	/** The choice of an optional select that empties it, offered while it holds a value. */
	none: string;
	/** Texts of JSON fields. */
	json: Partial<JsonControlLabels>;
};
export const FIELDS_DEFAULTS: FormFieldsLabels = {
	required: (l) => `${l} is required`,
	errors: (n, m) => `${n === 1 ? '1 error' : `${n} errors`}: ${m.join('. ')}`,
	resetToDerived: 'Reset to derived',
	resetField: (l) => `Reset ${l} to derived`,
	row: (l, n) => `${l} ${n}`,
	rowName: 'row',
	remove: 'Remove',
	removeRow: (l, n) => `Remove ${l} ${n}`,
	add: (l) => `Add ${l}`,
	none: 'None',
	json: {}
};
