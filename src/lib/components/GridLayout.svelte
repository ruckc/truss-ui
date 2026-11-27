<script module lang="ts">
	export type GridLayoutLabels = {
		/** Accessible name of the grid (when `label` is not given). */
		layout: string;
		/** Accessible name of a tile when `itemLabel` is not given. */
		tile: (id: string) => string;
		/** Keyboard help, read with every tile. */
		hint: string;
		/** A tile's place and size, ending each announcement; columns and rows are 1-based. */
		status: (column: number, row: number, width: number, height: number) => string;
		/** Announcement after a pointer move; `status` is the text of `status`. */
		movedTo: (name: string, status: string) => string;
		/** Announcement after a pointer resize. */
		resizedTo: (name: string, status: string) => string;
		/** Announcement after a keyboard pick-up. */
		pickedUp: (name: string, status: string) => string;
		/** Announcement after a keyboard drop. */
		dropped: (name: string, status: string) => string;
		/** Announcement after Escape in a keyboard move; `status` is where the tile stays. */
		cancelledStays: (name: string, status: string) => string;
		/** Announcement after a pointer drag was cancelled. */
		cancelled: string;
		/** Announcement when the tile lost focus during a keyboard move. */
		moveCancelled: string;
		/** Announcement for an arrow key that moves a picked-up tile. */
		keyMoved: (status: string) => string;
		/** Announcement for Shift with an arrow key that resizes a picked-up tile. */
		keyResized: (status: string) => string;
		/** Announcement when a picked-up tile cannot move any further. */
		cannotMove: (status: string) => string;
		/** Announcement when a picked-up tile cannot resize any further. */
		cannotResize: (status: string) => string;
	};
	const DEFAULTS: GridLayoutLabels = {
		layout: 'Dashboard layout',
		tile: (id) => `Tile ${id}`,
		hint: 'Press Enter or Space to pick up a tile. Arrow keys move it, Shift plus arrow keys resize it, Enter drops it and Escape cancels.',
		status: (column, row, width, height) => `column ${column}, row ${row}, ${width} wide, ${height} tall.`,
		movedTo: (name, status) => `Moved ${name} to ${status}`,
		resizedTo: (name, status) => `Resized ${name} to ${status}`,
		pickedUp: (name, status) => `Picked up ${name}. ${status} Arrow keys move, Shift plus arrow keys resize, Enter drops, Escape cancels.`,
		dropped: (name, status) => `Dropped ${name} at ${status}`,
		cancelledStays: (name, status) => `Cancelled. ${name} stays at ${status}`,
		cancelled: 'Cancelled.',
		moveCancelled: 'Move cancelled.',
		keyMoved: (status) => `Moved to ${status}`,
		keyResized: (status) => `Resized to ${status}`,
		cannotMove: (status) => `Cannot move further. ${status}`,
		cannotResize: (status) => `Cannot resize further. ${status}`
	};
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { startDrag } from '../drag.js';
	import { cssvars, csstext } from '../cssvars.js';
	import SsrStyle from './SsrStyle.svelte';
	import { useLabels } from '../labels.js';
	import { compact, moveItem, resizeItem, colsFor, sameLayout, bottom, nearestSize, cycleSize, type GridItem, type Size } from '../grid-layout';

	let {
		items = $bindable([]),
		cols = 12,
		rowHeight,
		gap,
		colWidth,
		overflow = 'self',
		editable = true,
		breakpoints,
		handle,
		sizes,
		guides = 'none',
		minRows = 0,
		label,
		itemLabel,
		labels,
		onchange,
		tile,
		class: klass,
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'onchange' | 'role'> & {
		/** Tiles in grid cells. Bound: drops and resizes write the new layout back. */
		items?: GridItem[];
		/** Column count (the maximum when `breakpoints` is set). */
		cols?: number;
		/** Row height in px. Defaults to twice the density row height, so it follows density modes. */
		rowHeight?: number;
		/** Space between tiles in px. Defaults to the `--tr-gap` token. */
		gap?: number;
		/**
		 * Fixed column width in px. Every column is exactly this wide and the grid is `cols * colWidth + (cols - 1) * gap` px wide whatever its container:
		 * a narrower container scrolls the grid sideways (the grid has its own horizontal scroll area), a wider one leaves free space after it.
		 * With `breakpoints`, it applies only while the container is wide enough for the full `cols`; below that the grid is fluid again.
		 */
		colWidth?: number;
		/**
		 * Who scrolls a fixed-width grid sideways. `self` (default): the grid's own wrapper, with its scrollbar at the wrapper's bottom edge. `container`: the wrapper does not
		 * scroll, so the grid overflows into the nearest scrolling ancestor (the app's scroll area) and that ancestor's scrollbar is used, which stays reachable on a tall
		 * dashboard. Dragging, resizing, edge auto-scroll and keyboard moves then work against that ancestor (the document when none scrolls). Only matters with `colWidth`.
		 */
		overflow?: 'self' | 'container';
		/** Turn dragging, resizing and the keyboard model on or off. */
		editable?: boolean;
		/** Container width in px (minimum) → column count, e.g. `{ 0: 1, 600: 6, 1000: 12 }`. */
		breakpoints?: Record<number, number>;
		/** CSS selector of the element inside a tile that starts a drag. Omit to drag by the whole tile. */
		handle?: string;
		/**
		 * Allowed tile sizes (e.g. 1×1, 1×2, 2×1). A resize then snaps to the closest allowed size (pointer) or cycles to the next or previous one
		 * (Shift plus arrow keys: right and down go forward, left and up go back) instead of changing by one cell.
		 */
		sizes?: Size[];
		/** Grid lines behind the tiles: only while a tile is being dragged (`drag`), whenever the grid is editable (`edit`), or never. */
		guides?: 'none' | 'drag' | 'edit';
		/** Keep at least this many rows of height (and grid lines), so there is room to drop a tile below the last one. */
		minRows?: number;
		/** Accessible name of the grid. Wins over an `aria-label` attribute, which in turn wins over `labels.layout`. */
		label?: string;
		/** Accessible name of a tile. */
		itemLabel?: (item: GridItem) => string;
		/** Called with the new layout after a drop, resize or keyboard commit. */
		onchange?: (layout: GridItem[]) => void;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<GridLayoutLabels>;
		tile: Snippet<[{ item: GridItem }]>;
	} = $props();

	const L = useLabels('GridLayout', DEFAULTS, () => labels);
	const nameOf = (item: GridItem) => itemLabel ? itemLabel(item) : L.tile(item.id);
	const uid = $props.id();
	let root: HTMLDivElement;
	let host: HTMLDivElement;
	let probe: HTMLDivElement;
	let width = $state(0);
	let animate = $state(false);
	const eff = $derived(Math.max(1, breakpoints ? colsFor(width, breakpoints, cols) : cols));
	/** The fixed canvas is on only while the breakpoint yields the full column count. */
	const fixed = $derived(colWidth != null && colWidth > 0 && (!breakpoints || eff === cols));

	/** Preview layout while a pointer drag or a keyboard pick-up is in flight. */
	let live = $state<GridItem[] | null>(null);
	const base = $derived(compact(items, eff));
	const shown = $derived(live ?? base);
	const rows = $derived(Math.max(bottom(shown), minRows));
	let announcement = $state('');

	$effect(() => {
		// the container's width (not the fixed canvas) drives the breakpoints
		const ro = new ResizeObserver(() => (width = host.clientWidth));
		width = host.clientWidth;
		ro.observe(host);
		// animate tile moves only once the first real layout is on screen, so the grid never slides in from a 0px-wide guess
		const f = requestAnimationFrame(() => requestAnimationFrame(() => (animate = true)));
		return () => { ro.disconnect(); cancelAnimationFrame(f); };
	});

	function commit(layout: GridItem[]) {
		const next = compact(layout, eff);
		if (sameLayout(next, base) && sameLayout(next, items)) return false;
		items = next;
		onchange?.(next);
		return true;
	}

	const find = (layout: GridItem[], id: string) => layout.find((i) => i.id === id)!;

	// ───────────── pointer
	/** The element that scrolls the grid sideways: the wrapper, or in `container` mode the nearest horizontally scrollable ancestor (the document when none is). */
	function findScroller(): HTMLElement {
		if (overflow !== 'container') return host;
		for (let el = host.parentElement; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
			if (/auto|scroll|overlay/.test(getComputedStyle(el).overflowX) && el.scrollWidth > el.clientWidth) return el;
		}
		return (document.scrollingElement ?? document.documentElement) as HTMLElement;
	}
	/** The visible horizontal extent of a scroller (the viewport for the document). */
	function extent(sc: HTMLElement) {
		if (sc === document.scrollingElement || sc === document.documentElement) return { left: 0, right: sc.clientWidth };
		const r = sc.getBoundingClientRect();
		return { left: r.left, right: r.right };
	}
	let scroller: HTMLElement | undefined;
	/** Scroll just enough to bring a (keyboard-moved) tile's columns into view; the tile is placed by CSS, so its cell is computed, not measured. */
	function reveal(it: GridItem) {
		if (!fixed) return;
		const sc = findScroller();
		const { stepX } = measure();
		const rr = root.getBoundingClientRect();
		const left = rr.left + it.x * stepX, right = rr.left + (it.x + it.w) * stepX - (stepX - colWidth!);
		const e = extent(sc);
		if (left < e.left) sc.scrollLeft -= e.left - left;
		else if (right > e.right) sc.scrollLeft += right - e.right;
	}
	type Drag = { id: string; mode: 'move' | 'resize'; x0: number; y0: number; sl0: number; dx: number; dy: number; stepX: number; stepY: number; orig: GridItem; moved: boolean };
	let drag = $state<Drag | null>(null);

	function measure() {
		const g = probe.getBoundingClientRect().width;
		const rh = probe.getBoundingClientRect().height;
		const colW = fixed ? colWidth! : (root.clientWidth - g * (eff - 1)) / eff;
		return { stepX: colW + g, stepY: rh + g };
	}

	const INTERACTIVE = 'button, a[href], input, select, textarea, [contenteditable="true"], [role="button"], [data-no-drag]';
	function down(e: PointerEvent, item: GridItem) {
		if (!editable || item.static || kb) return;
		const t = e.target as Element;
		const resize = !!t.closest('.rh');
		const el = e.currentTarget as HTMLElement;
		if (!resize) {
			if (handle ? !t.closest(handle) || !el.contains(t.closest(handle)) : t.closest(INTERACTIVE) && t.closest(INTERACTIVE) !== el) return;
		}
		stopDrag = startDrag(e, { move, end: up, cursor: resize ? 'nwse-resize' : 'grabbing' });
		if (!stopDrag) return;
		scroller = findScroller();
		const { stepX, stepY } = measure();
		drag = { id: item.id, mode: resize ? 'resize' : 'move', x0: e.clientX, y0: e.clientY, sl0: scroller.scrollLeft, dx: 0, dy: 0, stepX, stepY, orig: find(shown, item.id), moved: false };
		live = shown;
		e.preventDefault();
		el.focus({ preventScroll: true });
	}
	let stopDrag: (() => void) | undefined;
	$effect(() => () => stopDrag?.());
	// ───────────── horizontal auto-scroll: holding a dragged tile near the left or right edge of the scroll area scrolls it
	const EDGE = 48, MAX_SPEED = 24;
	let lastEv: PointerEvent | undefined;
	let raf = 0;
	function edgeSpeed(x: number) {
		const r = extent(scroller!);
		if (x < r.left + EDGE) return -Math.min(1, (r.left + EDGE - x) / EDGE) * MAX_SPEED;
		if (x > r.right - EDGE) return Math.min(1, (x - (r.right - EDGE)) / EDGE) * MAX_SPEED;
		return 0;
	}
	function autoScroll() {
		raf = 0;
		if (!drag || !lastEv) return;
		const v = edgeSpeed(lastEv.clientX);
		const sc = scroller!;
		const before = sc.scrollLeft;
		if (v) sc.scrollLeft += v;
		if (sc.scrollLeft !== before) move(lastEv);
		if (!raf && v && sc.scrollLeft !== before) raf = requestAnimationFrame(autoScroll);
	}
	function stopAutoScroll() { cancelAnimationFrame(raf); raf = 0; lastEv = undefined; }
	$effect(() => stopAutoScroll);

	function move(e: PointerEvent) {
		if (!drag) return;
		const d = drag;
		lastEv = e;
		// the scroll offset moved since the press counts as pointer travel, so a tile follows the pointer through the scrolled content
		d.dx = e.clientX - d.x0 + scroller!.scrollLeft - d.sl0;
		d.dy = e.clientY - d.y0;
		if (!d.moved && Math.hypot(d.dx, d.dy) < 3) return;
		d.moved = true;
		const gx = Math.round(d.dx / d.stepX), gy = Math.round(d.dy / d.stepY);
		const o = d.orig;
		const to = d.mode === 'resize' && sizes ? nearestSize(sizes, o.w + gx, o.h + gy, eff - o.x) : { w: o.w + gx, h: o.h + gy };
		const next = d.mode === 'move' ? moveItem(base, d.id, o.x + gx, o.y + gy, eff) : resizeItem(base, d.id, to.w, to.h, eff);
		if (!sameLayout(next, live!)) live = next;
		if (!raf && scroller!.scrollWidth > scroller!.clientWidth && edgeSpeed(e.clientX)) raf = requestAnimationFrame(autoScroll);
	}
	function up(_: PointerEvent, cancelled: boolean) {
		stopDrag = undefined;
		stopAutoScroll();
		if (!drag) return;
		const d = drag;
		drag = null;
		const layout = live!;
		live = null;
		if (!d.moved || cancelled) return;
		const it = find(layout, d.id);
		if (commit(layout)) announcement = (d.mode === 'move' ? L.movedTo : L.resizedTo)(nameOf(it), status(it));
	}

	// ───────────── keyboard
	let kb = $state<{ id: string } | null>(null);
	const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
	const status = (it: GridItem) => L.status(it.x + 1, it.y + 1, it.w, it.h);

	function key(e: KeyboardEvent, item: GridItem) {
		if (drag && e.key === 'Escape') { stopDrag?.(); stopDrag = undefined; stopAutoScroll(); drag = null; live = null; announcement = L.cancelled; return; }
		if (!editable || item.static || e.target !== e.currentTarget || drag) return;
		if (!kb) {
			if (e.key !== 'Enter' && e.key !== ' ') return;
			e.preventDefault();
			kb = { id: item.id };
			live = shown;
			announcement = L.pickedUp(nameOf(item), status(item));
			return;
		}
		const cur = find(live!, item.id);
		if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			const layout = live!;
			kb = null;
			live = null;
			const it = find(layout, item.id);
			commit(layout);
			announcement = L.dropped(nameOf(it), status(it));
		} else if (e.key === 'Escape') {
			e.preventDefault();
			e.stopPropagation();
			kb = null;
			live = null;
			announcement = L.cancelledStays(nameOf(item), status(find(base, item.id)));
		} else if (ARROWS[e.key]) {
			e.preventDefault();
			const [dx, dy] = ARROWS[e.key];
			const to = e.shiftKey && sizes ? cycleSize(sizes, cur.w, cur.h, dx + dy > 0 ? 1 : -1, eff - cur.x) : { w: cur.w + dx, h: cur.h + dy };
			const next = e.shiftKey ? resizeItem(live!, item.id, to.w, to.h, eff) : moveItem(live!, item.id, cur.x + dx, cur.y + dy, eff);
			const it = find(next, item.id);
			if (it.x === cur.x && it.y === cur.y && it.w === cur.w && it.h === cur.h) announcement = (e.shiftKey ? L.cannotResize : L.cannotMove)(status(it));
			else { live = next; announcement = (e.shiftKey ? L.keyResized : L.keyMoved)(status(it)); reveal(it); }
		}
	}
	function blur(e: FocusEvent) {
		if (!kb || e.currentTarget !== e.target) return;
		kb = null;
		live = null;
		announcement = L.moveCancelled;
	}

	const rootVars = () => ({ '--_cols': eff, '--_cw': fixed ? `calc(${eff} * ${colWidth}px + ${eff - 1} * var(--_gap))` : undefined, '--_colw': fixed ? `${colWidth}px` : undefined, '--_gap': gap == null ? 'var(--tr-gap)' : `${gap}px`, '--_rh': rowHeight == null ? 'calc(var(--tr-row-h) * 2)' : `${rowHeight}px`, height: `calc((var(--_rh) + var(--_gap)) * ${rows} - var(--_gap))` });
	const cell = (it: GridItem) => `left: calc((100% + var(--_gap)) / ${eff} * ${it.x}); top: calc((var(--_rh) + var(--_gap)) * ${it.y}); width: calc((100% + var(--_gap)) / ${eff} * ${it.w} - var(--_gap)); height: calc((var(--_rh) + var(--_gap)) * ${it.h} - var(--_gap));`;
	/** The dragged tile follows the pointer instead of snapping to its cell. */
	function style(it: GridItem) {
		if (drag?.id !== it.id) return cell(it);
		const { orig: o, dx, dy, stepX, stepY } = drag;
		return drag.mode === 'move'
			? `left: ${Math.max(0, o.x * stepX + dx)}px; top: ${Math.max(0, o.y * stepY + dy)}px; ${cell(o).replace(/left:[^;]*;|top:[^;]*;/g, '')}`
			: `${cell(o).replace(/width:[^;]*;|height:[^;]*;/g, '')} width: calc(${o.w * stepX + dx}px - var(--_gap)); height: calc(${o.h * stepY + dy}px - var(--_gap));`;
	}
	const placeholder = $derived(drag?.moved ? find(shown, drag.id) : kb ? find(shown, kb.id) : null);
</script>

<SsrStyle {uid} rules={{ '': rootVars(), ...Object.fromEntries(shown.map((it, i) => [` > .tile:nth-child(${i + 2})`, cell(it)])) }} />
<div
	{...rest} class={['glx', klass]} data-fixed={fixed} data-overflow={overflow} bind:this={host} role="group" aria-label={label ?? rest['aria-label'] ?? L.layout} aria-describedby="{uid}-hint"
>
<div
	bind:this={root} class="gl" data-sv={uid} {@attach cssvars(rootVars)}
	data-editable={editable} data-dragging={!!drag || !!kb} data-guides={guides} data-cols={eff} data-fixed={fixed} data-animate={animate}
>
	<div class="probe" bind:this={probe} aria-hidden="true"></div>
	{#each shown as item (item.id)}
		{@const picked = kb?.id === item.id}
		{@const active = drag?.id === item.id && drag.moved}
		<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
		<div
			class="tile" role="group" aria-label={nameOf(item)} aria-describedby={editable && !item.static ? `${uid}-hint` : undefined}
			tabindex={editable && !item.static ? 0 : undefined}
			data-id={item.id} data-static={item.static || undefined} data-picked={picked || undefined} data-active={active || undefined}
			data-x={item.x} data-y={item.y} data-w={item.w} data-h={item.h}
			{@attach csstext(() => style(item))}
			onpointerdown={(e) => down(e, item)} onkeydown={(e) => key(e, item)} onfocusout={blur}
		>
			<div class="body">{@render tile({ item })}</div>
			{#if editable && !item.static}<span class="rh" aria-hidden="true"></span>{/if}
		</div>
	{/each}
	{#if placeholder}
		<div class="ph" aria-hidden="true" {@attach csstext(() => cell(placeholder))}></div>
	{/if}
	<span id="{uid}-hint" class="tr-visually-hidden">{L.hint}</span>
	<div class="tr-visually-hidden" role="status" aria-live="polite" aria-atomic="true">{announcement}</div>
</div>
</div>

<style>
	.glx { width: 100%; min-width: 0; }
	.glx[data-fixed='true']:not([data-overflow='container']) { overflow-x: auto; overflow-y: hidden; }
	.gl { position: relative; width: 100%; }
	.gl[data-fixed='true'] { width: var(--_cw); flex: none; }
	.probe { position: absolute; left: 0; top: 0; width: var(--_gap); height: var(--_rh); visibility: hidden; pointer-events: none; }
	.tile { position: absolute; box-sizing: border-box; min-width: 0; min-height: 0; border-radius: var(--tr-radius-md); outline: none; }
	.gl[data-animate='true'] .tile {
		transition: left var(--tr-dur) var(--tr-ease), top var(--tr-dur) var(--tr-ease), width var(--tr-dur) var(--tr-ease), height var(--tr-dur) var(--tr-ease), box-shadow var(--tr-dur) var(--tr-ease);
	}
	.body { height: 100%; display: grid; min-width: 0; min-height: 0; }
	.body > :global(*) { min-width: 0; min-height: 0; }
	.gl[data-editable='true'] .tile:not([data-static]) { cursor: grab; touch-action: none; }
	.tile:focus-visible { box-shadow: var(--tr-focus-ring); }
	.tile[data-picked] { box-shadow: 0 0 0 2px var(--tr-primary), var(--tr-elevation-3); z-index: 3; }
	.tile[data-active], .gl[data-animate='true'] .tile[data-active] { z-index: 4; transition: none; box-shadow: var(--tr-elevation-4); cursor: grabbing; }
	.gl[data-dragging='true'] { user-select: none; }
	.gl[data-guides='edit'][data-editable='true'], .gl[data-guides='drag'][data-dragging='true'] {
		background-image: linear-gradient(to right, var(--_gc) 1px, transparent 1px), linear-gradient(to bottom, var(--_gc) 1px, transparent 1px);
		background-size: calc((100% + var(--_gap)) / var(--_cols)) calc(var(--_rh) + var(--_gap));
	}
	.gl[data-fixed='true'][data-guides='edit'][data-editable='true'], .gl[data-fixed='true'][data-guides='drag'][data-dragging='true'] {
		background-size: calc(var(--_colw) + var(--_gap)) calc(var(--_rh) + var(--_gap));
	}
	.gl { --_gc: color-mix(in srgb, var(--tr-on-surface) 14%, transparent); }
	.ph {
		position: absolute; box-sizing: border-box; border-radius: var(--tr-radius-md); z-index: 0; pointer-events: none;
		background: color-mix(in srgb, var(--tr-primary) 12%, transparent); border: 2px dashed var(--tr-primary);
	}
	.gl[data-animate='true'] .ph {
		transition: left var(--tr-dur) var(--tr-ease), top var(--tr-dur) var(--tr-ease), width var(--tr-dur) var(--tr-ease), height var(--tr-dur) var(--tr-ease);
	}
	.rh { position: absolute; right: 0; bottom: 0; width: 18px; height: 18px; cursor: nwse-resize; touch-action: none; opacity: 0; transition: opacity var(--tr-dur) var(--tr-ease); z-index: 2; }
	.rh::after { content: ''; position: absolute; right: 4px; bottom: 4px; width: 8px; height: 8px; border-right: 2px solid var(--tr-on-surface-variant); border-bottom: 2px solid var(--tr-on-surface-variant); border-radius: 0 0 3px 0; }
	.tile:hover > .rh, .tile:focus-visible > .rh, .tile[data-active] > .rh, .tile[data-picked] > .rh { opacity: 0.8; }
	@media (pointer: coarse) { .rh { opacity: 0.6; } }
	@media (prefers-reduced-motion: reduce) { .tile, .ph, .rh { transition: none; } }
</style>
