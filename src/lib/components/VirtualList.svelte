<script lang="ts" generics="T">
	import { cssvars, csstext } from '../cssvars.js';
	import SsrStyle from './SsrStyle.svelte';
	import { tick, type Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { prefixOffsets, scrollTopFor, renderedIndices, visibleRange, type ScrollAlign } from '../virtual.js';

	/**
	 * A windowed list: only the rows in (and just outside) the viewport are in the DOM, so a list of any length stays fast.
	 *
	 * Give every row the same `itemHeight` for exact, measurement-free math, or leave it out and rows of any height are measured
	 * with a `ResizeObserver` (`estimatedHeight` stands in until a row has been seen). Rows are absolutely positioned inside a spacer
	 * the height of the whole list, so the scrollbar is the real one.
	 *
	 * Accessibility: the scroller is a `role="list"` (or `listbox`) with one row element per item carrying `aria-setsize` and
	 * `aria-posinset`, so assistive tech announces "item 40 of 5000" although only a few rows exist. The scroller is focusable
	 * (`tabindex="0"`) so the keyboard can scroll it; pass `tabindex="-1"` when something else owns focus (a combobox input).
	 * A row that holds focus, and the `pinned` row, stay mounted even when scrolled out of the window, so focus is never lost and
	 * `aria-activedescendant` always points at a real element. Server-rendered and first-client output are the same: the first
	 * rows that fit `height` / `maxHeight` (or 320px), then the real viewport is measured.
	 *
	 * Call `scrollToIndex(index, { align, focus })` (through `bind:this`) to bring a row into view.
	 */
	let {
		items,
		row,
		itemHeight,
		estimatedHeight = 40,
		overscan = 4,
		height,
		maxHeight,
		itemKey,
		role = 'list',
		rowRole,
		pinned,
		scroller = $bindable(),
		footer,
		rowStyle,
		class: klass = '',
		...rest
	}: {
		/** The data. */
		items: T[];
		/** Renders one row's content. The row element (with its role, position and `aria-setsize` / `aria-posinset`) is provided. */
		row: Snippet<[item: T, index: number]>;
		/** Every row is exactly this tall, in px. Leave it out for variable-height rows, which are measured. */
		itemHeight?: number;
		/** Variable heights only: the assumed row height in px until a row has been rendered and measured. */
		estimatedHeight?: number;
		/** Rows rendered beyond each edge of the viewport. */
		overscan?: number;
		/** A fixed height for the scroll area: a number (px) or a CSS length. */
		height?: number | string;
		/** A height cap: the list is as tall as its rows, up to this. Use one of `height` or `maxHeight`; with neither the list is 20rem tall. */
		maxHeight?: number | string;
		/** A stable identity per item, so measured heights follow an item when the data reorders. Defaults to the index. */
		itemKey?: (item: T, index: number) => unknown;
		/** The scroller's role: a `list` of `listitem` rows (default), a `listbox` of `option` rows, or `none`. */
		role?: 'list' | 'listbox' | 'none';
		/** The role of each row element. Defaults to the one that belongs to `role`; `none` leaves the row element presentational, for a `row` snippet that renders its own `option` (or other) element. */
		rowRole?: 'listitem' | 'option' | 'none';
		/** An index that is always rendered, even outside the window: the active option of a combobox, for `aria-activedescendant`. */
		pinned?: number;
		/** The scrolling element, for `bind:this`-style access (an `IntersectionObserver` root, scroll restoration). */
		scroller?: HTMLElement;
		/** Rendered after the rows, inside the scroller: a loading row, an `InfiniteScroll`. */
		footer?: Snippet;
		/** An inline style for a row element, e.g. a marker counter. */
		rowStyle?: (item: T, index: number) => string | undefined;
		class?: string;
	} & Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'role' | 'class'> = $props();

	const px = (v: number | string | undefined) => (typeof v === 'number' ? v : typeof v === 'string' && v.endsWith('px') ? parseFloat(v) : 0);
	const css = (v: number | string | undefined) => (typeof v === 'number' ? `${v}px` : v);

	let viewH = $state(0);
	let scrollTop = $state(0);
	let version = $state(0);
	let focused = $state(-1);
	const heights = new Map<unknown, number>();
	let ro: ResizeObserver | undefined;

	const est = $derived(itemHeight ?? estimatedHeight);
	const keyOf = (i: number) => (itemKey ? itemKey(items[i], i) : i);
	const offsets = $derived.by(() => {
		version; // re-run when a row has been measured
		return prefixOffsets(items.length, itemHeight != null ? () => itemHeight : (i) => heights.get(keyOf(i)) ?? est);
	});
	const total = $derived(offsets[items.length]);
	// before the viewport is measured (server render, first paint) assume the box that CSS will give it
	const viewport = $derived(viewH || px(height) || px(maxHeight) || 320);
	const range = $derived(visibleRange(offsets, scrollTop, viewport, overscan));
	const rendered = $derived(renderedIndices(range.start, range.end, items.length, [pinned, focused]));
	const rr = $derived(rowRole ?? (role === 'listbox' ? 'option' : role === 'list' ? 'listitem' : 'none'));

	function onResize(entries: ResizeObserverEntry[]) {
		let changed = false;
		for (const e of entries) {
			const el = e.target as HTMLElement;
			const i = Number(el.dataset.vindex);
			const h = el.getBoundingClientRect().height;
			if (!(h > 0)) continue;
			const k = keyOf(i);
			const was = heights.get(k) ?? est;
			if (Math.abs(was - h) < 0.5) continue;
			// a row above the viewport changed size: keep the content in view where it was
			if (!target && offsets[i + 1] <= scroller!.scrollTop) scroller!.scrollTop += h - was;
			heights.set(k, h);
			changed = true;
		}
		if (changed) version++;
		if (changed) realign();
	}
	// a scrollToIndex in progress with measured rows: every new measurement moves the row, so re-aim until the rows settle or the user takes over
	let target: { i: number; align: ScrollAlign } | undefined;
	let settle: ReturnType<typeof setTimeout> | undefined;
	function realign() {
		// every measurement restarts the quiet period, so a slow machine keeps the target until the rows really settle
		if (target) { clearTimeout(settle); settle = setTimeout(release, 400); }
		if (target) scrollTop = scroller!.scrollTop = scrollTopFor(offsets, target.i, target.align, scroller!.scrollTop, scroller!.clientHeight || viewport);
	}
	const release = () => { target = undefined; clearTimeout(settle); };
	// attachment: observe a rendered row (re-runs when `itemHeight` changes, so switching to fixed heights stops observing)
	function measure(node: HTMLElement) {
		if (itemHeight != null || typeof ResizeObserver === 'undefined') return;
		ro ??= new ResizeObserver(onResize);
		ro.observe(node);
		return () => ro?.unobserve(node);
	}
	$effect(() => () => { ro?.disconnect(); clearTimeout(settle); });

	/**
	 * Scroll row `index` into view. `align` is `'nearest'` (default: scroll only if needed), `'start'`, `'center'` or `'end'`.
	 * `focus` then moves focus into the row (its first focusable element, else the row itself). With variable heights the row is
	 * re-aimed as the rows around it are measured, until they settle or the user scrolls.
	 */
	export async function scrollToIndex(index: number, { align = 'nearest', focus = false }: { align?: ScrollAlign; focus?: boolean } = {}) {
		if (!scroller || !items.length) return;
		const i = Math.min(Math.max(0, index), items.length - 1);
		if (itemHeight == null) {
			target = { i, align };
			clearTimeout(settle);
			settle = setTimeout(release, 400);
		}
		scrollTop = scroller.scrollTop = scrollTopFor(offsets, i, align, scroller.scrollTop, scroller.clientHeight || viewport);
		await tick();
		if (focus) {
			const el = scroller?.querySelector<HTMLElement>(`[data-vindex="${i}"]`);
			(el?.querySelector<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])') ?? el)?.focus({ preventScroll: true });
		}
	}

	function onfocusin(e: FocusEvent) {
		const r = (e.target as HTMLElement).closest<HTMLElement>('[data-vindex]');
		focused = r ? Number(r.dataset.vindex) : -1;
	}
	// a row that held focus is released once focus has really left the list (not on a window blur)
	function onfocusout() {
		queueMicrotask(() => { if (scroller && !scroller.contains(document.activeElement)) focused = -1; });
	}	const uid = $props.id();
	const rowCss = (i: number) => `${rowStyle?.(items[i], i) ?? ''};${itemHeight != null ? `height:${itemHeight}px;` : ''}transform:translateY(${offsets[i]}px)`;
</script>

<SsrStyle
	{uid}
	rules={{
		'': { height: css(height) ?? (maxHeight == null ? '20rem' : undefined), 'max-height': css(maxHeight) },
		' .spacer': { height: `${total}px` },
		...Object.fromEntries(rendered.map((i) => [` .tr-vrow[data-vindex='${i}']`, rowCss(i)]))
	}}
/>
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
	tabindex={0}
	{...rest}
	data-sv={uid}
	bind:this={scroller}
	bind:clientHeight={viewH}
	class={['tr-vlist', klass]}
	role={role === 'none' ? undefined : role}
	data-variable={itemHeight == null || undefined}
 {@attach cssvars(() => ({ 'height': css(height) ?? (maxHeight == null ? '20rem' : undefined) }))}
 {@attach cssvars(() => ({ 'max-height': css(maxHeight) }))}
	onscroll={(e) => (scrollTop = e.currentTarget.scrollTop)}
	{onfocusin}
	{onfocusout}
	onwheel={release}
	onpointerdown={release}
	onkeydown={release}
>
	<div class="spacer" role="presentation" {@attach cssvars(() => ({ 'height': `${total}px` }))}>
		{#each rendered as i (keyOf(i))}
			{const item = $derived(items[i])}
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<div
				class="tr-vrow"
				role={rr === 'none' ? 'presentation' : rr}
				aria-setsize={rr === 'none' ? undefined : items.length}
				aria-posinset={rr === 'none' ? undefined : i + 1}
				tabindex={rr === 'none' ? undefined : -1}
				data-vindex={i}
				{@attach csstext(() => rowCss(i))}
				{@attach measure}
			>
				{@render row(item, i)}
			</div>
		{/each}
	</div>
	{@render footer?.()}
</div>

<style>
	.tr-vlist { position: relative; overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; overflow-anchor: none; }
	.tr-vlist:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	.spacer { position: relative; width: 100%; }
	.tr-vrow { position: absolute; inset-inline: 0; top: 0; box-sizing: border-box; }
	.tr-vrow:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
</style>
