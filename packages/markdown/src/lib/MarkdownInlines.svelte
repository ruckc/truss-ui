<script lang="ts">
	import type { InlineNode } from './parse.js';
	import MarkdownInlines from './MarkdownInlines.svelte';
	import MarkdownLink from './MarkdownLink.svelte';
	import { use } from './context.js';

	/** Renders inline nodes (text, strong, em, del, code, link, line break, and math through the `math` component). Every string is a plain Svelte text expression, which Svelte escapes. */
	let { nodes }: { nodes: InlineNode[] } = $props();
	const ctx = use();
</script>

{#each nodes as n}
	{#if n.type === 'text'}{n.value}{:else if n.type === 'strong'}<strong><MarkdownInlines nodes={n.children} /></strong>{:else if n.type === 'em'}<em><MarkdownInlines nodes={n.children} /></em>{:else if n.type === 'del'}<del><MarkdownInlines nodes={n.children} /></del>{:else if n.type === 'code'}<code>{n.value}</code>{:else if n.type === 'br'}<br />{:else if n.type === 'math'}<ctx.math tex={n.tex} display={n.display} />{:else}<MarkdownLink href={n.href}><MarkdownInlines nodes={n.children} /></MarkdownLink>{/if}
{/each}
