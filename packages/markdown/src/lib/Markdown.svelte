<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { parseMarkdown } from './parse.js';
	import MarkdownBlocks from './MarkdownBlocks.svelte';
	import { provide } from './context.js';

	let {
		text,
		headingOffset = 2,
		code,
		link,
		class: klass = '',
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'class'> & {
		/** The Markdown source: paragraphs, headings, bold/italic, inline code, fenced code blocks, lists, quotes, rules and http/https/mailto links. HTML in it is shown as text; nothing is injected as markup. */
		text: string;
		/** Added to the heading level, capped at 6: with `2`, `#` renders as `<h3>`, so rendered text never adds a page-level heading. */
		headingOffset?: number;
		/** Renders a fenced code block in place of the default `<pre><code>`, for syntax highlighting or a copy button. Receives the language (empty when none) and the code. */
		code?: Snippet<[{ lang: string; text: string }]>;
		/** Renders a link in place of the default `<a target="_blank" rel="noopener noreferrer">`, for client-side routing or a link preview. Only http, https and mailto links reach it; `children` is the link text. */
		link?: Snippet<[{ href: string; children: Snippet }]>;
		/** Other attributes (`data-testid`, `id`, ...) go to the root `<div>`. `class` is added to it. */
		class?: string;
	} = $props();

	provide({ get headingOffset() { return headingOffset; }, get code() { return code; }, get link() { return link; } });
	const nodes = $derived(parseMarkdown(text));
</script>

<div {...rest} class={['md', klass]}><MarkdownBlocks {nodes} /></div>

<style>
	.md { min-width: 0; overflow-wrap: anywhere; line-height: 1.5; }
	.md > :global(:first-child) { margin-top: 0; }
	.md > :global(:last-child) { margin-bottom: 0; }
	.md :global(p), .md :global(ul), .md :global(ol), .md :global(blockquote) { margin: 0 0 0.6em; }
	.md :global(h3), .md :global(h4), .md :global(h5), .md :global(h6) { margin: 0.8em 0 0.3em; font-size: 1em; line-height: 1.3; }
	.md :global(h3) { font-size: 1.15em; }
	.md :global(h4) { font-size: 1.05em; }
	.md :global(h1), .md :global(h2) { margin: 0.8em 0 0.3em; line-height: 1.25; }
	.md :global(ul), .md :global(ol) { padding-inline-start: 1.5em; }
	.md :global(li > ul), .md :global(li > ol) { margin: 0.2em 0 0; }
	.md :global(a) { color: var(--tr-primary-text, var(--tr-primary)); text-decoration: underline; text-underline-offset: 2px; }
	.md :global(code) { padding: 0.1em 0.35em; border-radius: var(--tr-radius-sm); background: var(--tr-surface-container-high); color: var(--tr-on-surface); font-family: var(--tr-font-mono); font-size: 0.9em; }
		.md :global(blockquote) { padding-inline-start: var(--tr-space-3); border-inline-start: 3px solid var(--tr-outline); color: var(--tr-on-surface-variant); }
	.md :global(hr) { margin: 0.8em 0; border: 0; border-top: 1px solid var(--tr-outline-variant); }
</style>
