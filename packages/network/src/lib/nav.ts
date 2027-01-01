import { endId } from './geometry.js';
import type { Id, NetworkLink, Point, Rect, Viewport } from './types.js';

/**
 * The links at each entity, in document order, built in one pass (linear in the number of links, whatever an entity's degree). A link is
 * kept when `shown(link.id)` and both ends pass `endShown`; a self-loop is listed once.
 */
export function linksByEnd(links: readonly (NetworkLink | null | undefined)[], shown: (id: Id) => boolean, endShown: (id: Id) => boolean): Map<Id, NetworkLink[]> {
	const out = new Map<Id, NetworkLink[]>();
	const add = (id: Id, l: NetworkLink) => {
		const list = out.get(id);
		if (list) list.push(l);
		else out.set(id, [l]);
	};
	for (const l of links) {
		if (!l || !shown(l.id)) continue;
		const f = endId(l.from);
		const t = endId(l.to);
		if (!endShown(f) || !endShown(t)) continue;
		add(f, l);
		if (t !== f) add(t, l);
	}
	return out;
}

export type Direction = 'left' | 'right' | 'up' | 'down';

const VEC: Record<Direction, Point> = { left: { x: -1, y: 0 }, right: { x: 1, y: 0 }, up: { x: 0, y: -1 }, down: { x: 0, y: 1 } };

/**
 * Spatial keyboard navigation: the candidate ahead of `from` in a direction with the best score (distance along the direction plus twice the
 * sideways offset, so a slightly farther item straight ahead beats a near one far off to the side). Null when nothing lies that way.
 */
export function nearestInDirection(from: Point, dir: Direction, candidates: Iterable<{ id: Id; at: Point }>): Id | null {
	const v = VEC[dir];
	let best: Id | null = null;
	let score = Infinity;
	for (const c of candidates) {
		const dx = c.at.x - from.x;
		const dy = c.at.y - from.y;
		const along = dx * v.x + dy * v.y;
		if (along <= 0.5) continue;
		const s = along + 2 * Math.abs(dx * v.y - dy * v.x);
		if (s < score) [best, score] = [c.id, s];
	}
	return best;
}

export const MIN_ZOOM = 0.02;
export const MAX_ZOOM = 8;
export const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number.isFinite(z) && z > 0 ? z : 1));

/** The view after zooming to `zoom` while keeping the chart point `around` at the same place on screen. */
export function zoomAround(v: Viewport, zoom: number, around: Point): Viewport {
	const z = clampZoom(zoom);
	return { x: around.x - (around.x - v.x) * (v.zoom / z), y: around.y - (around.y - v.y) * (v.zoom / z), zoom: z };
}

/** The view that shows `r` in a `width` × `height` canvas with `padding` px around it (never zoomed in past 1.5). */
export function fitView(r: Rect, width: number, height: number, padding: number): Viewport {
	const zoom = clampZoom(Math.min((width - 2 * padding) / Math.max(r.width, 1), (height - 2 * padding) / Math.max(r.height, 1), 1.5));
	return { x: r.x + r.width / 2 - width / 2 / zoom, y: r.y + r.height / 2 - height / 2 / zoom, zoom };
}

/** The view moved just enough to bring `r` inside the canvas, `margin` px in from the edges. */
export function revealView(v: Viewport, r: Rect, width: number, height: number, margin: number): Viewport {
	const m = margin / v.zoom;
	const w = width / v.zoom;
	const h = height / v.zoom;
	const shift = (start: number, size: number, lo: number, len: number) => (lo - m < start ? lo - m : lo + len + m > start + size ? Math.min(lo - m, lo + len + m - size) : start);
	return { x: shift(v.x, w, r.x, r.width), y: shift(v.y, h, r.y, r.height), zoom: v.zoom };
}

/** Rounds to the nearest multiple of `size`. */
export const snap = (v: number, size: number) => Math.round(v / size) * size;
