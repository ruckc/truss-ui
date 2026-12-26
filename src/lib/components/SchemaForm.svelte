<script lang="ts">
	import type { Snippet } from 'svelte';
	import FormDialog from './FormDialog.svelte';
	import { beyondReach, buildFields, fieldKeyFor, validateSchema, type JsonSchema, type SchemaFieldsOptions } from '../schema.js';
	import type { DialogIntent } from '../dialogs.svelte.js';
	import type { FormButtonAttrs, FormSubmitResult, JsonEditorContext } from '../form.js';

	/**
	 * A modal form generated from a JSON Schema (draft 2020-12 / draft-07 subset), editing a plain nested object: `value` goes in, the edited
	 * object comes out of `onsubmit` / `onclose`. The fields come from `schemaToFields` (see it for the mapping: strings, numbers, booleans, enums,
	 * arrays, nested objects as sections, arrays of objects as rows, and a JSON editor for whatever cannot be a field).
	 *
	 * On submit the object is rebuilt (what was not touched stays exactly as it was, an optional field left empty is left out; `null` where the schema does not allow it means "not set") and checked with
	 * `validateSchema`; problems show on their fields (`config.url`, `steps.0.name`), or as the form error when no field shows them. What the user could
	 * not correct, a value in a `readOnly` (disabled) field that is as it was, does not count. Then `onsubmit(value)` runs; like `FormDialog` it may return `{ fieldErrors, error }` (keyed by the same dotted paths) to keep the dialog open.
	 * Plug a code editor into the JSON fields with the `jsonEditor` snippet; on a phone (`device.compactEditing`) they are monospace textareas.
	 */
	let {
		open = $bindable(false),
		title,
		schema,
		value,
		options,
		listSeparators,
		description,
		submitLabel,
		cancelLabel,
		intent,
		size,
		submitAttrs,
		cancelAttrs,
		testid,
		onsubmit,
		onclose,
		jsonEditor
	}: {
		/** Whether the dialog is shown. Bindable. */
		open?: boolean;
		/** Heading of the dialog. */
		title: string;
		/** The JSON Schema describing the value. Its `title` / `description` per property become labels and hints. */
		schema: JsonSchema;
		/** The current value: it fills the form each time the dialog opens, and keys the schema does not describe are kept in the result. */
		value?: unknown;
		/** Options of `schemaToFields` (e.g. `omit`). */
		options?: Omit<SchemaFieldsOptions, 'value'>;
		/** What ends a value in every list field (an `array` of strings), as in `SchemaFieldset`. A property's own `x-truss-separators` wins. Default: `[',', 'Enter']`. */
		listSeparators?: readonly string[];
		/** Text above the fields. */
		description?: string;
		/** Label of the submit button. Defaults to "Save". */
		submitLabel?: string;
		/** Label of the cancel button. Defaults to "Cancel". */
		cancelLabel?: string;
		intent?: DialogIntent;
		/** Dialog width. Defaults to `md`. */
		size?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
		submitAttrs?: FormButtonAttrs;
		cancelAttrs?: FormButtonAttrs;
		/** Prefix for test ids: `<testid>-field-<dotted.path>`, `<testid>-submit`, `<testid>-cancel`. */
		testid?: string;
		/** Called with the validated value (the nested object). May be async and may return `{ fieldErrors, error }`. */
		onsubmit?: (value: any) => unknown;
		/** Called after the dialog closed: the submitted value, or `null` when dismissed. */
		onclose?: (value: any) => void;
		/** The code editor for JSON fields on desktop (see `FormDialog`'s `jsonEditor`). */
		jsonEditor?: Snippet<[JsonEditorContext]>;
	} = $props();

	const built = $derived(buildFields(schema, { ...options, listSeparators: listSeparators ?? options?.listSeparators, value }));

	/** What was submitted: `onsubmit` may already have made it the new `value` when the dialog closes. */
	let sent: unknown = null;

	async function submit(flat: Record<string, any>): Promise<FormSubmitResult | unknown> {
		const next = (sent = built.toValue(flat, value));
		const fieldErrors: Record<string, string> = {};
		const loose: string[] = [];
		for (const issue of validateSchema(schema, next)) {
			if (beyondReach(built.fields, issue, flat, next, value)) continue;
			const key = fieldKeyFor(built.fields, issue);
			if (key) fieldErrors[key] ??= issue.message;
			else loose.push(issue.path ? `${issue.path}: ${issue.message}` : issue.message);
		}
		if (Object.keys(fieldErrors).length || loose.length) return { fieldErrors, error: loose[0] };
		return onsubmit?.(next);
	}
</script>

<FormDialog
	bind:open
	{title}
	{description}
	{submitLabel}
	{cancelLabel}
	{intent}
	{size}
	{submitAttrs}
	{cancelAttrs}
	{testid}
	{jsonEditor}
	fields={built.fields}
	onsubmit={submit}
	onclose={(flat) => onclose?.(flat ? sent : null)}
/>
