import type { AttributeRow, LinkEnd, NetworkEntity, NetworkLink, Point, Rect } from './types.js';

/** Width of `text` in chart units at a font size (bold for labels of boxes and events). */
export type Measure = (text: string, size: number, bold?: boolean) => number;

export const LABEL_FONT = 12;
export const ATTR_FONT = 11;
export const LINE_H = 15;
const PAD = 8;
const GAP = 4;
/** Width a label under an icon or circle may wrap to. */
const UNDER_W = 140;
/** Distance between two lanes of a fan of parallel links. */
export const LANE_GAP = 22;
/** Where a line end stops short of an entity's outline. */
export const CLEAR = 3;

export const positive = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : d);
export const finite = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

export type TextBlock = { lines: string[]; x: number; y: number; align: 'center' | 'start' | 'end'; size: number; bold: boolean; width: number };
export type AttrLine = { x: number; y: number; row: AttributeRow; width: number };
export type Media = { x: number; y: number; size: number; round: boolean };

export type EntityGeom = {
	/** The main shape (the icon's box, the box, the circle's square, the text block, the event box); for a theme line a zero-height strip. */
	shape: Rect;
	/** Shape, label and rows together: what culling and hit testing use. */
	bounds: Rect;
	center: Point;
	round: boolean;
	label: TextBlock | null;
	attrs: AttrLine[];
	/** Where the icon (and a picture over it) goes. */
	media: Media | null;
	/** An event's date line. */
	date: TextBlock | null;
	/** A theme line: its y, stroke width and, on a time axis, where it starts and ends (absent: it spans the chart that way). */
	line: { y: number; width: number; x0?: number; x1?: number } | null;
};

/** Breaks `text` into at most `max` lines no wider than `width`, words first, then characters; an overflow ends in an ellipsis. */
export function wrap(text: string, width: number, size: number, measure: Measure, max: number, bold = false): string[] {
	const out: string[] = [];
	for (const para of text.split('\n')) {
		let line = '';
		for (const word of para.split(/\s+/).filter(Boolean)) {
			const next = line ? `${line} ${word}` : word;
			if (measure(next, size, bold) <= width || !line) line = next;
			else {
				out.push(line);
				line = word;
			}
		}
		out.push(line);
	}
	const lines = out.slice(0, max).map((l) => fit(l, width, size, measure, bold));
	if (out.length > max) lines[max - 1] = fit(`${lines[max - 1]}…`, width, size, measure, bold, true);
	return lines;
}

/** Shortens one line to `width` with a trailing ellipsis. */
export function fit(line: string, width: number, size: number, measure: Measure, bold = false, ellipsis = false): string {
	if (measure(line, size, bold) <= width) return line;
	let s = ellipsis ? line.slice(0, -1) : line;
	while (s.length > 1 && measure(`${s}…`, size, bold) > width) s = s.slice(0, -1);
	return `${s}…`;
}

export const union = (a: Rect, b: Rect): Rect => {
	const x = Math.min(a.x, b.x);
	const y = Math.min(a.y, b.y);
	return { x, y, width: Math.max(a.x + a.width, b.x + b.width) - x, height: Math.max(a.y + a.height, b.y + b.height) - y };
};

const blockRect = (t: TextBlock): Rect => {
	const x = t.align === 'center' ? t.x - t.width / 2 : t.align === 'end' ? t.x - t.width : t.x;
	return { x, y: t.y, width: t.width, height: t.lines.length * LINE_H };
};

/** Lays out a label and its attribute rows centred under a shape (icon and circle entities). */
function under(e: NetworkEntity, shape: Rect, measure: Measure): Pick<EntityGeom, 'label' | 'attrs' | 'bounds'> {
	const cx = shape.x + shape.width / 2;
	let y = shape.y + shape.height + GAP;
	let bounds = shape;
	let label: TextBlock | null = null;
	if (e.label) {
		const width = Math.max(shape.width, UNDER_W);
		const lines = wrap(e.label, width, LABEL_FONT, measure, 2);
		label = { lines, x: cx, y, align: 'center', size: LABEL_FONT, bold: false, width: Math.max(...lines.map((l) => measure(l, LABEL_FONT))) };
		bounds = union(bounds, blockRect(label));
		y += lines.length * LINE_H;
	}
	const attrs: AttrLine[] = [];
	for (const row of e.attributes ?? []) {
		const width = measure(row.value, ATTR_FONT) + (row.symbol ? 16 : 0);
		const a = { x: cx - width / 2, y, row, width };
		attrs.push(a);
		bounds = union(bounds, { x: a.x, y, width, height: LINE_H });
		y += LINE_H;
	}
	return { label, attrs, bounds };
}

/** Lays out a label and rows inside a box from `left`, top-aligned, dropping rows that do not fit. */
function inside(e: NetworkEntity, shape: Rect, left: number, top: number, bold: boolean, measure: Measure): Pick<EntityGeom, 'label' | 'attrs'> {
	const width = shape.x + shape.width - PAD - left;
	const bottom = shape.y + shape.height - PAD + 2;
	let y = top;
	let label: TextBlock | null = null;
	if (e.label) {
		const room = Math.max(1, Math.floor((bottom - y) / LINE_H));
		const lines = wrap(e.label, width, LABEL_FONT, measure, Math.min(2, room), bold);
		label = { lines, x: left, y, align: 'start', size: LABEL_FONT, bold, width };
		y += lines.length * LINE_H;
	}
	const attrs: AttrLine[] = [];
	for (const row of e.attributes ?? []) {
		if (y + LINE_H > bottom) break;
		attrs.push({ x: left, y, row, width });
		y += LINE_H;
	}
	return { label, attrs };
}

const centerOf = (r: Rect): Point => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });

/**
 * The geometry of an entity at a position (`at`, the entity's own x/y unless a gesture overrides it, or its time's x on a time axis) and
 * size. `format` turns an event's start (and end) into its date line. `span` bounds a theme line (its start and end on a time axis).
 */
export function entityGeom(e: NetworkEntity, at: Point, measure: Measure, format: (e: NetworkEntity & { kind: 'event' }) => string, span?: { x0?: number; x1?: number }): EntityGeom {
	const { x, y } = at;
	const base = { media: null, date: null, line: null, round: false, attrs: [], label: null } as Omit<EntityGeom, 'shape' | 'bounds' | 'center'>;
	switch (e.kind) {
		case 'icon': {
			const s = positive(e.size, 48);
			const shape = { x, y, width: s, height: s };
			return { ...base, shape, center: centerOf(shape), round: e.frame?.shape !== 'square', media: { x, y, size: s, round: e.frame?.shape === 'circle' }, ...under(e, shape, measure) };
		}
		case 'circle': {
			const s = positive(e.size, 64);
			const shape = { x, y, width: s, height: s };
			const m = s * 0.6;
			return { ...base, shape, center: centerOf(shape), round: true, media: { x: x + (s - m) / 2, y: y + (s - m) / 2, size: m, round: true }, ...under(e, shape, measure) };
		}
		case 'box': {
			const shape = { x, y, width: positive(e.width, 160), height: positive(e.height, 64) };
			const m = Math.min(shape.height - 2 * PAD, 40);
			const media = e.icon || e.picture ? { x: x + PAD, y: y + PAD, size: m, round: false } : null;
			const left = media ? x + 2 * PAD + m : x + PAD;
			return { ...base, shape, bounds: shape, center: centerOf(shape), media, ...inside(e, shape, left, y + PAD, true, measure) };
		}
		case 'event': {
			const shape = { x, y, width: positive(e.width, 180), height: positive(e.height, 72) };
			const left = x + PAD + 4;
			const media = e.icon ? { x: x + shape.width - PAD - 16, y: y + PAD, size: 16, round: false } : null;
			const date: TextBlock = { lines: [fit(format(e), shape.width - 2 * PAD - 4 - (media ? 20 : 0), ATTR_FONT, measure)], x: left, y: y + PAD, align: 'start', size: ATTR_FONT, bold: false, width: shape.width };
			return { ...base, shape, bounds: shape, center: centerOf(shape), media, date, ...inside(e, shape, left, y + PAD + LINE_H, true, measure) };
		}
		case 'text': {
			const size = positive(e.fontSize, 14);
			const width = positive(e.width, 160);
			const pad = e.fill || e.border ? 6 : 0;
			const lines = e.label ? wrap(e.label, width - 2 * pad, size, measure, 50) : [''];
			const lh = size * 1.3;
			const shape = { x, y, width, height: lines.length * lh + 2 * pad };
			const align = e.align ?? 'start';
			const tx = align === 'center' ? x + width / 2 : align === 'end' ? x + width - pad : x + pad;
			const label = { lines, x: tx, y: y + pad, align, size, bold: false, width: width - 2 * pad };
			return { ...base, shape, bounds: shape, center: centerOf(shape), label };
		}
		case 'themeline': {
			const w = positive(e.width, 3);
			const { x0, x1 } = span ?? {};
			const left = x0 ?? -1e9;
			const shape = { x: left, y: y - w / 2, width: Math.max(0, (x1 ?? 1e9) - left), height: w };
			const label = e.label ? { lines: [e.label], x: x0 ?? 0, y: y - LINE_H - 2, align: 'start' as const, size: LABEL_FONT, bold: true, width: measure(e.label, LABEL_FONT, true) } : null;
			const line: NonNullable<EntityGeom['line']> = { y, width: w };
			if (x0 !== undefined) line.x0 = x0;
			if (x1 !== undefined) line.x1 = x1;
			return { ...base, shape, bounds: shape, center: { x: x0 ?? 0, y }, line, label };
		}
	}
}

/* ───────────── links ───────────── */

/**
 * An end resolved against the entities: an entity's shape, or a point on a theme line (its `x` if set, else the point nearest the other end).
 * `parts` are the rest of the entity's visual footprint outside its shape (the label block and attribute rows under an icon or a circle).
 */
export type Anchor = { center: Point; shape: Rect; round: boolean; line: { y: number; x: number | undefined; x0?: number; x1?: number } | null; parts?: Rect[] };

/** The label block and attribute rows drawn outside an entity's shape (under an icon or a circle); empty when everything is inside it. */
export function outside(g: EntityGeom): Rect[] {
	if (g.bounds === g.shape || g.line) return NONE;
	let out = outsides.get(g);
	if (!out) {
		out = g.label ? [blockRect(g.label)] : [];
		for (const a of g.attrs) out.push({ x: a.x, y: a.y, width: a.width, height: LINE_H });
		outsides.set(g, out);
	}
	return out;
}
const NONE: Rect[] = [];
/** Per entity layout (a new geometry object whenever the entity is laid out again), so each link end does not rebuild it. */
const outsides = new WeakMap<EntityGeom, Rect[]>();

/** How far along the ray `c + d·t` (t ≥ 0) it is still inside `r`: the exit t, or -1 when the ray misses it. */
function exitT(c: Point, d: Point, r: Rect): number {
	let t0 = 0;
	let t1 = Infinity;
	for (const [p, v, lo, hi] of [[c.x, d.x, r.x, r.x + r.width], [c.y, d.y, r.y, r.y + r.height]] as const) {
		if (Math.abs(v) < 1e-12) {
			if (p < lo || p > hi) return -1;
			continue;
		}
		const a = (lo - p) / v;
		const b = (hi - p) / v;
		t0 = Math.max(t0, Math.min(a, b));
		t1 = Math.min(t1, Math.max(a, b));
	}
	return t0 <= t1 ? t1 : -1;
}

export type LinkGeom = {
	a: Point;
	b: Point;
	/** The control point of a fanned (curved) lane. */
	ctrl: Point | null;
	bends: Point[];
	/** Every point of the drawn path, for hit testing (curves sampled). */
	path: Point[];
	mid: Point;
	/** Direction the line arrives at `b` and leaves `a` (radians), for arrowheads. */
	angB: number;
	angA: number;
	bbox: Rect;
	/** Where the link's label is drawn (labelPlace), when it has one: the scene sets it. */
	label?: LabelPlace;
};

export const endId = (end: LinkEnd) => (typeof end === 'string' ? end : end.id);
export const endX = (end: LinkEnd) => (typeof end === 'string' ? undefined : end.x);

/**
 * Where a ray from the centre of a shape towards `to` leaves the entity (plus a small clearance): its outline, or, where the ray crosses the
 * label or attribute rows drawn under it, the far side of the last of those, so a link never runs through the entity's own text. A link
 * leaving sideways still starts at the shape's edge (the ray misses the label block), so only the ends that would cross text move.
 */
export function clip(anchor: Anchor, to: Point): Point {
	const c = anchor.center;
	const dx = to.x - c.x;
	const dy = to.y - c.y;
	const len = Math.hypot(dx, dy);
	if (len < 1e-6) return c;
	const { width: w, height: h } = anchor.shape;
	let t = anchor.round ? (Math.max(w, h) / 2 + CLEAR) / len : Math.min((w / 2 + CLEAR) / Math.abs(dx || 1e-9), (h / 2 + CLEAR) / Math.abs(dy || 1e-9));
	for (const r of anchor.parts ?? []) {
		const e = exitT(c, { x: dx, y: dy }, r);
		if (e >= 0) t = Math.max(t, e + CLEAR / len);
	}
	return t >= 1 ? c : { x: c.x + dx * t, y: c.y + dy * t };
}

const quad = (a: Point, c: Point, b: Point, t: number): Point => ({ x: (1 - t) ** 2 * a.x + 2 * (1 - t) * t * c.x + t * t * b.x, y: (1 - t) ** 2 * a.y + 2 * (1 - t) * t * c.y + t * t * b.y });

/** The resolved point of an end before clipping: an entity's centre, or its point on a theme line. */
const raw = (an: Anchor, toward: Point): Point => (an.line ? { x: clampTo(an.line.x ?? toward.x, an.line.x0, an.line.x1), y: an.line.y } : an.center);
/** A point on a theme line stays on it: within its start and end (a bounded line on a time axis). */
export const clampTo = (x: number, lo: number | undefined, hi: number | undefined) => Math.min(hi ?? Infinity, Math.max(lo ?? -Infinity, x));
const at = (an: Anchor, toward: Point): Point => (an.line ? raw(an, toward) : clip(an, toward));

/**
 * The geometry of a link between two anchors. Bends make a polyline; otherwise `offset` (a lane of a fan of parallel links, in chart units)
 * bends the straight line into a curve that peaks that far from it, sideways to the left of the direction `from` → `to`. A link from an
 * entity to itself is a loop above it.
 */
export function linkGeom(link: NetworkLink, from: Anchor, to: Anchor, offset: number, self: boolean): LinkGeom {
	const bends = (link.bends ?? []).filter((p) => Number.isFinite(p?.x) && Number.isFinite(p?.y));
	let a: Point;
	let b: Point;
	let ctrl: Point | null = null;
	if (self && !from.line) {
		const s = from.shape;
		const h = 32 + Math.abs(offset) * 1.5;
		const w = Math.max(12, s.width * 0.3);
		a = { x: from.center.x - w, y: s.y - CLEAR };
		b = { x: from.center.x + w, y: s.y - CLEAR };
		ctrl = { x: from.center.x, y: s.y - h * 2 };
	} else if (bends.length) {
		a = at(from, bends[0]);
		b = at(to, bends[bends.length - 1]);
	} else {
		// both ends unclipped first (a theme line end takes its x from the other end's centre), then clipped towards each other
		const ra = raw(from, to.line ? { x: from.center.x, y: to.line.y } : to.center);
		const rb = raw(to, ra);
		if (offset) {
			const dx = rb.x - ra.x;
			const dy = rb.y - ra.y;
			const len = Math.hypot(dx, dy) || 1;
			ctrl = { x: (ra.x + rb.x) / 2 + (dy / len) * offset * 2, y: (ra.y + rb.y) / 2 - (dx / len) * offset * 2 };
		}
		a = at(from, ctrl ?? rb);
		b = at(to, ctrl ?? a);
	}
	const path = ctrl ? Array.from({ length: 13 }, (_, i) => quad(a, ctrl!, b, i / 12)) : [a, ...bends, b];
	const mid = ctrl ? quad(a, ctrl, b, 0.5) : polyMid(path);
	const prevB = ctrl ?? path[path.length - 2];
	const nextA = ctrl ?? path[1];
	const xs = path.map((p) => p.x);
	const ys = path.map((p) => p.y);
	const x0 = Math.min(...xs);
	const y0 = Math.min(...ys);
	return { a, b, ctrl, bends, path, mid, angB: Math.atan2(b.y - prevB.y, b.x - prevB.x), angA: Math.atan2(a.y - nextA.y, a.x - nextA.x), bbox: { x: x0, y: y0, width: Math.max(...xs) - x0, height: Math.max(...ys) - y0 } };
}

/** The point halfway along a polyline. */
function polyMid(pts: Point[]): Point {
	const lens = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i].x, p.y - pts[i].y));
	let left = lens.reduce((s, l) => s + l, 0) / 2;
	for (let i = 0; i < lens.length; i++) {
		if (left <= lens[i] || i === lens.length - 1) {
			const t = lens[i] ? Math.min(1, left / lens[i]) : 0;
			return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * t, y: pts[i].y + (pts[i + 1].y - pts[i].y) * t };
		}
		left -= lens[i];
	}
	return pts[0];
}

/** Distance from `p` to the segment `a`–`b`. */
export function segDist(p: Point, a: Point, b: Point): number {
	const dx = b.x - a.x;
	const dy = b.y - a.y;
	const l2 = dx * dx + dy * dy;
	const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
	return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** The nearest segment of a link's path to `p`: its distance and index (a bend index for "add a bend here"; 0 on a curve). */
export function linkHit(g: LinkGeom, p: Point): { dist: number; segment: number } {
	let best = { dist: Infinity, segment: 0 };
	for (let i = 1; i < g.path.length; i++) {
		const d = segDist(p, g.path[i - 1], g.path[i]);
		if (d < best.dist) best = { dist: d, segment: g.ctrl ? 0 : i - 1 };
	}
	return best;
}

/**
 * Lanes of the fans of parallel links: links without bends between the same two entities are spread around the straight line, in id order
 * (or at their own `lane`). Returns each link's offset in chart units, signed so that the curves of `a → b` and `b → a` links do not overlap.
 */
export function fanOffsets(links: readonly NetworkLink[]): Map<string, number> {
	const groups = new Map<string, NetworkLink[]>();
	for (const l of links) {
		if (l.bends?.length) continue;
		const f = endId(l.from);
		const t = endId(l.to);
		const k = f < t ? `${f}\u0000${t}` : `${t}\u0000${f}`;
		const g = groups.get(k);
		if (g) g.push(l);
		else groups.set(k, [l]);
	}
	const out = new Map<string, number>();
	for (const g of groups.values()) {
		const sorted = g.sort((p, q) => (p.id < q.id ? -1 : 1));
		const loop = endId(sorted[0].from) === endId(sorted[0].to);
		sorted.forEach((l, i) => {
			const lane = Number.isFinite(l.lane) ? (l.lane as number) : loop ? i : i - (sorted.length - 1) / 2;
			const flip = endId(l.from) > endId(l.to) ? -1 : 1;
			out.set(l.id, lane * LANE_GAP * flip);
		});
	}
	return out;
}

/* ───────────── link labels ───────────── */

/** The least visible line left on each side of a link's label gap, in chart units. */
export const MIN_STUB = 12;
/** A link label's box: its padding around the text width, and its height. */
export const LABEL_PAD = 8;
export const LABEL_H = 16;

/** Length of the drawn part of a link: its path, from where it leaves one outline to where it enters the other (curves sampled). */
export function pathLength(pts: readonly Point[]): number {
	let len = 0;
	for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
	return len;
}

/** Where a link's label goes: its box, and whether the line leaves a gap under it (`gap`) or the label sits beside the line. */
export type LabelPlace = Rect & { gap: boolean };

/**
 * Where a link's label of text width `textWidth` is drawn. Centred on the link's midpoint, the line leaving a gap under it, when the drawn
 * line is long enough to keep at least MIN_STUB visible on both sides. On a shorter link the gap would swallow the line, so the label moves
 * beside it instead, perpendicular to the line at its midpoint, clear of it: above a horizontal link, to the right of a vertical one (always
 * the same side), and the whole line stays visible; it moves further out until it clears the `avoid` rectangles (the ends' shapes, which are
 * painted over links). One place for the canvas, the selection outline, the inline editor and the exports.
 */
export function labelPlace(g: LinkGeom, textWidth: number, avoid: readonly Rect[] = []): LabelPlace {
	const width = textWidth + LABEL_PAD;
	const height = LABEL_H;
	if (pathLength(g.path) >= width + 2 * MIN_STUB) return { x: g.mid.x - width / 2, y: g.mid.y - height / 2, width, height, gap: true };
	// the direction of the line at its midpoint: the path segment nearest to it
	let best = { d: Infinity, i: 1 };
	for (let i = 1; i < g.path.length; i++) {
		const d = segDist(g.mid, g.path[i - 1], g.path[i]);
		if (d < best.d) best = { d, i };
	}
	const p = g.path[best.i - 1];
	const q = g.path[best.i];
	let tx = q.x - p.x;
	let ty = q.y - p.y;
	const len = Math.hypot(tx, ty);
	[tx, ty] = len > 1e-9 ? [tx / len, ty / len] : [1, 0];
	// the same side whatever the link's direction: tangent left to right (downwards when vertical), the normal to its left
	if (tx < -1e-9 || (Math.abs(tx) <= 1e-9 && ty < 0)) [tx, ty] = [-tx, -ty];
	const [nx, ny] = [ty, -tx];
	// clear of the line, then further out until it clears the ends' shapes too (it would be painted under them), within reason
	let reach = (Math.abs(nx) * width) / 2 + (Math.abs(ny) * height) / 2 + 4;
	const at = (r: number): LabelPlace => ({ x: g.mid.x + nx * r - width / 2, y: g.mid.y + ny * r - height / 2, width, height, gap: false });
	const hits = (b: Rect) => avoid.some((r) => b.x < r.x + r.width + 2 && r.x - 2 < b.x + b.width && b.y < r.y + r.height + 2 && r.y - 2 < b.y + b.height);
	for (let i = 0; i < 100 && hits(at(reach)); i++) reach += 4;
	return at(reach);
}
