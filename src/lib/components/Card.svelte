<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		padding = 'md',
		elevation = 1,
		href,
		onclick,
		header,
		footer,
		children
	}: {
		padding?: 'none' | 'sm' | 'md';
		elevation?: 0 | 1 | 2 | 3;
		/** Makes the card a link. */
		href?: string;
		/** Makes the card a button. */
		onclick?: (e: MouseEvent) => void;
		header?: Snippet;
		footer?: Snippet;
		children?: Snippet;
	} = $props();
	const interactive = $derived(!!href || !!onclick);
</script>

{#snippet inner()}
	{#if header}<div class="hd">{@render header()}</div>{/if}
	{#if children}<div class="bd" data-padding={padding}>{@render children()}</div>{/if}
	{#if footer}<div class="ft">{@render footer()}</div>{/if}
{/snippet}

{#if href}<a class="card" {href} data-interactive="true" data-elev={elevation}>{@render inner()}</a>
{:else if onclick}<button type="button" class="card" {onclick} data-interactive="true" data-elev={elevation}>{@render inner()}</button>
{:else}<div class="card" data-elev={elevation}>{@render inner()}</div>{/if}

<style>
	.card { display: block; width: 100%; text-align: left; color: inherit; text-decoration: none; font: inherit; background: var(--tr-surface-container-low); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); overflow: hidden; transition: box-shadow var(--tr-dur) var(--tr-ease), border-color var(--tr-dur) var(--tr-ease), transform var(--tr-dur-fast) var(--tr-ease); }
	.card[data-elev='1'] { box-shadow: var(--tr-elevation-1); }
	.card[data-elev='2'] { box-shadow: var(--tr-elevation-2); }
	.card[data-elev='3'] { box-shadow: var(--tr-elevation-3); }
	.card[data-interactive='true'] { cursor: pointer; }
	.card[data-interactive='true']:hover { border-color: var(--tr-outline); box-shadow: var(--tr-elevation-2); }
	.card[data-interactive='true']:active { transform: scale(0.995); }
	.card[data-interactive='true']:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); border-color: var(--tr-primary); }
	.hd, .ft { padding: 8px 12px; background: var(--tr-surface-container); }
	.hd { border-bottom: 1px solid var(--tr-outline-variant); font-weight: 700; }
	.ft { border-top: 1px solid var(--tr-outline-variant); }
	.bd[data-padding='md'] { padding: 16px; }
	.bd[data-padding='sm'] { padding: 8px 12px; }
</style>
