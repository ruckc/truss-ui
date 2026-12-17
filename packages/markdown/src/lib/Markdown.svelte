<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { parseMarkdown } from './parse.js';
	import MarkdownBlocks from './MarkdownBlocks.svelte';
	import { provide, LOG_LANGUAGES, type MarkdownLabels, type MarkdownLogOptions, type MarkdownMath } from './context.js';

	let {
		text,
		headingOffset = 2,
		code,
		link,
		logLanguages = LOG_LANGUAGES,
		plainFences = 'code',
		logOptions,
		math,
		allowRelative = false,
		labels,
		class: klass = '',
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'class'> & {
		/** The Markdown source: paragraphs, headings, bold/italic/strikethrough, inline code, fenced code blocks, lists (with task items), quotes, tables, rules, and http/https/mailto links including bare URLs. Images show their alt text and a link. HTML in it is shown as text; nothing is injected as markup. */
		text: string;
		/** Added to the heading level, capped at 6: with `2`, `#` renders as `<h3>`, so rendered text never adds a page-level heading. */
		headingOffset?: number;
		/** Renders a fenced code block in place of the default `<pre><code>`, for syntax highlighting or a copy button. Receives the language (empty when none) and the code. It renders every fence, log fences too. */
		code?: Snippet<[{ lang: string; text: string }]>;
		/** Renders a link in place of the default `<a target="_blank" rel="noopener noreferrer">`, for client-side routing or a link preview. Only http, https and mailto links reach it (and links within the site, with `allowRelative`); `children` is the link text. */
		link?: Snippet<[{ href: string; children: Snippet }]>;
		/** Fence languages rendered by a compact `LogView` (monospace lines, error highlighting, ANSI colours, copy) instead of a code block. Matched without case. `[]` renders every fence as a code block, as before 1.66. */
		logLanguages?: readonly string[];
		/** What a fence without a language renders as: a code block with a “text” header (`'code'`, the default) or a `LogView` (`'log'`), e.g. for CI output pasted without a language. */
		plainFences?: 'code' | 'log';
		/** Props for the `LogView` of a log fence: `lineNumbers`, `tail`, `wrap`, `maxHeight`, the error and warning patterns, ... */
		logOptions?: MarkdownLogOptions;
		/** Turns on TeX math (#376): pass `TeX` from `@ruckc/truss-markdown/math` (`import { TeX }`, then `math={TeX}`). `$…$` and `\(…\)` are inline math, `$$…$$` and `\[…\]` display math (a block of its own, over several lines if needed, or within a line), ````math` fences are display math, and `\$` is a literal dollar. A price such as "$5 and $10" stays text (an opening `$` is followed by a non-space; a closing one follows a non-space and no digit follows it). Math is read before emphasis and code (`*the product $a*b$ is*`), may run over a line break, and keeps its pipes in a table cell (`$|x|$`). As in Pandoc, the first closing `$` ends the formula, even inside `\text{…}`: escape it (`\$`) or use `\(…\)`. Without it, dollars are plain text, as before, and Temml is never loaded. */
		math?: MarkdownMath;
		/** Also render links within your site (#381): paths from its root (`/records/1`) and fragments (`#notes`), which otherwise become plain text. They open in the same tab, without `target` and `rel`, so a client-side router handles them; a `link` snippet gets them too. A target that could leave the origin (`//host`, a backslash, control characters) or run a script stays text. Turn it on only where a link to any page of your app is fine: the author of the text picks the path. */
		allowRelative?: boolean;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<MarkdownLabels>;
		/** Other attributes (`data-testid`, `id`, ...) go to the root `<div>`. `class` is added to it. */
		class?: string;
	} = $props();

	provide({ get labels() { return labels; }, get headingOffset() { return headingOffset; }, get code() { return code; }, get link() { return link; }, get logLanguages() { return logLanguages; }, get plainFences() { return plainFences; }, get logOptions() { return logOptions; }, get math() { return math; } });
	const nodes = $derived(parseMarkdown(text, { math: !!math, allowRelative }));
</script>

<div {...rest} class={['md', klass]}><MarkdownBlocks {nodes} /></div>

<style>
	/* tr-math-eqn: automatic equation numbers of TeX (#376) start from (1) in each message */
	.md { min-width: 0; overflow-wrap: anywhere; line-height: 1.5; counter-reset: tr-math-eqn; }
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
	.md :global(code) { font-family: var(--tr-font-mono); }
	/* inline code only: a fenced block (MarkdownCode, or the `code` snippet's own `<pre>`) has no chip (#363); :where() keeps the specificity */
	.md :global(code:not(:where(pre *))) { padding: 0.1em 0.35em; border-radius: var(--tr-radius-sm); background: var(--tr-surface-container-high); color: var(--tr-on-surface); font-size: 0.9em; }
	.md :global(blockquote) { padding-inline-start: var(--tr-space-3); border-inline-start: 3px solid var(--tr-outline); color: var(--tr-on-surface-variant); }
	.md :global(.table) { max-width: 100%; margin: 0 0 0.6em; overflow-x: auto; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); background: var(--tr-surface); }
	.md :global(.table:focus-visible) { outline: none; box-shadow: var(--tr-focus-ring); }
	.md :global(table) { width: max-content; min-width: 100%; border-collapse: separate; border-spacing: 0; font-size: var(--tr-text-md); }
	.md :global(th), .md :global(td) { padding: var(--tr-space-1) var(--tr-space-2); text-align: start; vertical-align: top; overflow-wrap: normal; border-bottom: 1px solid var(--tr-outline-variant); }
	.md :global(th) { background: var(--tr-surface-container); font-size: var(--tr-text-sm); font-weight: 700; letter-spacing: 0.02em; color: var(--tr-on-surface-variant); }
	.md :global(tbody tr:last-child td) { border-bottom: 0; }
	.md :global([data-align='left']) { text-align: left; }
	.md :global([data-align='center']) { text-align: center; }
	.md :global([data-align='right']) { text-align: right; }
	.md :global(li.task) { list-style: none; margin-inline-start: -1.25em; }
	.md :global(li.task input) { margin: 0 0.3em 0 0; vertical-align: middle; }
	.md :global(.md-log) { margin: 0 0 0.6em; }
	.md :global(.md-math) { margin: 0 0 0.6em; }
	.md :global(hr) { margin: 0.8em 0; border: 0; border-top: 1px solid var(--tr-outline-variant); }
</style>
