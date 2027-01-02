import type { Id, Rect } from './types.js';

/** Cell size of the finest level, in chart units; each level up is 4× wider. */
const BASE = 256;
const LEVELS = 8;
/** Cell coordinates are packed into one number per level (±2^20 cells is far beyond any chart). */
const SPAN = 1 << 21;
const OFF = 1 << 20;

/** `tag`: a number the owner keeps with the item (its paint order), handed back by `each`. */
type Entry = { id: Id; rect: Rect; level: number; keys: number[]; stamp: number; tag: number };

/**
 * A multi-level grid ("loose grid") over chart space, for culling and hit testing. Every item goes into the finest level whose cells are at
 * least as large as the item, so it touches at most 2×2 cells there: a long link lands in a coarse level instead of thousands of fine cells.
 * A query walks the cells it overlaps on every level that holds items (or, when it covers everything, every item), visiting each item once.
 * Updating one item (a dragged entity) costs a few map operations.
 */
export class SpatialIndex {
	private levels: Map<number, Entry[]>[] = Array.from({ length: LEVELS }, () => new Map());
	private counts = new Array<number>(LEVELS).fill(0);
	private items = new Map<Id, Entry>();
	private stamp = 0;
	/** A box around every item ever added (it grows, never shrinks: a query that contains it contains everything). */
	private ext = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };

	get size() {
		return this.items.size;
	}

	/** Adds an item or moves it to a new rectangle, with the number it carries (see `retag`). */
	set(id: Id, rect: Rect, tag = -1) {
		this.delete(id);
		const size = Math.max(rect.width, rect.height);
		let level = 0;
		while (level < LEVELS - 1 && BASE * 4 ** level < size) level++;
		const keys = cellKeys(rect, BASE * 4 ** level);
		const e: Entry = { id, rect, level, keys, stamp: 0, tag };
		const cells = this.levels[level];
		for (const k of keys) {
			const list = cells.get(k);
			if (list) list.push(e);
			else cells.set(k, [e]);
		}
		this.counts[level]++;
		this.items.set(id, e);
		const x = this.ext;
		x.x0 = Math.min(x.x0, rect.x);
		x.y0 = Math.min(x.y0, rect.y);
		x.x1 = Math.max(x.x1, rect.x + rect.width);
		x.y1 = Math.max(x.y1, rect.y + rect.height);
	}

	delete(id: Id) {
		const e = this.items.get(id);
		if (!e) return;
		const cells = this.levels[e.level];
		for (const k of e.keys) {
			const list = cells.get(k)!;
			list.splice(list.indexOf(e), 1);
			if (!list.length) cells.delete(k);
		}
		this.counts[e.level]--;
		this.items.delete(id);
	}

	clear() {
		for (const l of this.levels) l.clear();
		this.counts.fill(0);
		this.items.clear();
		this.ext = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
	}

	/** Changes the number an item carries (nothing for an unknown id). */
	retag(id: Id, tag: number) {
		const e = this.items.get(id);
		if (e) e.tag = tag;
	}

	rect(id: Id): Rect | undefined {
		return this.items.get(id)?.rect;
	}

	/** Calls `visit` once for every item whose rectangle intersects `r`, with the number it carries. */
	each(r: Rect, visit: (id: Id, tag: number) => void) {
		const x = this.ext;
		if (r.x <= x.x0 && r.y <= x.y0 && r.x + r.width >= x.x1 && r.y + r.height >= x.y1) {
			for (const e of this.items.values()) visit(e.id, e.tag);
			return;
		}
		const stamp = ++this.stamp;
		const rx0 = r.x;
		const ry0 = r.y;
		const rx1 = r.x + r.width;
		const ry1 = r.y + r.height;
		// every item once (the stamp), when its rectangle intersects r; no allocation (this runs for every frame's culling)
		const scan = (list: Entry[]) => {
			for (let i = 0; i < list.length; i++) {
				const e = list[i];
				if (e.stamp === stamp) continue;
				e.stamp = stamp;
				const b = e.rect;
				if (b.x <= rx1 && rx0 <= b.x + b.width && b.y <= ry1 && ry0 <= b.y + b.height) visit(e.id, e.tag);
			}
		};
		for (let level = 0; level < LEVELS; level++) {
			if (!this.counts[level]) continue;
			const cells = this.levels[level];
			const cell = BASE * 4 ** level;
			const x0 = Math.floor(rx0 / cell);
			const y0 = Math.floor(ry0 / cell);
			const x1 = Math.floor(rx1 / cell);
			const y1 = Math.floor(ry1 / cell);
			// more cells to visit than there are cells holding anything: walk the occupied cells instead
			if ((x1 - x0 + 1) * (y1 - y0 + 1) > cells.size) {
				for (const [k, list] of cells) {
					const cx = Math.floor(k / SPAN) - OFF;
					const cy = (k % SPAN) - OFF;
					if (cx >= x0 && cx <= x1 && cy >= y0 && cy <= y1) scan(list);
				}
			} else
				for (let cx = x0; cx <= x1; cx++)
					for (let cy = y0; cy <= y1; cy++) {
						const list = cells.get(key(cx, cy));
						if (list) scan(list);
					}
		}
	}

	/** Ids whose rectangle intersects `r`. */
	query(r: Rect): Set<Id> {
		const out = new Set<Id>();
		this.each(r, (id) => out.add(id));
		return out;
	}
}

export const intersects = (a: Rect, b: Rect) => a.x <= b.x + b.width && b.x <= a.x + a.width && a.y <= b.y + b.height && b.y <= a.y + a.height;
export const contains = (outer: Rect, p: { x: number; y: number }) => p.x >= outer.x && p.x <= outer.x + outer.width && p.y >= outer.y && p.y <= outer.y + outer.height;

function cellRange(r: Rect, cell: number): [number, number, number, number] {
	return [Math.floor(r.x / cell), Math.floor(r.y / cell), Math.floor((r.x + r.width) / cell), Math.floor((r.y + r.height) / cell)];
}

const key = (cx: number, cy: number) => (cx + OFF) * SPAN + (cy + OFF);

function rangeKeys(x0: number, y0: number, x1: number, y1: number): number[] {
	const out: number[] = [];
	for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) out.push(key(cx, cy));
	return out;
}

function cellKeys(r: Rect, cell: number): number[] {
	const [x0, y0, x1, y1] = cellRange(r, cell);
	return rangeKeys(x0, y0, x1, y1);
}
