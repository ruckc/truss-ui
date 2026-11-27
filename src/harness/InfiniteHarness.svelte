<script lang="ts">
	import { InfiniteScroll } from '#lib';
	import type { ComponentProps } from 'svelte';
	import { hs } from './state.svelte';

	let {
		pageSize = 10,
		max = 40,
		button = 'fallback',
		href = undefined,
		failTimes = 0,
		sync = false,
		inScroller = true,
		rootMargin = '0px',
		endLabel = undefined,
		delay = 20,
		labels = undefined,
		loadLabel = undefined
	}: {
		loadLabel?: string;
		labels?: ComponentProps<typeof InfiniteScroll>['labels'];
		pageSize?: number;
		max?: number;
		button?: 'fallback' | 'always' | 'never';
		href?: string | undefined;
		/** The first N calls reject. */
		failTimes?: number;
		/** `onload` returns nothing: the page clears `loading` itself. */
		sync?: boolean;
		inScroller?: boolean;
		rootMargin?: string;
		endLabel?: string | undefined;
		/** ms each page takes. */
		delay?: number;
	} = $props();

	// svelte-ignore state_referenced_locally
	let n = $state(pageSize);
	let loading = $state(false);
	let calls = 0;
	let box = $state<HTMLElement>();
	const hasMore = $derived(n < max);

	async function fetchPage() {
		calls++;
		hs.event('load', [calls]);
		await new Promise((r) => setTimeout(r, delay));
		if (calls <= failTimes) throw new Error('nope');
		n = Math.min(max, n + pageSize);
	}
	function onload() {
		if (!sync) return fetchPage();
		fetchPage().then(() => (loading = false), () => (loading = false));
	}
</script>

<!-- a scroller that holds nothing to Tab to needs a tab stop of its own -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div bind:this={box} class="box" tabindex={inScroller ? 0 : undefined} style:height={inScroller ? '200px' : undefined} style:overflow-y={inScroller ? 'auto' : undefined}>
	<ul data-testid="items">
		{#each Array.from({ length: n }, (_, i) => i) as i (i)}<li style="height: 30px">Item {i}</li>{/each}
	</ul>
	<InfiniteScroll bind:loading {hasMore} {onload} root={inScroller ? box : null} {button} {href} {rootMargin} {endLabel} {labels} {loadLabel} />
</div>
