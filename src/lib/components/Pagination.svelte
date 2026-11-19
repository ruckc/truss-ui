<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';
	import Button from './Button.svelte';
	import Select from './Select.svelte';
	import { pageAfterResize, pageItems, pagesFor, pageSummary } from '../pagination.js';

	let {
		page = $bindable(1),
		pageSize = $bindable(10),
		total,
		pageCount,
		pageSizes,
		siblings = 1,
		boundary = 1,
		compact = false,
		summary = true,
		size = 'md',
		label = 'Pagination',
		onpagechange,
		onpagesizechange,
		class: klass,
		...rest
	}: Omit<HTMLAttributes<HTMLElement>, 'children' | 'class'> & {
		/** The current page, 1-based. Bindable; clamped to the page count. */
		page?: number;
		/** Items per page. Bindable. Changing it keeps the first item of the current page in view. */
		pageSize?: number;
		/** Number of items. With it the page count is `ceil(total / pageSize)` and the summary (`1–10 of 123`) shows. */
		total?: number;
		/** The number of pages when you have no `total`. Wins over `total`. */
		pageCount?: number;
		/** Page sizes to offer in a "Rows per page" select; omit for none. */
		pageSizes?: number[];
		/** Pages shown either side of the current one. */
		siblings?: number;
		/** Pages always shown at each end. */
		boundary?: number;
		/** Only the summary and the previous/next buttons (no page numbers or page-size select): the pager of a data grid. */
		compact?: boolean;
		/** Show the item range when `total` is known. */
		summary?: boolean;
		size?: 'sm' | 'md';
		/** Accessible name of the navigation landmark. Give each pager on a page its own. */
		label?: string;
		onpagechange?: (page: number) => void;
		onpagesizechange?: (pageSize: number) => void;
		class?: string;
	} = $props();

	const count = $derived(pageCount ?? (total != null ? pagesFor(total, pageSize) : 1));
	const cur = $derived(Math.min(Math.max(1, Math.floor(page)), count));
	const items = $derived(pageItems(cur, count, siblings, boundary));
	$effect(() => { if (cur !== page) page = cur; });

	function go(p: number) {
		if (p === cur || p < 1 || p > count) return;
		page = p;
		onpagechange?.(p);
	}
	function resize(v: unknown) {
		if (v === pageSize) return;
		const next = pageAfterResize(cur, pageSize, v as number);
		pageSize = v as number;
		onpagesizechange?.(v as number);
		go(next);
	}
	const sizeOptions = $derived(pageSizes!.includes(pageSize) ? pageSizes! : [...pageSizes!, pageSize].sort((a, b) => a - b));
</script>

<nav {...rest} class={['tr-pagination', klass]} aria-label={label} data-compact={compact} data-size={size}>
	{#if total != null && summary}<span class="count">{pageSummary(cur, pageSize, total)}</span>{/if}
	{#if !compact && pageSizes?.length}
		<span class="sizes"><Select ariaLabel="Rows per page" {size} searchable={false} value={pageSize} onchange={resize} options={sizeOptions.map((n) => ({ value: n, label: `${n} / page` }))} /></span>
	{/if}
	<Button variant="minimal" intent="neutral" {size} icon="chevron-left" aria-label="Previous page" disabled={cur <= 1} onclick={() => go(cur - 1)} />
	{#if !compact}
		<ol class="pages">
			{#each items as it, i (it === 'gap' ? `g${i}` : it)}
				<li>
					{#if it === 'gap'}<span class="gap" aria-hidden="true">…</span>
					{:else}<Button variant={it === cur ? 'tonal' : 'minimal'} intent={it === cur ? 'primary' : 'neutral'} {size} aria-label="Page {it}" aria-current={it === cur ? 'page' : undefined} onclick={() => go(it)}>{it}</Button>{/if}
				</li>
			{/each}
		</ol>
	{/if}
	<Button variant="minimal" intent="neutral" {size} icon="chevron-right" aria-label="Next page" disabled={cur >= count} onclick={() => go(cur + 1)} />
</nav>

<style>
	.tr-pagination { display: flex; align-items: center; flex-wrap: wrap; gap: 2px; }
	.tr-pagination[data-compact='false'] { gap: 4px; }
	.count { font-size: var(--tr-text-sm); color: var(--tr-on-surface-variant); margin-right: 4px; font-variant-numeric: tabular-nums; }
	.sizes { display: inline-flex; margin-right: 8px; min-width: 112px; }
	.pages { display: flex; align-items: center; gap: 2px; margin: 0; padding: 0; list-style: none; }
	.pages li { display: inline-flex; }
	.gap { display: inline-flex; align-items: center; justify-content: center; min-width: 24px; color: var(--tr-on-surface-variant); user-select: none; }
</style>
