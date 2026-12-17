<script lang="ts">
	import { CommandPalette } from '#lib';
	import { MarkdownEditor, type MarkdownEditorShortcuts } from '@ruckc/truss-markdown/editor';

	/** An editor on a page whose command palette opens with mod+K, also from a field. */
	let { shortcuts }: { shortcuts?: false | MarkdownEditorShortcuts } = $props();
	let value = $state('word');
</script>

<MarkdownEditor bind:value label="Body" {shortcuts} />
<button type="button">Elsewhere</button>
<CommandPalette />
