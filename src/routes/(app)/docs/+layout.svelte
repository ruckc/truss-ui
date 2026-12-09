<script lang="ts">
	import { page } from '$app/state';
	import { TableOfContents } from '@ruckc/truss-ui';

	let { children } = $props();
</script>

<div class="wrap">
	<div class="doc">{@render children()}</div>
	<aside class="side" aria-label="Page navigation">
		<!-- rebuilt for every page: the headings are collected when it mounts -->
		{#key page.url.pathname}
			<TableOfContents container=".doc" selector=":scope > h2, :scope > h3" minItems={3} offset={8} />
		{/key}
	</aside>
</div>

<style>
	.wrap { display: flex; align-items: flex-start; justify-content: center; gap: 8px; padding-inline: 24px; }
	.doc { flex: 1 1 0; min-width: 0; max-width: 980px; padding: 24px 0 96px; line-height: 1.6; }
	.side { display: none; position: sticky; top: 24px; flex: none; width: 220px; max-height: calc(100vh - 120px); overflow: auto; margin-top: 24px; }
	@media (min-width: 1280px) { .side { display: block; } }
	/*
	 * Docs prose (#359), opt-in by structure: these rules style only what a docs page writes itself, the headings, paragraphs,
	 * lists, code blocks and tables that are children of .doc (and the <p> and <pre> a recipe puts directly in its .demo). A
	 * component on the page (a playground preview, a recipe demo, a Card on the index, a Select's popover, a List, a ReviewPanel)
	 * is never a child of .doc itself, so nothing here reaches inside it; `.doc .cols` once turned TimeList's columns into a
	 * stacked grid. The docs' own classes carry a doc- prefix (.doc-lede, .doc-cols). `.doc >` outweighs base.css's heading rule,
	 * so the order the production build emits the stylesheets in does not matter.
	 */
	.doc > :global(h1) { margin: 0 0 8px; font-size: 28px; letter-spacing: -0.01em; }
	.doc > :global(h2) { margin: 40px 0 10px; padding-top: 8px; font-size: 20px; border-top: 1px solid var(--tr-outline-variant); }
	.doc > :global(h3) { margin: 24px 0 6px; font-size: var(--tr-text-lg); }
	.doc > :global(p), .doc > :global(:is(ul, ol) > li), .doc :global(.demo > p) { max-width: 74ch; }
	.doc > :global(.doc-lede) { font-size: var(--tr-text-lg); color: var(--tr-on-surface-variant); max-width: 70ch; }
	/* inline code, links and keys inside that prose and the prev/next nav; :where() keeps these below the `pre code` reset */
	.doc > :global(:where(h1, h2, h3, p, ul, ol, nav, table.api) code), .doc :global(.demo > p code) { padding: 1px 5px; border-radius: 4px; background: var(--tr-surface-container); font: 0.9em var(--tr-font-mono); }
	.doc > :global(:where(h1, h2, h3, p, ul, ol, nav, table.api) a), .doc :global(.demo > p a) { color: var(--tr-primary); }
	.doc > :global(:where(h1, h2, h3, p, ul, ol, nav, table.api) kbd), .doc :global(.demo > p kbd) { padding: 1px 6px; border: 1px solid var(--tr-outline-variant); border-bottom-width: 2px; border-radius: 4px; font: var(--tr-text-sm) var(--tr-font-mono); }
	/* code blocks: on the page, in a list item, and the value a recipe shows under its demo */
	.doc > :global(pre), .doc > :global(:is(ul, ol) pre), .doc :global(.demo > pre) { margin: 12px 0; padding: 12px 14px; overflow: auto; background: var(--tr-surface-container); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); font: var(--tr-text-sm) / 1.55 var(--tr-font-mono); }
	.doc > :global(pre code), .doc > :global(:is(ul, ol) pre code), .doc :global(.demo > pre code) { padding: 0; background: none; font: inherit; }
	/* the API and label tables, and the index's card grid (docs-only classes) */
	.doc > :global(table.api) { width: 100%; border-collapse: collapse; font-size: var(--tr-text-sm); }
	.doc > :global(table.api th) { text-align: left; padding: 6px 10px; background: var(--tr-surface-container); border-bottom: 1px solid var(--tr-outline-variant); font-size: var(--tr-text-xs); letter-spacing: 0.05em; text-transform: uppercase; color: var(--tr-on-surface-variant); }
	.doc > :global(table.api td) { padding: 8px 10px; vertical-align: top; border-bottom: 1px solid var(--tr-outline-variant); }
	.doc > :global(table.api td:first-child) { white-space: nowrap; font-weight: 600; }
	.doc > :global(table.api td code) { word-break: break-word; }
	.doc > :global(.doc-cols) { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; }
</style>
