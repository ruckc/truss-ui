/**
 * Pure geometry for the Tour connectors: which card edge a link leaves from, where on that edge, how a curve enters its
 * target, and the ordering that keeps the links from crossing. No DOM access, so it can be unit-tested on its own.
 */

export type Rect = { x: number; y: number; w: number; h: number };
export type Point = { x: number; y: number };
export type Side = 'top' | 'bottom' | 'left' | 'right';

/** A connector between a card edge and a target. `d` is a cubic Bézier path; the rest describe the same link as a line. */
export type Link = {
	/** Edge of the card the link leaves from. */
	side: Side;
	/** Side of the target the link enters. */
	enter: Side;
	/** Start (on the card edge) and end (on the target edge). */
	x1: number;
	y1: number;
	x2: number;
	y2: number;
	/** `M x y C x y, x y, x y`: leaves the card and enters the target perpendicular to their edges. */
	d: string;
	/** The four Bézier points: start, two control points, end. */
	pts: [Point, Point, Point, Point];
};

const NORMAL: Record<Side, Point> = { top: { x: 0, y: -1 }, bottom: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

/** The smallest rectangle that contains every rect, or `null` for an empty list. */
export function unionRect(rects: Rect[]): Rect | null {
	if (!rects.length) return null;
	const x = Math.min(...rects.map((r) => r.x)), y = Math.min(...rects.map((r) => r.y));
	const x2 = Math.max(...rects.map((r) => r.x + r.w)), y2 = Math.max(...rects.map((r) => r.y + r.h));
	return { x, y, w: x2 - x, h: y2 - y };
}

/** Whether two rects share any area. */
export const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * The edge of `card` that is nearest `target`: the side with the smallest positive gap between them. When the two overlap
 * on both axes (no gap anywhere) it is the left or right edge, whichever is on the target's side of the card's centre.
 */
export function leaveSide(card: Rect, t: Rect): Side {
	const gaps: [Side, number][] = [
		['left', card.x - (t.x + t.w)],
		['right', t.x - (card.x + card.w)],
		['top', card.y - (t.y + t.h)],
		['bottom', t.y - (card.y + card.h)]
	];
	const apart = gaps.filter(([, g]) => g >= 0).sort((a, b) => a[1] - b[1]);
	if (apart.length) return apart[0][0];
	return t.x + t.w / 2 < card.x + card.w / 2 ? 'left' : 'right';
}

/** The side of `t` that faces `from`. */
export function facingSide(t: Rect, from: Point): Side {
	const dx = (from.x - (t.x + t.w / 2)) / Math.max(t.w / 2, 1);
	const dy = (from.y - (t.y + t.h / 2)) / Math.max(t.h / 2, 1);
	if (Math.abs(dx) > Math.abs(dy)) return dx < 0 ? 'left' : 'right';
	return dy < 0 ? 'top' : 'bottom';
}

/** A point on the given side of `t`, as close to `near` as the side allows. */
function onSide(t: Rect, side: Side, near: Point): Point {
	if (side === 'left') return { x: t.x, y: clamp(near.y, t.y, t.y + t.h) };
	if (side === 'right') return { x: t.x + t.w, y: clamp(near.y, t.y, t.y + t.h) };
	if (side === 'top') return { x: clamp(near.x, t.x, t.x + t.w), y: t.y };
	return { x: clamp(near.x, t.x, t.x + t.w), y: t.y + t.h };
}

const f = (n: number) => Math.round(n * 100) / 100;

/**
 * The connector from `from` (a point on the `side` edge of a card) to `target`. It enters the side of the target that faces
 * the start. The Bézier's control points sit along the card's and the target's outward normals, so the curve leaves and
 * arrives perpendicular to those edges.
 */
export function link(from: Point, side: Side, target: Rect): Link {
	const enter = facingSide(target, from);
	const end = onSide(target, enter, from);
	const reach = Math.max(24, Math.hypot(end.x - from.x, end.y - from.y) * 0.4);
	const a = NORMAL[side], b = NORMAL[enter];
	const c1 = { x: from.x + a.x * reach, y: from.y + a.y * reach };
	const c2 = { x: end.x + b.x * reach, y: end.y + b.y * reach };
	const d = `M${f(from.x)} ${f(from.y)}C${f(c1.x)} ${f(c1.y)} ${f(c2.x)} ${f(c2.y)} ${f(end.x)} ${f(end.y)}`;
	return { side, enter, x1: from.x, y1: from.y, x2: end.x, y2: end.y, d, pts: [from, c1, c2, end] };
}

/** The straight connector from `from` to the nearest point of `target`. */
export function straight(from: Point, side: Side, target: Rect): Link {
	const end = { x: clamp(from.x, target.x, target.x + target.w), y: clamp(from.y, target.y, target.y + target.h) };
	const enter = facingSide(target, from);
	const d = `M${f(from.x)} ${f(from.y)}L${f(end.x)} ${f(end.y)}`;
	return { side, enter, x1: from.x, y1: from.y, x2: end.x, y2: end.y, d, pts: [from, from, end, end] };
}

export type Entry = {
	/** Caller's id for the entry (returned unchanged). */
	id: number;
	/** The target's rect, or `null` for an entry without one. */
	rect: Rect | null;
	/** Where the entry's row sits (its badge or title): the link starts level with `row.y` on a left / right edge. */
	row?: Point;
};

/**
 * The order the entries should be listed in so that links on the left and right edges do not cross: those entries swap places
 * among themselves so their targets run top to bottom. Entries on the top or bottom edge, and entries with no target, keep
 * their places.
 */
export function orderEntries(card: Rect, entries: Entry[]): number[] {
	const sided = entries.map((e) => (e.rect ? leaveSide(card, e.rect) : null));
	const moving = entries.filter((_, i) => sided[i] === 'left' || sided[i] === 'right');
	const sorted = [...moving].sort((a, b) => a.rect!.y + a.rect!.h / 2 - (b.rect!.y + b.rect!.h / 2));
	let n = 0;
	return entries.map((e, i) => (sided[i] === 'left' || sided[i] === 'right' ? sorted[n++].id : e.id));
}

/**
 * Where each link starts and which edge it leaves. On the left and right edges a link starts level with its row (kept inside
 * the card); on the top and bottom edges the starts are spread along the edge in the order of their targets, left to right.
 */
export function planLinks(card: Rect, entries: (Entry & { rect: Rect; row: Point })[]): { id: number; side: Side; from: Point }[] {
	const sides = entries.map((e) => leaveSide(card, e.rect));
	return entries.map((e, i) => {
		const side = sides[i];
		if (side === 'left' || side === 'right') {
			return { id: e.id, side, from: { x: side === 'left' ? card.x : card.x + card.w, y: clamp(e.row.y, card.y, card.y + card.h) } };
		}
		const group = entries.filter((_, j) => sides[j] === side).sort((a, b) => a.rect.x + a.rect.w / 2 - (b.rect.x + b.rect.w / 2));
		const rank = group.indexOf(e);
		return { id: e.id, side, from: { x: card.x + (card.w * (rank + 1)) / (group.length + 1), y: side === 'top' ? card.y : card.y + card.h } };
	});
}

/** Points along a link's Bézier curve (`n` segments). */
export function sample(l: Pick<Link, 'pts'>, n = 32): Point[] {
	const [p0, p1, p2, p3] = l.pts;
	return Array.from({ length: n + 1 }, (_, i) => {
		const t = i / n, u = 1 - t;
		const w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
		return { x: w[0] * p0.x + w[1] * p1.x + w[2] * p2.x + w[3] * p3.x, y: w[0] * p0.y + w[1] * p1.y + w[2] * p2.y + w[3] * p3.y };
	});
}

const cross = (o: Point, a: Point, b: Point) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

/** Whether the segments p1-p2 and p3-p4 intersect (touching counts). */
export function segmentsIntersect(p1: Point, p2: Point, p3: Point, p4: Point): boolean {
	const d1 = cross(p3, p4, p1), d2 = cross(p3, p4, p2), d3 = cross(p1, p2, p3), d4 = cross(p1, p2, p4);
	return d1 * d2 < 0 && d3 * d4 < 0;
}

/** Whether two sampled polylines cross each other. */
export function polylinesCross(a: Point[], b: Point[]): boolean {
	for (let i = 0; i < a.length - 1; i++) for (let j = 0; j < b.length - 1; j++) if (segmentsIntersect(a[i], a[i + 1], b[j], b[j + 1])) return true;
	return false;
}

/** The corner radius of a spotlight ring: the target's own radius plus the padding, so the ring stays concentric. */
export function ringRadius(radius: number, padding: number): number {
	return Math.max(0, radius) + Math.max(0, padding);
}

/** Parses a computed `border-radius` corner (`16px`, `50%`, `12px 4px`) against the element's size. */
export function parseRadius(value: string, w: number, h: number): number {
	const [a, b] = value.trim().split(/\s+/);
	const part = (s: string | undefined, of: number) => {
		const n = parseFloat(s ?? '0');
		if (!Number.isFinite(n)) return 0;
		return s!.endsWith('%') ? (n / 100) * of : n;
	};
	return Math.min(Math.max(part(a, w), part(b ?? a, h)), Math.min(w, h) / 2);
}
