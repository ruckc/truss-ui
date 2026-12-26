<script lang="ts">
	import { Button, SchemaForm, type JsonEditorContext } from '#lib';
	import { fn } from './kit';

	let { schema, value = undefined, editor = false, onsubmit = undefined, options = undefined, listSeparators = undefined }: {
		schema: Record<string, any>;
		value?: unknown;
		/** Inject a stand-in code editor (a textarea) through `jsonEditor`. */
		editor?: boolean;
		onsubmit?: (v: unknown) => unknown;
		options?: { omit?: string[]; listSeparators?: string[] };
		listSeparators?: string[];
	} = $props();

	let open = $state(true);
	const closed = fn('close');
</script>

{#snippet fake(ctx: JsonEditorContext)}
	<textarea id={ctx.id} {...ctx.attrs} data-editor="fake" value={ctx.text} oninput={(e) => ctx.onchange(e.currentTarget.value)}></textarea>
{/snippet}

<SchemaForm bind:open title="Review proposal" {schema} {value} {options} {listSeparators} testid="sf" {onsubmit} onclose={(v) => closed(v)} jsonEditor={editor ? fake : undefined} />
<Button onclick={() => (open = true)}>Reopen</Button>
