<script lang="ts">
	import type { Snippet } from 'svelte';
	let { vertical = false, children }: { vertical?: boolean; children?: Snippet } = $props();
</script>

<div class="dv" role="separator" aria-orientation={vertical ? 'vertical' : 'horizontal'} data-vertical={vertical} data-label={!!children}>
	{#if children}<span>{@render children()}</span>{/if}
</div>

<style>
	.dv { display: flex; align-items: center; gap: 10px; color: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); font-weight: 600; }
	.dv::before, .dv::after { content: ''; flex: 1; height: 1px; background: var(--tr-outline-variant); }
	.dv:not([data-label='true'])::after { display: none; }
	.dv[data-vertical='true'] { display: inline-block; align-self: stretch; width: 1px; min-height: 1em; margin: 0 6px; background: var(--tr-outline-variant); }
	.dv[data-vertical='true']::before, .dv[data-vertical='true']::after { display: none; }
</style>
