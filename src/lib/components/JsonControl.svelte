<script module lang="ts">
	export type JsonControlLabels = {
		/** The error for text that is not valid JSON, from the parser's message. */
		invalid: (message: string) => string;
	};
	const DEFAULTS: JsonControlLabels = { invalid: (m) => `Invalid JSON: ${m}` };
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import type { Snippet } from 'svelte';
	import { device } from '../device.svelte.js';
	import Textarea from './Textarea.svelte';
	import type { JsonEditorContext, JsonField } from '../form.js';

	/**
	 * Internal: the control of a `type: 'json'` field of `FormDialog`. Holds the text, parses it on every change and reports the parsed value
	 * (only while it is valid) through `put`, and the parse error through `bad`. Uses the injected editor on a desktop, else a monospace textarea.
	 */
	let { field, label, hint, error, disabled, value, put, bad, id, attrs, editor, labels }: {
		field: JsonField;
		label: string;
		hint?: string;
		error?: string;
		disabled: boolean;
		value: unknown;
		put: (v: unknown) => void;
		bad: (message: string | undefined) => void;
		id: string;
		attrs: JsonEditorContext['attrs'];
		editor?: Snippet<[JsonEditorContext]>;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<JsonControlLabels>;
	} = $props();
	const L = useLabels('JsonControl', DEFAULTS, () => labels);

	const show = (v: unknown) => (v === undefined ? '' : JSON.stringify(v, null, 2));
	// svelte-ignore state_referenced_locally
	let text = $state(show(value));
	let parseError = $state<string>();
	// the JSON of the last value this control reported, to tell its own edits from a reset of the form
	// svelte-ignore state_referenced_locally
	let mine = JSON.stringify(value);

	$effect(() => {
		const now = JSON.stringify(value);
		if (now === mine) return;
		mine = now;
		text = show(value);
		parseError = undefined;
		bad(undefined);
	});

	function change(next: string) {
		text = next;
		if (!next.trim()) {
			parseError = undefined;
			bad(undefined);
			mine = JSON.stringify(undefined);
			put(undefined);
			return;
		}
		try {
			const parsed = JSON.parse(next);
			parseError = undefined;
			bad(undefined);
			mine = JSON.stringify(parsed);
			put(parsed);
		} catch (e) {
			parseError = L.invalid((e as Error).message);
			bad(parseError);
		}
	}

	const shown = $derived(parseError ?? error);
</script>

{#if editor && !device.compactEditing}
	<div class="tr-field" data-json="editor">
		<label class="tr-label" for={id}>{label}</label>
		{@render editor({ field, text, onchange: change, error: shown, id, attrs, disabled, label })}
		{#if hint}<div class="tr-hint">{hint}</div>{/if}
		{#if shown}<div class="tr-hint" data-error="true">{shown}</div>{/if}
	</div>
{:else}
	<div data-json="textarea">
		<Textarea mono autosize minRows={4} maxRows={16} {label} {hint} error={shown} placeholder={field.placeholder} {disabled} bind:value={() => text, change} />
	</div>
{/if}
