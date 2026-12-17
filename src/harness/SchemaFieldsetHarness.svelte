<script lang="ts">
	import { JsonControl, SchemaFieldset, type JsonEditorContext } from '#lib';

	let { json = false, editor = false, value = $bindable(), valid = $bindable(), ...rest }: {
		/** Mount a JsonControl on its own instead. */
		json?: boolean;
		/** Inject a stand-in code editor (a textarea). */
		editor?: boolean;
		value?: unknown;
		valid?: boolean;
		[prop: string]: any;
	} = $props();

	let fields = $state<{ validate(): boolean }>();
	export const validate = () => fields!.validate();
</script>

{#snippet fake(ctx: JsonEditorContext)}
	<textarea id={ctx.id} aria-label={ctx.label} {...ctx.attrs} data-editor="fake" data-field-name={ctx.field.name} data-schema={ctx.field.schema ? 'yes' : undefined} value={ctx.text} oninput={(e) => ctx.onchange(e.currentTarget.value)}></textarea>
{/snippet}

{#if json}
	<JsonControl bind:value editor={editor ? fake : undefined} {...rest} />
{:else}
	<SchemaFieldset bind:this={fields} bind:value bind:valid jsonEditor={editor ? fake : undefined} schema={{}} {...rest} />
{/if}
