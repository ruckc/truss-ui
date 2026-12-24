<script lang="ts" generics="T">
	import { cssvars } from '../cssvars.js';
	import SsrStyle from './SsrStyle.svelte';
	const uid = $props.id();
	import { onMount, type Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { columnCount, placeMasonry } from '../masonry.js';

	/**
	 * A masonry layout: items of different heights packed into columns with no gaps beneath short ones.
	 *
	 * It is plain CSS until the script runs. The server render, and browsers without JavaScript, use CSS multi-columns
	 * (`column-width` from `minColumnWidth`, or `column-count` when `columns` is set), which already packs the items with no layout
	 * script, though it reads down each column. Once mounted, the list becomes a CSS grid: every item is measured with a
	 * `ResizeObserver` and placed in the currently shortest column, so the reading order follows the source order left to right
	 * and the layout reflows when the container, the column count or an item's height changes. Where the browser supports
	 * `grid-template-rows: masonry`, the browser itself does the packing and the measured placement is ignored.
	 *
	 * The DOM order is always the order of `items`, so tab order and screen readers read the source order. It is a list
	 * (`ul` of `li`), each item one `li`.
	 */
	let {
		items,
		item,
		columns,
		minColumnWidth = 240,
		gap = 3,
		itemKey,
		class: klass = '',
		...rest
	}: {
		/** The data. */
		items: T[];
		/** Renders the content of one item. */
		item: Snippet<[item: T, index: number]>;
		/** A fixed number of columns. Leave it out to fit as many as `minColumnWidth` allows. */
		columns?: number;
		/** The narrowest a column may get, in px, when `columns` is not set. */
		minColumnWidth?: number;
		/** Space between columns and between items: a spacing token step, 1 to 6 (`--tr-space-N`). */
		gap?: 1 | 2 | 3 | 4 | 5 | 6;
		/** A stable identity per item, so its DOM follows it when the data reorders. Defaults to the index. */
		itemKey?: (item: T, index: number) => unknown;
		class?: string;
	} & Omit<HTMLAttributes<HTMLUListElement>, 'children' | 'class'> = $props();

	let root = $state<HTMLElement>();
	let mode = $state<'columns' | 'grid'>('columns');
	let width = $state(0);
	let gapPx = $state(0);
	let version = $state(0);
	const heights = new Map<number, number>();
	let ro: ResizeObserver | undefined;

	const cols = $derived(columns ?? columnCount(width, minColumnWidth, gapPx));
	const placed = $derived.by(() => {
		version; // re-run when an item has been measured
		return placeMasonry(items.map((_, i) => heights.get(i) ?? 0), cols, gapPx).items;
	});

	function readWidth() {
		width = root!.clientWidth;
		gapPx = Math.round(parseFloat(getComputedStyle(root!).columnGap));
	}
	onMount(() => {
		mode = 'grid';
		readWidth();
		const rootRo = new ResizeObserver(readWidth);
		rootRo.observe(root!);
		return () => { rootRo.disconnect(); ro?.disconnect(); };
	});

	function measure(node: HTMLElement) {
		ro ??= new ResizeObserver((entries) => {
			for (const e of entries) {
				const i = Number((e.target as HTMLElement).dataset.index);
				const h = Math.ceil((e.target as HTMLElement).getBoundingClientRect().height);
				if (heights.get(i) !== h) { heights.set(i, h); version++; }
			}
		});
		ro.observe(node);
		return () => ro?.unobserve(node);
	}
</script>

<SsrStyle {uid} rules={{ '': { '--g': `var(--tr-space-${gap})`, '--cc': columns, '--mw': columns ? undefined : `${minColumnWidth}px` } }} />
<ul
	{...rest}
	bind:this={root}
	class={['masonry', klass]}
	data-mode={mode}
	data-sv={uid}
 {@attach cssvars(() => ({ '--g': `var(--tr-space-${gap})` }))}
 {@attach cssvars(() => ({ '--cols': mode === 'grid' ? cols : undefined }))}
 {@attach cssvars(() => ({ '--cc': columns }))}
 {@attach cssvars(() => ({ '--mw': columns ? undefined : `${minColumnWidth}px` }))}
>
	{#each items as it, i (itemKey ? itemKey(it, i) : i)}
		{const p = $derived(placed[i])}
		<li
			class="m-item"
			data-index={i}
		 {@attach cssvars(() => ({ '--c': mode === 'grid' ? p.column + 1 : undefined }))}
		 {@attach cssvars(() => ({ '--r': mode === 'grid' ? p.top + 1 : undefined }))}
		 {@attach cssvars(() => ({ '--s': mode === 'grid' ? Math.max(1, p.height) : undefined }))}
			{@attach measure}
		>
			{@render item(it, i)}
		</li>
	{/each}
</ul>

<style>
	.masonry { list-style: none; margin: 0; padding: 0; column-gap: var(--g); column-count: var(--cc, auto); column-width: var(--mw, auto); }
	.m-item { break-inside: avoid; margin-block-end: var(--g); }

	/* mounted: a grid of 1px rows; each item spans its measured height, in the column the script chose */
	.masonry[data-mode='grid'] {
		display: grid;
		column-count: auto;
		column-width: auto;
		grid-template-columns: repeat(var(--cols, 1), minmax(0, 1fr));
		grid-auto-rows: 1px;
	}
	.masonry[data-mode='grid'] > .m-item {
		margin: 0;
		align-self: start;
		grid-column: var(--c) / span 1;
		grid-row: var(--r) / span var(--s);
	}

	/* the browser packs it itself where it can */
	@supports (grid-template-rows: masonry) {
		.masonry[data-mode='grid'] { grid-template-rows: masonry; grid-auto-rows: auto; row-gap: var(--g); }
		.masonry[data-mode='grid'] > .m-item { grid-column: auto; grid-row: auto; }
	}
</style>
