<script lang="ts">
	import SsrStyle from './SsrStyle.svelte';
	import { cssvars } from '../cssvars.js';
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	/**
	 * A token-styled wrapper for HTML that already exists: CMS content, a prerendered page or other `{@html}` output.
	 * For Markdown text, use `Markdown` from `@ruckc/truss-markdown` instead: it draws Svelte elements from a parsed
	 * tree, styles them itself and needs no `{@html}` or sanitiser. `base.css`
	 * leaves bare elements alone, so such markup would otherwise come out unstyled. Scoped descendant rules
	 * style `h1` to `h4`, `p`, `ul`/`ol` (as `List`), `a` (as `Link`), `strong`, `em`, `code`, `pre`, `blockquote`,
	 * `hr`, `img` and `table`, with vertical rhythm from the spacing scale and light and dark from the tokens.
	 *
	 * The component never inserts HTML itself: pass it as children, for example `<Prose>{@html html}</Prose>`
	 * (sanitise untrusted HTML first). A scrolling `pre` cannot be given `tabindex="0"` from CSS, so add it in
	 * the source markup if keyboard users need to scroll it. Tables scroll sideways with `display: block`, which
	 * keeps their rows and cells in the accessibility tree.
	 */
	const uid = $props.id();
	let {
		as = 'div',
		size = 'md',
		maxWidth,
		wrap = false,
		class: klass = '',
		style = '',
		children,
		...rest
	}: {
		/** The element to render. */
		as?: string;
		/** Body text size: `sm`, `md` or `lg` (`--tr-text-sm`, `--tr-text-md`, `--tr-text-lg`). Headings keep their own scale. */
		size?: 'sm' | 'md' | 'lg';
		/** A CSS length that caps the measure, for example `70ch`. Unset, the content fills its container. */
		maxWidth?: string;
		/** Wrap long lines in `pre` blocks instead of scrolling them sideways. */
		wrap?: boolean;
		/** Extra class names for the root element. */
		class?: string;
		/** Inline style for the root element, appended after the `maxWidth` declaration. */
		style?: string;
		/** The content: elements, or `{@html}` output. */
		children?: Snippet;
	} & Omit<HTMLAttributes<HTMLElement>, 'children'> = $props();
</script>

<SsrStyle {uid} rules={{ '': { 'max-width': maxWidth } }} />
<svelte:element this={as} class="prose {klass}" data-size={size} data-wrap={wrap} data-sv={uid} {@attach cssvars(() => ({ 'max-width': maxWidth }))} style={style || undefined} {...rest}>{@render children?.()}</svelte:element>

<style>
	.prose { --_fs: var(--tr-text-md); min-width: 0; font-size: var(--_fs); line-height: 1.6; color: var(--tr-on-surface); overflow-wrap: break-word; }
	.prose[data-size='sm'] { --_fs: var(--tr-text-sm); }
	.prose[data-size='lg'] { --_fs: var(--tr-text-lg); }

	.prose :global(:where(h1, h2, h3, h4, p, ul, ol, pre, blockquote, table)) { margin: 0; }

	/* vertical rhythm: space between siblings, more above headings, none at the ends */
	.prose > :global(* + *) { margin-top: var(--tr-space-4); }
	.prose > :global(:is(h1, h2, h3, h4)) { margin-top: var(--tr-space-7); }
	.prose > :global(:is(h1, h2, h3, h4) + *) { margin-top: var(--tr-space-2); }
	.prose > :global(:first-child) { margin-top: 0; }

	.prose :global(:is(h1, h2, h3, h4)) { font-family: var(--tr-font-display, var(--tr-font-sans)); font-weight: 700; line-height: var(--tr-leading-tight, 1.15); color: var(--tr-on-surface); text-wrap: balance; }
	.prose :global(h1) { font-size: var(--tr-text-3xl); }
	.prose :global(h2) { font-size: var(--tr-text-2xl); }
	.prose :global(h3) { font-size: var(--tr-text-xl); }
	.prose :global(h4) { font-size: var(--tr-text-lg); }

		.prose :global(strong), .prose :global(b) { font-weight: 700; }
	.prose :global(em), .prose :global(i) { font-style: italic; }

	/* lists, as List */
	.prose :global(:is(ul, ol)) { padding: 0 0 0 var(--tr-list-indent, 1.25rem); list-style-position: outside; line-height: 1.5; }
	.prose :global(ul) { list-style-type: disc; }
	.prose :global(ol) { list-style-type: decimal; }
	.prose :global(li::marker) { color: var(--tr-list-marker-color, var(--tr-primary)); }
	.prose :global(li + li) { margin-top: var(--tr-space-2); }
	.prose :global(li > :is(p, ul, ol)) { margin-top: var(--tr-space-2); }
	.prose :global(li > p:first-child) { margin-top: 0; }

	/* links, as Link */
	.prose :global(a) { color: var(--tr-primary-text, var(--tr-primary)); text-decoration: underline; text-underline-offset: 2px; text-decoration-thickness: 1px; border-radius: var(--tr-radius-sm); }
	.prose :global(a:hover) { text-decoration-thickness: 2px; }
	.prose :global(a:focus-visible) { outline: 2px solid var(--tr-primary); outline-offset: 2px; }

	/* code */
	.prose :global(code), .prose :global(pre) { font-family: var(--tr-font-mono); }
	.prose :global(code) { padding: 0.1em 0.35em; border-radius: var(--tr-radius-sm); background: var(--tr-surface-container); font-size: 0.9em; }
	.prose :global(pre) { padding: var(--tr-space-3) var(--tr-space-4); overflow-x: auto; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); background: var(--tr-surface-container-low); font-size: 0.9em; line-height: 1.5; tab-size: 4; }
	.prose :global(pre code) { padding: 0; border-radius: 0; background: none; font-size: inherit; }
	.prose[data-wrap='true'] :global(pre) { white-space: pre-wrap; overflow-wrap: anywhere; }

	.prose :global(blockquote) { padding: 0 0 0 var(--tr-space-4); border-left: 3px solid var(--tr-outline-variant); color: var(--tr-on-surface-variant); }
	.prose :global(blockquote > * + *) { margin-top: var(--tr-space-3); }
	.prose :global(hr) { height: 0; margin: var(--tr-space-7) 0; border: 0; border-top: 1px solid var(--tr-outline-variant); }
	.prose :global(img) { max-width: 100%; height: auto; border-radius: var(--tr-radius-md); vertical-align: middle; }

	/* tables scroll sideways as a block; the rows and cells inside keep their table roles */
	.prose :global(table) { display: block; width: max-content; max-width: 100%; overflow-x: auto; border-collapse: collapse; border-spacing: 0; border-top: 1px solid var(--tr-outline-variant); font-size: 0.95em; line-height: 1.4; }
	.prose :global(:is(th, td)) { padding: var(--tr-space-2) var(--tr-space-3); border-bottom: 1px solid var(--tr-outline-variant); text-align: start; vertical-align: top; }
	.prose :global(th) { background: var(--tr-surface-container); color: var(--tr-on-surface); font-weight: 600; }
	.prose :global(caption) { padding: var(--tr-space-2) 0; color: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); text-align: start; caption-side: bottom; }
</style>
