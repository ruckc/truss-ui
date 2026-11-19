<script lang="ts">
	import { VirtualList, InfiniteScroll } from '#lib';
	import { hs } from './state.svelte';

	let {
		count = 1000,
		variable = false,
		itemHeight = 32,
		estimatedHeight = 40,
		overscan = 4,
		height = 240 as number | string | null,
		role = 'list',
		buttons = true,
		pinned = undefined,
		infinite = false,
		keyed = false,
		maxHeight = undefined,
		label = 'Rows'
	}: {
		count?: number;
		variable?: boolean;
		itemHeight?: number;
		estimatedHeight?: number;
		overscan?: number;
		height?: number | string | null;
		role?: 'list' | 'listbox' | 'none';
		buttons?: boolean;
		pinned?: number | undefined;
		infinite?: boolean;
		keyed?: boolean;
		maxHeight?: number | string | undefined;
		label?: string;
	} = $props();

	// each row's own height, for the variable case: 24, 38, 52, 66, 80
	const heightOf = (n: number) => 24 + (n % 5) * 14;
	let list: { scrollToIndex: (i: number, o?: { align?: 'start' | 'center' | 'end' | 'nearest'; focus?: boolean }) => Promise<void> } | undefined;
	let scroller = $state<HTMLElement>();
	let extra = $state(0);
	let more = $state(true);
	let reversed = $state(false);
	const items = $derived(Array.from({ length: count + extra }, (_, i) => i));
	const order = $derived(reversed ? [...items].reverse() : items);
	export function scrollTo(i: number, align?: 'start' | 'center' | 'end' | 'nearest', focus?: boolean) { return list?.scrollToIndex(i, { align, focus }); }
	export function reverse() { reversed = !reversed; }
</script>

<VirtualList
	bind:this={list}
	bind:scroller
	items={order}
	itemHeight={variable ? undefined : itemHeight}
	{estimatedHeight}
	{overscan}
	height={height ?? undefined}
	{maxHeight}
	{role}
	{pinned}
	aria-label={label}
	itemKey={keyed ? (n) => n : undefined}
	data-testid="vl"
>
	{#snippet row(n: number, i: number)}
		<div class="r" style:height={variable ? `${heightOf(n)}px` : undefined} data-n={n} data-i={i}>
			<span>Row {n}</span>
			{#if buttons}<button type="button" onclick={() => hs.event('act', [n])}>Act {n}</button>{/if}
		</div>
	{/snippet}
	{#snippet footer()}
		{#if infinite}
			<InfiniteScroll root={scroller} hasMore={more} onload={async () => { await new Promise((r) => setTimeout(r, 20)); extra += 50; if (extra >= 100) more = false; }} />
		{/if}
	{/snippet}
</VirtualList>

<style>
	.r { display: flex; align-items: center; gap: 8px; padding: 0 8px; box-sizing: border-box; height: 100%; border-bottom: 1px solid var(--tr-outline-variant); background: var(--tr-surface); color: var(--tr-on-surface); }
</style>
