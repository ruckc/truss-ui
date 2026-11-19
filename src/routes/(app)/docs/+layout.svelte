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
	.doc :global(h1) { margin: 0 0 8px; font-size: 28px; letter-spacing: -0.01em; }
	.doc :global(h2) { margin: 40px 0 10px; padding-top: 8px; font-size: 20px; border-top: 1px solid var(--tr-outline-variant); }
	.doc :global(h3) { margin: 24px 0 6px; font-size: var(--tr-text-lg); }
	.doc :global(p), .doc :global(li) { max-width: 74ch; }
	.doc :global(.lede) { font-size: var(--tr-text-lg); color: var(--tr-on-surface-variant); max-width: 70ch; }
	.doc :global(code) { padding: 1px 5px; border-radius: 4px; background: var(--tr-surface-container); font: 0.9em var(--tr-font-mono); }
	.doc :global(pre) { margin: 12px 0; padding: 12px 14px; overflow: auto; background: var(--tr-surface-container); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); font: var(--tr-text-sm) / 1.55 var(--tr-font-mono); }
	.doc :global(pre code) { padding: 0; background: none; font: inherit; }
	.doc :global(a) { color: var(--tr-primary); }
	.doc :global(table.api) { width: 100%; border-collapse: collapse; font-size: var(--tr-text-sm); }
	.doc :global(table.api th) { text-align: left; padding: 6px 10px; background: var(--tr-surface-container); border-bottom: 1px solid var(--tr-outline-variant); font-size: var(--tr-text-xs); letter-spacing: 0.05em; text-transform: uppercase; color: var(--tr-on-surface-variant); }
	.doc :global(table.api td) { padding: 8px 10px; vertical-align: top; border-bottom: 1px solid var(--tr-outline-variant); }
	.doc :global(table.api td:first-child) { white-space: nowrap; font-weight: 600; }
	.doc :global(table.api td code) { word-break: break-word; }
	.doc :global(.cols) { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; }
	.doc :global(kbd) { padding: 1px 6px; border: 1px solid var(--tr-outline-variant); border-bottom-width: 2px; border-radius: 4px; font: var(--tr-text-sm) var(--tr-font-mono); }
</style>
