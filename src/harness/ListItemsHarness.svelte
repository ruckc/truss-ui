<script lang="ts">
	import { List } from '#lib';

	let {
		count = 500,
		virtual = undefined,
		ordered = false,
		marker = 'disc',
		itemHeight = 28,
		variable = false,
		height = undefined
	}: { count?: number; virtual?: boolean | undefined; ordered?: boolean; marker?: 'disc' | 'check' | 'dash' | 'none'; itemHeight?: number; variable?: boolean; height?: number | string | undefined } = $props();
	const items = $derived(Array.from({ length: count }, (_, i) => `Item ${i}`));
</script>

<List {items} {virtual} {ordered} {marker} itemHeight={variable ? undefined : itemHeight} {height} aria-label="Items" data-testid="li">
	{#snippet row(t: string, i: number)}
		<span data-i={i} style:display="block" style:height={variable ? `${20 + (i % 3) * 12}px` : undefined}>{t}</span>
	{/snippet}
</List>
