<script lang="ts">
	import type { BlockNode } from './parse.js';
	import MarkdownBlocks from './MarkdownBlocks.svelte';
	import MarkdownInlines from './MarkdownInlines.svelte';
	import MarkdownCode from './MarkdownCode.svelte';
	import { use } from './context.js';

	/** Renders block nodes (paragraph, heading, list, code block, blockquote, rule) with plain elements. */
	let { nodes }: { nodes: BlockNode[] } = $props();
	const ctx = use();
</script>

{#each nodes as n}
	{#if n.type === 'paragraph'}
		<p><MarkdownInlines nodes={n.children} /></p>
	{:else if n.type === 'heading'}
		<svelte:element this={`h${Math.min(6, n.level + ctx.headingOffset)}`}><MarkdownInlines nodes={n.children} /></svelte:element>
	{:else if n.type === 'list'}
		<svelte:element this={n.ordered ? 'ol' : 'ul'} start={n.ordered && n.start !== 1 ? n.start : undefined}>
			{#each n.items as it}<li><MarkdownInlines nodes={it.children} /><MarkdownBlocks nodes={it.blocks} /></li>{/each}
		</svelte:element>
	{:else if n.type === 'code'}
		<MarkdownCode lang={n.lang} text={n.text} />
	{:else if n.type === 'blockquote'}
		<blockquote><MarkdownBlocks nodes={n.children} /></blockquote>
	{:else}
		<hr />
	{/if}
{/each}
