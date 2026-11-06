<script lang="ts">
	import type { Snippet } from 'svelte';
	let { start, center, end, sticky = true }: { start?: Snippet; center?: Snippet; end?: Snippet; sticky?: boolean } = $props();
</script>

<header class="nb" data-sticky={sticky}>
	<div class="s">{#if start}{@render start()}{/if}</div>
	<div class="c">{#if center}{@render center()}{/if}</div>
	<div class="e">{#if end}{@render end()}{/if}</div>
</header>

<style>
	.nb { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 12px; height: 48px; padding: 0 12px; background: var(--tr-surface-container-low); border-bottom: 1px solid var(--tr-outline-variant); box-shadow: var(--tr-elevation-1); z-index: 20; }
	.nb[data-sticky='true'] { position: sticky; top: 0; }
	.s, .c, .e { display: flex; align-items: center; gap: 8px; min-width: 0; }
	.e { justify-content: flex-end; }
</style>
