/**
 * Pure layout engine behind GridLayout: integer grid cells, collision resolution, vertical compaction,
 * size clamping and responsive column mapping. Nothing here touches the DOM and no function mutates its input.
 */

export type GridItem = {
	id: string;
	/** Column of the left edge (0-based). */
	x: number;
	/** Row of the top edge (0-based). */
	y: number;
	/** Width in columns. */
	w: number;
	/** Height in rows. */
	h: number;
	minW?: number;
	minH?: number;
	maxW?: number;
	maxH?: number;
	/** Never moved or resized, and other tiles flow around it. */
	static?: boolean;
};

const int = (n: number, fallback = 0) => (Number.isFinite(n) ? Math.round(n) : fallback);
const between = (n: number, lo: number, hi: number) => Math.min(Math.max(n, lo), Math.max(lo, hi));

/** Whether two items overlap (touching edges do not count). */
export function collides(a: GridItem, b: GridItem): boolean {
	return a.id !== b.id && a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/** Number of rows the layout occupies. */
export function bottom(items: GridItem[]): number {
	return items.reduce((m, i) => Math.max(m, i.y + i.h), 0);
}

/**
 * Clamp one item into `cols` columns: size within its min/max (and the grid), position inside the grid. `cols` may be `Infinity` (a canvas with
 * no right edge): then only `x >= 0`, `y >= 0` and the item's own min/max sizes apply.
 */
export function clampItem(item: GridItem, cols: number): GridItem {
	const c = cols === Infinity ? Infinity : Math.max(1, int(cols, 1));
	const minW = between(int(item.minW ?? 1, 1), 1, c);
	const maxW = between(int(item.maxW ?? c, c), minW, c);
	const minH = Math.max(1, int(item.minH ?? 1, 1));
	const maxH = Math.max(minH, int(item.maxH ?? Infinity, Infinity) || Infinity);
	const w = between(int(item.w, minW), minW, maxW);
	const h = between(int(item.h, minH), minH, maxH);
	return { ...item, w, h, x: between(int(item.x), 0, c - w), y: Math.max(0, int(item.y)) };
}

const byPosition = (a: GridItem, b: GridItem) => a.y - b.y || a.x - b.x;

/**
 * How a layout settles. `vertical`: tiles float up into free space (classic dashboard). `none`: tiles keep their `y`; a tile that would overlap is
 * pushed down just far enough (cascading to the tiles it then hits) and nothing is pulled up afterwards (a free-placement canvas).
 */
export type GridCompact = 'vertical' | 'none';

/**
 * Settle a layout. Static items and `anchorId` keep their cells; every other item is pushed down past
 * whatever it collides with, then pulled up as far as it can go (vertical compaction). The anchor itself
 * is not compacted, so a tile being dragged stays where it was put. When the anchor moved down (`fromY` is where
 * it started), a tile that was below that start and now collides with it hops above the anchor if there is
 * room, so a tile can be dragged down past its neighbours (a swap) instead of shoving them ahead of it.
 */
function settle(layout: GridItem[], anchorId?: string, fromY = Infinity, mode: GridCompact = 'vertical'): GridItem[] {
	const pull = mode !== 'none';
	const anchor = layout.find((i) => i.id === anchorId);
	const placed = layout.filter((i) => i.static || i.id === anchorId);
	const rest = layout.filter((i) => !(i.static || i.id === anchorId)).sort(byPosition);
	const hit = (it: GridItem) => placed.find((p) => collides(it, p));
	for (const it of rest) {
		const first = hit(it);
		if (pull && first && first === anchor && it.y >= fromY && anchor.y > fromY && anchor.y - it.h >= 0) {
			const y = it.y;
			it.y = anchor.y - it.h;
			if (hit(it)) it.y = y;
		}
		for (let c = hit(it); c; c = hit(it)) it.y = c.y + c.h;
		while (pull && it.y > 0) {
			it.y -= 1;
			if (hit(it)) { it.y += 1; break; }
		}
		placed.push(it);
	}
	return layout;
}

/** Clamp every item and compact the layout vertically (`mode` `none`: only push overlapping tiles down, never pull anything up). */
export function compact(items: GridItem[], cols: number, mode: GridCompact = 'vertical'): GridItem[] {
	return settle(items.map((i) => clampItem(i, cols)), undefined, Infinity, mode);
}

/** Fit a layout to a (possibly narrower) column count: clamp, resolve collisions, compact. */
export const fitToCols = compact;

function change(items: GridItem[], id: string, cols: number, mode: GridCompact, edit: (i: GridItem) => GridItem): GridItem[] {
	const layout = items.map((i) => clampItem(i, cols));
	const at = layout.findIndex((i) => i.id === id);
	if (at < 0 || layout[at].static) return settle(layout, undefined, Infinity, mode);
	const from = layout[at].y;
	const next = clampItem(edit(layout[at]), cols);
	if (layout.some((o) => o.static && collides(next, o))) return settle(layout, undefined, Infinity, mode); // a static tile is an obstacle, not something to push
	layout[at] = next;
	return settle(layout, id, from, mode);
}

/** Move an item to (x, y): clamped to the grid, colliding items are pushed down, the rest compact around it (unless `mode` is `none`). */
export function moveItem(items: GridItem[], id: string, x: number, y: number, cols: number, mode: GridCompact = 'vertical'): GridItem[] {
	return change(items, id, cols, mode, (i) => ({ ...i, x, y }));
}

/** Resize an item to w by h cells, within its min/max and the grid edge; colliding items are pushed down. */
export function resizeItem(items: GridItem[], id: string, w: number, h: number, cols: number, mode: GridCompact = 'vertical'): GridItem[] {
	return change(items, id, cols, mode, (i) => ({ ...i, w: Math.min(w, Math.max(1, cols - i.x)), h })); // grow towards the edge, never shift
}

/**
 * Columns for a container width. `breakpoints` maps a minimum width in px to a column count; the largest
 * key not above `width` wins, and a width below every key uses the smallest key. Without breakpoints it is `fallback`.
 */
export function colsFor(width: number, breakpoints: Record<number, number> | undefined, fallback: number): number {
	const keys = Object.keys(breakpoints ?? {}).map(Number).filter(Number.isFinite).sort((a, b) => a - b);
	if (!breakpoints || !keys.length) return fallback;
	const key = [...keys].reverse().find((k) => k <= width) ?? keys[0];
	return Math.max(1, int(breakpoints[key], fallback));
}

/** Whether two layouts place every item identically. */
export function sameLayout(a: GridItem[], b: GridItem[]): boolean {
	return a.length === b.length && a.every((i, n) => i.id === b[n].id && i.x === b[n].x && i.y === b[n].y && i.w === b[n].w && i.h === b[n].h);
}

/** A width and height in cells. */
export type Size = { w: number; h: number };

/** The sizes that fit in `room` columns; when none does, all of them. */
const fitting = (sizes: Size[], room: number) => {
	const fit = sizes.filter((s) => s.w <= room);
	return fit.length ? fit : sizes;
};

/** The allowed size closest to w by h (straight-line distance, the earlier one on a tie), preferring sizes that fit in `room` columns. */
export function nearestSize(sizes: Size[], w: number, h: number, room = Infinity): Size {
	let best = sizes[0];
	let bestD = Infinity;
	for (const s of fitting(sizes, room)) {
		const d = Math.hypot(s.w - w, s.h - h);
		if (d < bestD) { best = s; bestD = d; }
	}
	return best;
}

/** The allowed size after (`dir` 1) or before (`dir` -1) the one closest to w by h, wrapping around: resizing by cycling shapes. */
export function cycleSize(sizes: Size[], w: number, h: number, dir: 1 | -1, room = Infinity): Size {
	const list = fitting(sizes, room);
	const now = nearestSize(list, w, h);
	return list[(list.indexOf(now) + dir + list.length) % list.length];
}
