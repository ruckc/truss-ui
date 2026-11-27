<script lang="ts">
	import type { Snippet } from 'svelte';
	let { vertical = false, fill = false, children }: { vertical?: boolean; fill?: boolean; children: Snippet } = $props();
</script>

<div class="bg" role="group" data-vertical={vertical} data-fill={fill}>{@render children()}</div>

<style>
	.bg { display: inline-flex; }
	.bg[data-fill='true'] { display: flex; }
	.bg[data-fill='true'] > :global(.tr-btn) { flex: 1; }
	.bg > :global(.tr-btn) { border-radius: 0; }
	.bg:not([data-vertical='true']) > :global(.tr-btn:first-child) { border-start-start-radius: var(--tr-radius-button, var(--tr-radius-sm)); border-end-start-radius: var(--tr-radius-button, var(--tr-radius-sm)); }
	.bg:not([data-vertical='true']) > :global(.tr-btn:last-child) { border-start-end-radius: var(--tr-radius-button, var(--tr-radius-sm)); border-end-end-radius: var(--tr-radius-button, var(--tr-radius-sm)); }
	.bg:not([data-vertical='true']) > :global(.tr-btn + .tr-btn) { margin-left: -1px; }
	.bg[data-vertical='true'] { flex-direction: column; }
	.bg[data-vertical='true'] > :global(.tr-btn:first-child) { border-start-start-radius: var(--tr-radius-button, var(--tr-radius-sm)); border-start-end-radius: var(--tr-radius-button, var(--tr-radius-sm)); }
	.bg[data-vertical='true'] > :global(.tr-btn:last-child) { border-end-start-radius: var(--tr-radius-button, var(--tr-radius-sm)); border-end-end-radius: var(--tr-radius-button, var(--tr-radius-sm)); }
	.bg[data-vertical='true'] > :global(.tr-btn + .tr-btn) { margin-top: -1px; }
	/* hairline seam between joined filled/tonal buttons */
	.bg > :global(.tr-btn:hover), .bg > :global(.tr-btn:focus-visible) { z-index: 1; }
	.bg > :global(.tr-btn[data-variant='filled'] + .tr-btn[data-variant='filled']) { box-shadow: inset 1px 0 0 color-mix(in srgb, var(--tr-surface) 35%, transparent), var(--tr-elevation-1); }
</style>
