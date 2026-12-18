<script lang="ts">
	import { CommandPalette } from '#lib';
	import { MarkdownEditor, type MarkdownEditorShortcuts } from '@ruckc/truss-markdown/editor';

	/** An editor on a page whose command palette opens with mod+K, also from a field; and buttons of the app that call the editor's methods. */
	let { shortcuts, preview, unnamed = false, empty = false }: { shortcuts?: false | MarkdownEditorShortcuts; preview?: 'tabs'; unnamed?: boolean; empty?: boolean } = $props();
	let editor = $state<MarkdownEditor>();
	// svelte-ignore state_referenced_locally
	let value = $state<string | null>(empty ? null : 'word');
</script>

{#if unnamed}
	<MarkdownEditor bind:this={editor} bind:value aria-label="Body" {shortcuts} {preview} />
{:else}
	<MarkdownEditor bind:this={editor} bind:value label="Body" {shortcuts} {preview} />
{/if}
<button type="button">Elsewhere</button>
<button type="button" onclick={() => editor!.format('bold')}>Bold from the app</button>
<button type="button" onclick={() => editor!.focus()}>Focus from the app</button>
<CommandPalette />
