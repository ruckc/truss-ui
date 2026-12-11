<script lang="ts">
	import type { BlockNode } from './parse.js';
	import MarkdownBlocks from './MarkdownBlocks.svelte';
	import MarkdownInlines from './MarkdownInlines.svelte';
	import MarkdownCode from './MarkdownCode.svelte';
	import { use, MARKDOWN_DEFAULTS } from './context.js';
	import { useLabels } from './labels.js';
	import { scrollFocus } from './scrollfocus.js';

	/** Renders block nodes (paragraph, heading, list, code block, blockquote, rule) with plain elements. */
	let { nodes }: { nodes: BlockNode[] } = $props();
	const ctx = use();
	const L = useLabels('Markdown', MARKDOWN_DEFAULTS, () => ctx.labels);

	/** A scrolling region must be reachable by keyboard so it can be scrolled with the arrow keys. */
	const focusable = (node: HTMLElement) => void (node.tabIndex = 0);
</script>

{#each nodes as n}
	{#if n.type === 'paragraph'}
		<p><MarkdownInlines nodes={n.children} /></p>
	{:else if n.type === 'heading'}
		<svelte:element this={`h${Math.min(6, n.level + ctx.headingOffset)}`}><MarkdownInlines nodes={n.children} /></svelte:element>
	{:else if n.type === 'list'}
		<svelte:element this={n.ordered ? 'ol' : 'ul'} start={n.ordered && n.start !== 1 ? n.start : undefined}>
			{#each n.items as it}
				{#if it.checked === undefined}
					<li><MarkdownInlines nodes={it.children} /><MarkdownBlocks nodes={it.blocks} /></li>
				{:else}
					<li class="task"><label><input type="checkbox" disabled checked={it.checked} /> <MarkdownInlines nodes={it.children} /></label><MarkdownBlocks nodes={it.blocks} /></li>
				{/if}
			{/each}
		</svelte:element>
	{:else if n.type === 'code'}
		<MarkdownCode lang={n.lang} text={n.text} />
	{:else if n.type === 'table'}
		<div class="table" {@attach scrollFocus(() => ({ label: L.table(n.head.length, n.rows.length) }))}>
			<table>
				<thead>
					<tr>{#each n.head as cell, k}<th scope="col" data-align={n.align[k] ?? undefined}><MarkdownInlines nodes={cell} /></th>{/each}</tr>
				</thead>
				{#if n.rows.length}
					<tbody>
						{#each n.rows as row}
							<tr>{#each row as cell, k}<td data-align={n.align[k] ?? undefined}><MarkdownInlines nodes={cell} /></td>{/each}</tr>
						{/each}
					</tbody>
				{/if}
			</table>
		</div>
	{:else if n.type === 'math'}
		<ctx.math tex={n.tex} display class="md-math" />
	{:else if n.type === 'blockquote'}
		<blockquote><MarkdownBlocks nodes={n.children} /></blockquote>
	{:else}
		<hr />
	{/if}
{/each}
