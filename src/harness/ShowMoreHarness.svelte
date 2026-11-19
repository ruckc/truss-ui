<script lang="ts">
	import { ShowMore } from '#lib';

	let { lines = 3, long = true, rich = false, width = 240, expanded = $bindable(false) }: { lines?: number; long?: boolean; rich?: boolean; width?: number; expanded?: boolean } = $props();
	const para = $derived( 'The quick brown fox jumps over the lazy dog while the five boxing wizards jump quickly. '.repeat(long ? 6 : 0) + 'End.');
</script>

<div data-testid="wrap" style:width="{width}px">
	{#if rich}
		<ShowMore {lines} bind:expanded data-testid="sm"><strong>Bold start.</strong> {para}</ShowMore>
	{:else}
		<ShowMore {lines} bind:expanded text={para} data-testid="sm" />
	{/if}
	<span data-testid="state">{expanded ? 'expanded' : 'collapsed'}</span>
</div>
