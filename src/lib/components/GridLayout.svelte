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
		/** Announcement for an arrow key that resizes a picked-up tile (Shift plus arrow, or Alt plus arrow in pitch mode). */
		keyResized: (status: string) => string;
		/** Announcement when a picked-up tile cannot move any further. */
		cannotMove: (status: string) => string;
		/** Announcement when a picked-up tile cannot resize any further. */
		cannotResize: (status: string) => string;
		/** Keyboard help in pitch mode (`pitch`), read with every tile: arrows move one cell, Shift moves further, Alt resizes. */
		pitchHint: string;
		/** A tile's place and size in pitch mode, in cells; columns and rows are 1-based. */
		pitchStatus: (column: number, row: number, width: number, height: number) => string;
		/** Announcement after a keyboard pick-up in pitch mode; `step` is the Shift step in cells (`keyStep`). */
		pitchPickedUp: (name: string, status: string, step: number) => string;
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
		cannotResize: (status) => `Cannot resize further. ${status}`,
		pitchHint: 'Press Enter or Space to pick up a tile. Arrow keys move it one cell, Shift plus arrow keys move it further, Alt plus arrow keys resize it, Enter drops it and Escape cancels.',
		pitchStatus: (column, row, width, height) => `column ${column}, row ${row}, ${width} ${width === 1 ? 'cell' : 'cells'} wide, ${height} ${height === 1 ? 'cell' : 'cells'} tall.`,
		pitchPickedUp: (name, status, step) => `Picked up ${name}. ${status} Arrow keys move one cell, Shift plus arrow keys move ${step} cells, Alt plus arrow keys resize, Enter drops, Escape cancels.`
	};
</script>

<script lang="ts">
	import { tick, type Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { startDrag } from '../drag.js';
	import { cssvars, csstext } from '../cssvars.js';
	import SsrStyle from './SsrStyle.svelte';
	import { useLabels } from '../labels.js';
	import { consumeEscape } from '../popover.js';
	import { compact as settleLayout, moveItem, resizeItem, colsFor, sameLayout, bottom, nearestSize, cycleSize, type GridItem, type GridCompact, type Size } from '../grid-layout.js';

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
		pitch,
		stackBelow = 768,
		compact,
		keyStep = 4,
		visibleCols = $bindable(),
		oncolschange,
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
		/**
		 * Pitch mode: a fixed-cell canvas. Every cell is `pitch` px wide and tall with no gap (inset your own gutter inside the tile), and a tile's box is exactly
		 * `x * pitch`, `y * pitch`, `w * pitch`, `h * pitch` px whatever the window size. The visible column count is `floor(container width / pitch)` (`data-cols`,
		 * `visibleCols`, `oncolschange`); tiles are never clamped to it, and anything past the right edge scrolls sideways (see `overflow`). The canvas is at least as tall
		 * as the scroll area and keeps a few free rows below the lowest tile; while editable it also keeps `max(4, keyStep)` free columns right of the right-most tile,
		 * and grows during a drag or resize, which auto-scrolls near every edge of the scroll area. `cols`, `colWidth`, `gap`, `rowHeight` and `breakpoints` are ignored, and `compact` defaults to `none`.
		 * Arrow keys move a picked-up tile one cell, Shift plus arrow keys move it `keyStep` cells, Alt plus arrow keys resize it (Alt plus Shift by `keyStep`).
		 * Below `stackBelow` px the grid shows the usual one-column stacked layout instead (read-only, so the canvas layout is never rewritten).
		 */
		pitch?: number;
		/** Pitch mode applies when the container is at least this many px wide; below it tiles stack full width in one column, in (y, x) order, each `h * pitch` px tall with no gap. */
		stackBelow?: number;
		/**
		 * How the layout settles. `vertical` (default, but `none` in pitch mode): tiles float up into free space. `none`: tiles keep their row; a move or resize that
		 * overlaps another tile pushes that tile down just far enough (cascading to the tiles it then hits) and nothing is pulled up afterwards, so empty rows stay empty.
		 */
		compact?: GridCompact;
		/** Pitch mode: cells moved by Shift plus an arrow key, and resized by Alt plus Shift plus an arrow key. */
		keyStep?: number;
		/** Pitch mode, read-only: the number of whole columns that fit in the container (`floor(width / pitch)`). Bind it to show how much canvas is on screen. */
		visibleCols?: number;
		/** Pitch mode: called with the visible column count when it changes (and once when it is first measured). */
		oncolschange?: (cols: number) => void;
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
	/** Scroll area height in px (pitch mode), so the canvas fills the visible area. */
	let areaH = $state(0);
	const pitchSet = $derived(pitch != null && pitch > 0);
	/** Pitch mode proper: the container is wide enough; below `stackBelow` a pitch grid stacks in one column. */
	const pitched = $derived(pitchSet && width >= stackBelow);
	const stacked = $derived(pitchSet && !pitched);
	/** Cell size in px; only read in pitch mode (or stacked), where `pitch` is set. */
	const P = $derived(pitch as number);
	const vcols = $derived(Math.max(1, Math.floor(width / P)));
	/** Columns the layout engine works with: unbounded in pitch mode (no clamping), one when stacked. */
	const eff = $derived(pitched ? Infinity : stacked ? 1 : Math.max(1, breakpoints ? colsFor(width, breakpoints, cols) : cols));
	/** The fixed canvas is on only while the breakpoint yields the full column count (always in pitch mode). */
	const fixed = $derived(pitched || (!pitchSet && colWidth != null && colWidth > 0 && (!breakpoints || eff === cols)));
	const mode = $derived<GridCompact>(stacked ? 'vertical' : compact ?? (pitchSet ? 'none' : 'vertical'));
	const canEdit = $derived(editable && !stacked);

	/** Preview layout while a pointer drag or a keyboard pick-up is in flight. */
	let live = $state<GridItem[] | null>(null);
	const base = $derived(settleLayout(items, eff, mode));
	const shown = $derived(live ?? base);
	/** Free rows kept below the lowest tile in pitch mode, so there is room to drop a tile under it. */
	const FREE = 4;
	const step = $derived(Math.max(1, Math.round(keyStep)));
	const rows = $derived(pitched ? Math.max(bottom(shown) + FREE, minRows, Math.floor(areaH / P)) : Math.max(bottom(shown), minRows));
	const right = (layout: GridItem[]) => layout.reduce((m, i) => Math.max(m, i.x + i.w), 0);
	/**
	 * Canvas columns in pitch mode: the visible ones, or more when a tile reaches past them. While editable the canvas keeps free columns right of the right-most tile
	 * (like the free rows below), so a tile can be widened or dragged into new columns; during a drag, resize or keyboard move it follows the preview, so it grows as a
	 * tile nears the edge (and edge auto-scroll keeps going), and never shrinks under the committed layout until the drop.
	 */
	const canvasCols = $derived(canEdit ? Math.max(vcols, Math.max(right(base), live ? right(live) : 0) + Math.max(FREE, step)) : Math.max(vcols, right(shown)));
	$effect(() => {
		if (!pitchSet || !width) return;
		const n = vcols;
		if (visibleCols === n) return;
		visibleCols = n;
		oncolschange?.(n);
	});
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
	$effect(() => {
		// pitch mode: the canvas is at least as tall as the scroll area it sits in (the nearest vertically scrolling ancestor, or the window)
		if (!pitched) return;
		const sc = findVScroller();
		if (isDoc(sc)) {
			const on = () => (areaH = window.innerHeight);
			on();
			window.addEventListener('resize', on);
			return () => window.removeEventListener('resize', on);
		}
		const ro = new ResizeObserver(() => (areaH = sc.clientHeight));
		areaH = sc.clientHeight;
		ro.observe(sc);
		return () => ro.disconnect();
	});

	function commit(layout: GridItem[]) {
		const next = settleLayout(layout, eff, mode);
		if (sameLayout(next, base) && sameLayout(next, items)) return false;
		items = next;
		onchange?.(next);
		return true;
	}

	const find = (layout: GridItem[], id: string) => layout.find((i) => i.id === id)!;

	// ───────────── pointer
	const docScroller = () => (document.scrollingElement ?? document.documentElement) as HTMLElement;
	/**
	 * The element that scrolls the grid sideways: the wrapper, or in `container` mode the nearest horizontally scrollable ancestor (the document when none is).
	 * A pitch canvas can grow during a drag, so there any ancestor that would scroll sideways counts, even while the canvas still fits it.
	 */
	function findScroller(): HTMLElement {
		if (overflow !== 'container') return host;
		for (let el = host.parentElement; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
			if (/auto|scroll|overlay/.test(getComputedStyle(el).overflowX) && (pitched || el.scrollWidth > el.clientWidth)) return el;
		}
		return docScroller();
	}
	const isDoc = (sc: HTMLElement) => sc === document.scrollingElement || sc === document.documentElement;
	/** Pitch mode: the element that scrolls the canvas vertically, the nearest ancestor that can scroll up and down (the document when none can). */
	function findVScroller(): HTMLElement {
		for (let el = host.parentElement; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
			if (/auto|scroll|overlay/.test(getComputedStyle(el).overflowY)) return el;
		}
		return docScroller();
	}
	/** The visible extent of a scroller (the viewport for the document). */
	function extent(sc: HTMLElement) {
		if (isDoc(sc)) return { left: 0, right: sc.clientWidth, top: 0, bottom: sc.clientHeight };
		const r = sc.getBoundingClientRect();
		return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
	}
	let scroller: HTMLElement | undefined;
	let vscroller: HTMLElement | undefined;
	/** Scroll just enough to bring a (keyboard-moved) tile's columns (and, in pitch mode, rows) into view; the tile is placed by CSS, so its cell is computed, not measured. */
	function reveal(it: GridItem) {
		if (!fixed) return;
		const sc = findScroller();
		const { stepX, stepY } = measure();
		const rr = root.getBoundingClientRect();
		const left = rr.left + it.x * stepX, right = rr.left + (it.x + it.w) * stepX - (pitched ? 0 : stepX - colWidth!);
		const e = extent(sc);
		if (left < e.left) sc.scrollLeft -= e.left - left;
		else if (right > e.right) sc.scrollLeft += right - e.right;
		if (!pitched) return;
		const vs = findVScroller();
		const v = extent(vs);
		const top = rr.top + it.y * stepY, bot = rr.top + (it.y + it.h) * stepY;
		if (top < v.top) vs.scrollTop -= v.top - top;
		else if (bot > v.bottom) vs.scrollTop += Math.min(bot - v.bottom, top - v.top);
	}
	type Drag = { id: string; mode: 'move' | 'resize'; x0: number; y0: number; sl0: number; st0: number; dx: number; dy: number; stepX: number; stepY: number; orig: GridItem; moved: boolean };
	let drag = $state<Drag | null>(null);

	function measure() {
		if (pitched) return { stepX: P, stepY: P };
		const g = probe.getBoundingClientRect().width;
		const rh = probe.getBoundingClientRect().height;
		const colW = fixed ? colWidth! : (root.clientWidth - g * (eff - 1)) / eff;
		return { stepX: colW + g, stepY: rh + g };
	}

	const INTERACTIVE = 'button, a[href], input, select, textarea, [contenteditable="true"], [role="button"], [data-no-drag]';
	function down(e: PointerEvent, item: GridItem) {
		if (!canEdit || item.static || kb) return;
		const t = e.target as Element;
		const resize = !!t.closest('.rh');
		const el = e.currentTarget as HTMLElement;
		if (!resize) {
			const grip = handle ? t.closest(handle) : null;
			if (handle && (!grip || !el.contains(grip))) return;
			// a control inside the tile, the handle included, keeps its press (#314); a handle that is itself a button is still the grip
			const control = t.closest(INTERACTIVE);
			if (control && control !== el && control !== grip && el.contains(control)) return;
		}
		// the pointer is captured only once it travels (#326): a click or double-click inside the tile still reaches its content
		stopDrag = startDrag(e, { move, end: up, cursor: resize ? 'nwse-resize' : 'grabbing', threshold: 3 });
		if (!stopDrag) return;
		scroller = findScroller();
		vscroller = pitched ? findVScroller() : undefined;
		const { stepX, stepY } = measure();
		drag = { id: item.id, mode: resize ? 'resize' : 'move', x0: e.clientX, y0: e.clientY, sl0: scroller.scrollLeft, st0: vscroller?.scrollTop ?? 0, dx: 0, dy: 0, stepX, stepY, orig: find(shown, item.id), moved: false };
		live = shown;
		e.preventDefault();
		el.focus({ preventScroll: true });
	}
	/** With a `handle`, only the handle shows the grab cursor (#326): the tile is marked while the pointer is over a grip that is not a control. */
	function grip(e: PointerEvent) {
		if (!handle) return;
		const el = e.currentTarget as HTMLElement, t = e.target as Element;
		const g = t.closest(handle), control = t.closest(INTERACTIVE);
		el.toggleAttribute('data-grip', !!g && el.contains(g) && !(control && control !== el && control !== g && el.contains(control)));
	}
	let stopDrag: (() => void) | undefined;
	$effect(() => () => stopDrag?.());
	// ───────────── auto-scroll: holding a dragged tile near the left or right edge of the scroll area scrolls it (in pitch mode also near the top or bottom edge)
	const EDGE = 48, MAX_SPEED = 24;
	let lastEv: PointerEvent | undefined;
	let raf = 0;
	function speed(p: number, lo: number, hi: number) {
		if (p < lo + EDGE) return -Math.min(1, (lo + EDGE - p) / EDGE) * MAX_SPEED;
		if (p > hi - EDGE) return Math.min(1, (p - (hi - EDGE)) / EDGE) * MAX_SPEED;
		return 0;
	}
	function edgeSpeed(x: number) {
		const r = extent(scroller!);
		return speed(x, r.left, r.right);
	}
	function edgeSpeedY(y: number) {
		if (!vscroller) return 0;
		const r = extent(vscroller);
		return speed(y, r.top, r.bottom);
	}
	function autoScroll() {
		raf = 0;
		if (!drag || !lastEv) return;
		const v = edgeSpeed(lastEv.clientX), vy = edgeSpeedY(lastEv.clientY);
		const sc = scroller!, vs = vscroller;
		const before = sc.scrollLeft, beforeY = vs?.scrollTop ?? 0;
		if (v) sc.scrollLeft += v;
		if (vy) vs!.scrollTop += vy;
		const scrolled = sc.scrollLeft !== before || (vs?.scrollTop ?? 0) !== beforeY;
		if (scrolled) move(lastEv);
		if (!raf && scrolled) raf = requestAnimationFrame(autoScroll);
	}
	function stopAutoScroll() { cancelAnimationFrame(raf); raf = 0; lastEv = undefined; }
	$effect(() => stopAutoScroll);

	function move(e: PointerEvent) {
		if (!drag) return;
		const d = drag;
		lastEv = e;
		// the scroll offset moved since the press counts as pointer travel, so a tile follows the pointer through the scrolled content
		d.dx = e.clientX - d.x0 + scroller!.scrollLeft - d.sl0;
		d.dy = e.clientY - d.y0 + (vscroller ? vscroller.scrollTop - d.st0 : 0);
		if (!d.moved && Math.hypot(d.dx, d.dy) < 3) return;
		d.moved = true;
		const gx = Math.round(d.dx / d.stepX), gy = Math.round(d.dy / d.stepY);
		const o = d.orig;
		const to = d.mode === 'resize' && sizes ? nearestSize(sizes, o.w + gx, o.h + gy, eff - o.x) : { w: o.w + gx, h: o.h + gy };
		const next = d.mode === 'move' ? moveItem(base, d.id, o.x + gx, o.y + gy, eff, mode) : resizeItem(base, d.id, to.w, to.h, eff, mode);
		if (!sameLayout(next, live!)) live = next;
		// a pitch canvas may only overflow once the preview above has grown it, so there the edge alone starts the auto-scroll (a frame that cannot scroll stops it)
		if (!raf && (((pitched || scroller!.scrollWidth > scroller!.clientWidth) && edgeSpeed(e.clientX)) || edgeSpeedY(e.clientY))) raf = requestAnimationFrame(autoScroll);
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
	const status = (it: GridItem) => (pitched ? L.pitchStatus : L.status)(it.x + 1, it.y + 1, it.w, it.h);

	function key(e: KeyboardEvent, item: GridItem) {
		if (drag && e.key === 'Escape') { consumeEscape(e); stopDrag?.(); stopDrag = undefined; stopAutoScroll(); drag = null; live = null; announcement = L.cancelled; return; }
		if (!canEdit || item.static || e.target !== e.currentTarget || drag) return;
		if (!kb) {
			if (e.key !== 'Enter' && e.key !== ' ') return;
			e.preventDefault();
			kb = { id: item.id };
			live = shown;
			announcement = pitched ? L.pitchPickedUp(nameOf(item), status(item), step) : L.pickedUp(nameOf(item), status(item));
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
			// classic: arrows move one cell, Shift plus arrows resize. Pitch mode: arrows move one cell, Shift moves `keyStep`, Alt resizes (Alt plus Shift by `keyStep`)
			const n = pitched && e.shiftKey ? step : 1;
			const [dx, dy] = ARROWS[e.key].map((v) => v * n);
			const sizing = pitched ? e.altKey : e.shiftKey;
			const to = sizing && sizes ? cycleSize(sizes, cur.w, cur.h, dx + dy > 0 ? 1 : -1, eff - cur.x) : { w: cur.w + dx, h: cur.h + dy };
			const next = sizing ? resizeItem(live!, item.id, to.w, to.h, eff, mode) : moveItem(live!, item.id, cur.x + dx, cur.y + dy, eff, mode);
			const it = find(next, item.id);
			if (it.x === cur.x && it.y === cur.y && it.w === cur.w && it.h === cur.h) announcement = (sizing ? L.cannotResize : L.cannotMove)(status(it));
			else {
				live = next;
				announcement = (sizing ? L.keyResized : L.keyMoved)(status(it));
				// a pitch canvas grows with the tile, so scroll once the wider or taller canvas is on screen
				if (pitched) tick().then(() => reveal(it));
				else reveal(it);
			}
		}
	}
	function blur(e: FocusEvent) {
		if (!kb || e.currentTarget !== e.target) return;
		kb = null;
		live = null;
		announcement = L.moveCancelled;
	}

	const rootVars = (): Record<string, string | number | undefined> => pitched
		? { '--_cols': canvasCols, '--_cw': `${canvasCols * P}px`, '--_colw': `${P}px`, '--_gap': '0px', '--_rh': `${P}px`, height: `${rows * P}px` }
		: { '--_cols': eff, '--_cw': fixed ? `calc(${eff} * ${colWidth}px + ${eff - 1} * var(--_gap))` : undefined, '--_colw': fixed ? `${colWidth}px` : undefined, '--_gap': stacked ? '0px' : gap == null ? 'var(--tr-gap)' : `${gap}px`, '--_rh': stacked ? `${P}px` : rowHeight == null ? 'calc(var(--tr-row-h) * 2)' : `${rowHeight}px`, height: `calc((var(--_rh) + var(--_gap)) * ${rows} - var(--_gap))` };
	const cell = (it: GridItem) => pitched ? `left: ${it.x * P}px; top: ${it.y * P}px; width: ${it.w * P}px; height: ${it.h * P}px;` : `left: calc((100% + var(--_gap)) / ${eff} * ${it.x}); top: calc((var(--_rh) + var(--_gap)) * ${it.y}); width: calc((100% + var(--_gap)) / ${eff} * ${it.w} - var(--_gap)); height: calc((var(--_rh) + var(--_gap)) * ${it.h} - var(--_gap));`;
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
	data-editable={canEdit} data-handle={handle ? true : undefined} data-dragging={!!drag || !!kb} data-guides={guides} data-cols={pitched ? vcols : eff} data-fixed={fixed} data-pitch={pitched || undefined} data-animate={animate}
>
	<div class="probe" bind:this={probe} aria-hidden="true"></div>
	{#each shown as item (item.id)}
		{const picked = $derived(kb?.id === item.id)}
		{const active = $derived(drag?.id === item.id && drag.moved)}
		<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
		<div
			class="tile" role="group" aria-label={nameOf(item)} aria-describedby={canEdit && !item.static ? `${uid}-hint` : undefined}
			tabindex={canEdit && !item.static ? 0 : undefined}
			data-id={item.id} data-static={item.static || undefined} data-picked={picked || undefined} data-active={active || undefined}
			data-x={item.x} data-y={item.y} data-w={item.w} data-h={item.h}
			{@attach csstext(() => style(item))}
			onpointerdown={(e) => down(e, item)} onpointerover={grip} onkeydown={(e) => key(e, item)} onfocusout={blur}
		>
			<div class="body">{@render tile({ item })}</div>
			{#if canEdit && !item.static}<span class="rh" aria-hidden="true"></span>{/if}
		</div>
	{/each}
	{#if placeholder}
		<div class="ph" aria-hidden="true" {@attach csstext(() => cell(placeholder))}></div>
	{/if}
	<span id="{uid}-hint" class="tr-visually-hidden">{pitched ? L.pitchHint : L.hint}</span>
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
		transition: left var(--tr-dur-move) var(--tr-ease), top var(--tr-dur-move) var(--tr-ease), width var(--tr-dur-move) var(--tr-ease), height var(--tr-dur-move) var(--tr-ease), box-shadow var(--tr-dur) var(--tr-ease);
	}
	.body { height: 100%; display: grid; min-width: 0; min-height: 0; }
	.body > :global(*) { min-width: 0; min-height: 0; }
	.gl[data-editable='true'] .tile:not([data-static]) { cursor: grab; touch-action: none; }
	.gl[data-editable='true'][data-handle] .tile:not([data-static]) { cursor: auto; }
	.gl[data-editable='true'][data-handle] .tile:global([data-grip]):not([data-static]) { cursor: grab; }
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
	/* pitch mode: a lattice of pitch-px cells (no gap) */
	.gl[data-pitch][data-guides='edit'][data-editable='true'], .gl[data-pitch][data-guides='drag'][data-dragging='true'] { background-size: var(--_rh) var(--_rh); }
	.gl { --_gc: color-mix(in srgb, var(--tr-on-surface) 14%, transparent); }
	.ph {
		position: absolute; box-sizing: border-box; border-radius: var(--tr-radius-md); z-index: 0; pointer-events: none;
		background: color-mix(in srgb, var(--tr-primary) 12%, transparent); border: 2px dashed var(--tr-primary);
	}
	.gl[data-animate='true'] .ph {
		transition: left var(--tr-dur-move) var(--tr-ease), top var(--tr-dur-move) var(--tr-ease), width var(--tr-dur-move) var(--tr-ease), height var(--tr-dur-move) var(--tr-ease);
	}
	.rh { position: absolute; right: 0; bottom: 0; width: 18px; height: 18px; cursor: nwse-resize; touch-action: none; opacity: 0; transition: opacity var(--tr-dur) var(--tr-ease); z-index: 2; }
	.rh::after { content: ''; position: absolute; right: 4px; bottom: 4px; width: 8px; height: 8px; border-right: 2px solid var(--tr-on-surface-variant); border-bottom: 2px solid var(--tr-on-surface-variant); border-radius: 0 0 3px 0; }
	.tile:hover > .rh, .tile:focus-visible > .rh, .tile[data-active] > .rh, .tile[data-picked] > .rh { opacity: 0.8; }
	@media (pointer: coarse) { .rh { opacity: 0.6; } }
</style>
