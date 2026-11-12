import type { EdgeType, GraphNode, GraphPort, Side } from './types.js';
import { NODE_H, NODE_W } from './types.js';

export type Pt = { x: number; y: number };
export type Anchor = Pt & { side: Side };
export type Rect = { x: number; y: number; w: number; h: number; id?: string };
export type Routed = { d: string; mid: Pt };

const DIR: Record<Side, Pt> = { left: { x: -1, y: 0 }, right: { x: 1, y: 0 }, top: { x: 0, y: -1 }, bottom: { x: 0, y: 1 } };
export const opposite = (s: Side): Side => ({ left: 'right', right: 'left', top: 'bottom', bottom: 'top' }[s] as Side);
const horiz = (s: Side) => s === 'left' || s === 'right';
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

// ---------- ports
export function defaultPorts(n: GraphNode, direction: 'LR' | 'TB' = 'LR'): GraphPort[] {
	const ps: GraphPort[] = [];
	if (n.input !== false) ps.push({ id: 'in', side: direction === 'TB' ? 'top' : 'left', kind: 'in' });
	if (n.output !== false) ps.push({ id: 'out', side: direction === 'TB' ? 'bottom' : 'right', kind: 'out' });
	return ps;
}

/** Where a port sits on its node; several ports on one side are spread evenly. */
export function portAnchor(n: GraphNode, port: GraphPort, ports: GraphPort[]): Anchor {
	const w = n.width ?? NODE_W, h = n.height ?? NODE_H;
	const peers = ports.filter((p) => p.side === port.side);
	const t = (peers.findIndex((p) => p.id === port.id) + 1) / (peers.length + 1); // by id: callers often derive `ports` anew (defaultPorts) so object identity is not stable
	switch (port.side) {
		case 'left': return { x: n.x, y: n.y + h * t, side: 'left' };
		case 'right': return { x: n.x + w, y: n.y + h * t, side: 'right' };
		case 'top': return { x: n.x + w * t, y: n.y, side: 'top' };
		default: return { x: n.x + w * t, y: n.y + h, side: 'bottom' };
	}
}

// ---------- geometry helpers
function simplify(pts: Pt[]): Pt[] {
	const out: Pt[] = [];
	for (const p of pts) {
		const last = out.at(-1);
		if (last && Math.abs(last.x - p.x) < 0.01 && Math.abs(last.y - p.y) < 0.01) continue;
		out.push(p);
	}
	// drop collinear middle points
	return out.filter((p, i) => {
		if (i === 0 || i === out.length - 1) return true;
		const a = out[i - 1], b = out[i + 1];
		return !((a.x === p.x && p.x === b.x) || (a.y === p.y && p.y === b.y));
	});
}

function pathOf(pts: Pt[], r: number): string {
	if (pts.length < 3 || r <= 0) return 'M' + pts.map((p) => `${p.x},${p.y}`).join(' L');
	let d = `M${pts[0].x},${pts[0].y}`;
	for (let i = 1; i < pts.length - 1; i++) {
		const prev = pts[i - 1], cur = pts[i], next = pts[i + 1];
		const l1 = dist(prev, cur), l2 = dist(cur, next);
		const rr = Math.min(r, l1 / 2, l2 / 2);
		const a = { x: cur.x + ((prev.x - cur.x) / l1) * rr, y: cur.y + ((prev.y - cur.y) / l1) * rr };
		const b = { x: cur.x + ((next.x - cur.x) / l2) * rr, y: cur.y + ((next.y - cur.y) / l2) * rr };
		d += ` L${a.x},${a.y} Q${cur.x},${cur.y} ${b.x},${b.y}`;
	}
	const last = pts.at(-1)!;
	return d + ` L${last.x},${last.y}`;
}

function midOf(pts: Pt[]): Pt {
	const total = pts.slice(1).reduce((s, p, i) => s + dist(pts[i], p), 0);
	let walk = total / 2;
	for (let i = 1; i < pts.length; i++) {
		const l = dist(pts[i - 1], pts[i]);
		if (walk <= l) { const t = l ? walk / l : 0; return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t }; }
		walk -= l;
	}
	return pts.at(-1)!;
}

type Box = { w: number; h: number };
const overlaps = (c: Pt, s: Box, o: Rect) => Math.abs(c.x - (o.x + o.w / 2)) < (o.w + s.w) / 2 && Math.abs(c.y - (o.y + o.h / 2)) < (o.h + s.h) / 2;

/**
 * Where an orthogonal route's label goes: its midpoint, unless the label box there would cover a node (a self-loop or an
 * aligned back-edge hugs its card). Then the label moves off the line, perpendicular to the segment, to whichever side
 * (the outer one first) clears every node; it keeps the midpoint when neither does.
 */
function labelPoint(pts: Pt[], size: Box | null, obstacles: Rect[]): Pt {
	const m = midOf(pts);
	if (!size || !obstacles.some((o) => overlaps(m, size, o))) return m;
	// the segment holding the midpoint is vertical when its ends share x (the midpoint always lies on a segment)
	const k = pts.findIndex((p, i) => i > 0 && dist(pts[i - 1], m) + dist(m, p) < dist(pts[i - 1], p) + 0.01);
	const vertical = Math.abs(pts[k].x - pts[k - 1].x) < 0.01;
	const off = (vertical ? size.w : size.h) / 2 + 6;
	const spots = [off, -off].map((d) => (vertical ? { x: m.x + d, y: m.y } : { x: m.x, y: m.y + d }));
	return spots.find((c) => !obstacles.some((o) => overlaps(c, size, o))) ?? m;
}

const stubOf = (a: Anchor, s: number): Pt => ({ x: a.x + DIR[a.side].x * s, y: a.y + DIR[a.side].y * s });

// ---------- routers
function bezier(a: Anchor, b: Anchor): Routed {
	const o = Math.max(40, dist(a, b) / 2.2);
	const c1 = { x: a.x + DIR[a.side].x * o, y: a.y + DIR[a.side].y * o };
	const c2 = { x: b.x + DIR[b.side].x * o, y: b.y + DIR[b.side].y * o };
	return {
		d: `M${a.x},${a.y} C${c1.x},${c1.y} ${c2.x},${c2.y} ${b.x},${b.y}`,
		mid: { x: (a.x + 3 * c1.x + 3 * c2.x + b.x) / 8, y: (a.y + 3 * c1.y + 3 * c2.y + b.y) / 8 }
	};
}

/** Orthogonal route with short stubs leaving/entering perpendicular to each node side. */
function orthogonalPoints(a: Anchor, b: Anchor, stub = 24): Pt[] {
	// facing sides with less than two stubs between them: shrink the stubs to fit, so the route never overshoots into a loop
	if (a.side === opposite(b.side)) stub = Math.min(stub, Math.max(DIR[a.side].x * (b.x - a.x) + DIR[a.side].y * (b.y - a.y), 0) / 2);
	const p1 = stubOf(a, stub), q1 = stubOf(b, stub);
	const mid: Pt[] = [];
	if (horiz(a.side) && horiz(b.side)) {
		if (a.side === b.side) {
			const x = a.side === 'right' ? Math.max(p1.x, q1.x) : Math.min(p1.x, q1.x);
			mid.push({ x, y: p1.y }, { x, y: q1.y });
		} else if ((a.side === 'right' && q1.x >= p1.x) || (a.side === 'left' && q1.x <= p1.x)) {
			const x = (p1.x + q1.x) / 2;
			mid.push({ x, y: p1.y }, { x, y: q1.y });
		} else {
			const y = Math.abs(a.y - b.y) < 20 ? a.y - 70 : (a.y + b.y) / 2;
			mid.push({ x: p1.x, y }, { x: q1.x, y });
		}
	} else if (!horiz(a.side) && !horiz(b.side)) {
		if (a.side === b.side) {
			const y = a.side === 'bottom' ? Math.max(p1.y, q1.y) : Math.min(p1.y, q1.y);
			mid.push({ x: p1.x, y }, { x: q1.x, y });
		} else if ((a.side === 'bottom' && q1.y >= p1.y) || (a.side === 'top' && q1.y <= p1.y)) {
			const y = (p1.y + q1.y) / 2;
			mid.push({ x: p1.x, y }, { x: q1.x, y });
		} else {
			const x = Math.abs(a.x - b.x) < 20 ? Math.max(a.x, b.x) + 114 : (a.x + b.x) / 2; // aligned back edge: round the side of a default-width node
			mid.push({ x, y: p1.y }, { x, y: q1.y });
		}
	} else if (horiz(a.side)) mid.push({ x: q1.x, y: p1.y });
	else mid.push({ x: p1.x, y: q1.y });
	return simplify([a, p1, ...mid, q1, b]);
}

/**
 * Obstacle-avoiding orthogonal routing: A* over the "Hanan" grid formed by the obstacle edges (inflated by `margin`)
 * and the two stub points, with a penalty per bend so routes stay tidy. Returns null when no clear route exists.
 */
function avoidPoints(a: Anchor, b: Anchor, obstacles: Rect[], margin = 14, stub = 26): Pt[] | null {
	const p1 = stubOf(a, stub), q1 = stubOf(b, stub);
	const rs = obstacles.map((o) => ({ l: o.x - margin, t: o.y - margin, r: o.x + o.w + margin, b: o.y + o.h + margin }));
	const inside = (x: number, y: number) => rs.some((r) => x > r.l && x < r.r && y > r.t && y < r.b);
	if (inside(p1.x, p1.y) || inside(q1.x, q1.y)) return null;

	const uniq = (v: number[]) => [...new Set(v.map((n) => Math.round(n * 100) / 100))].sort((m, n) => m - n);
	const withChannels = (v: number[]) => {
		const out = [...v];
		for (let i = 1; i < v.length; i++) if (v[i] - v[i - 1] > 3 * margin) out.push((v[i] + v[i - 1]) / 2);
		return uniq(out);
	};
	const xs = withChannels(uniq([p1.x, q1.x, ...rs.flatMap((r) => [r.l, r.r])]));
	const ys = withChannels(uniq([p1.y, q1.y, ...rs.flatMap((r) => [r.t, r.b])]));
	const nx = xs.length, ny = ys.length;
	const xi = (x: number) => xs.indexOf(Math.round(x * 100) / 100);
	const yi = (y: number) => ys.indexOf(Math.round(y * 100) / 100);
	const s = { x: xi(p1.x), y: yi(p1.y) }, g = { x: xi(q1.x), y: yi(q1.y) };
	if (s.x < 0 || s.y < 0 || g.x < 0 || g.y < 0) return null;

	const DX = [1, -1, 0, 0], DY = [0, 0, 1, -1];
	const key = (x: number, y: number, d: number) => (x * ny + y) * 5 + d;
	const best = new Map<number, number>();
	const prev = new Map<number, number>();
	const heap: [number, number, number, number, number][] = []; // f, g, x, y, dir
	const push = (e: [number, number, number, number, number]) => {
		heap.push(e);
		let i = heap.length - 1;
		while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; }
	};
	const pop = () => {
		const top = heap[0], last = heap.pop()!;
		if (heap.length) {
			heap[0] = last;
			let i = 0;
			for (;;) {
				const l = 2 * i + 1, r = l + 1;
				let m = i;
				if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
				if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
				if (m === i) break;
				[heap[m], heap[i]] = [heap[i], heap[m]];
				i = m;
			}
		}
		return top;
	};
	const h = (x: number, y: number) => Math.abs(xs[x] - xs[g.x]) + Math.abs(ys[y] - ys[g.y]);
	const BEND = 40;

	best.set(key(s.x, s.y, 4), 0);
	push([h(s.x, s.y), 0, s.x, s.y, 4]);
	let goalKey = -1;
	while (heap.length) {
		const [, gc, x, y, d] = pop();
		const k = key(x, y, d);
		if (gc > best.get(k)!) continue; // every queued state has a recorded cost
		if (x === g.x && y === g.y) { goalKey = k; break; }
		for (let nd = 0; nd < 4; nd++) {
			const px = x + DX[nd], py = y + DY[nd];
			if (px < 0 || py < 0 || px >= nx || py >= ny) continue;
			// segment between adjacent grid lines is wholly inside or outside an obstacle: test its midpoint
			if (inside((xs[x] + xs[px]) / 2, (ys[y] + ys[py]) / 2)) continue;
			const cost = gc + Math.abs(xs[px] - xs[x]) + Math.abs(ys[py] - ys[y]) + (d !== 4 && d !== nd ? BEND : 0);
			const nk = key(px, py, nd);
			if (cost < (best.get(nk) ?? Infinity)) { best.set(nk, cost); prev.set(nk, k); push([cost + h(px, py), cost, px, py, nd]); }
		}
	}
	if (goalKey < 0) return null;

	const path: Pt[] = [];
	for (let k: number | undefined = goalKey; k !== undefined; k = prev.get(k)) {
		const cell = Math.floor(k / 5);
		path.push({ x: xs[Math.floor(cell / ny)], y: ys[cell % ny] });
	}
	return simplify([a, ...path.reverse(), b]);
}

/** True when any segment of the polyline passes through the inside of an obstacle (touching the border is fine). */
function crossesAny(pts: Pt[], obstacles: Rect[]): boolean {
	for (let i = 1; i < pts.length; i++) {
		const x0 = Math.min(pts[i - 1].x, pts[i].x), x1 = Math.max(pts[i - 1].x, pts[i].x);
		const y0 = Math.min(pts[i - 1].y, pts[i].y), y1 = Math.max(pts[i - 1].y, pts[i].y);
		if (obstacles.some((o) => x1 > o.x + 1 && x0 < o.x + o.w - 1 && y1 > o.y + 1 && y0 < o.y + o.h - 1)) return true;
	}
	return false;
}

/** Orthogonal route that, given obstacles, is re-routed around them whenever the plain route would cross one. */
function clearPoints(a: Anchor, b: Anchor, obstacles: Rect[]): Pt[] {
	const p = orthogonalPoints(a, b);
	return obstacles.length && crossesAny(p, obstacles) ? avoidPoints(a, b, obstacles) ?? p : p;
}

/**
 * Edge labels sit at the midpoint of their edge, and edges that fan out share their first segments, so the
 * midpoints crowd together. Walks the items in order and slides each label along y (0, +1, -1, +2, ... steps of
 * its own height) until its box clears every label placed before it. `size` is null for an item without a label.
 * Pure and deterministic; an item that finds no free spot within 12 tries keeps its own midpoint.
 */
export function spreadLabels<T extends { m: Pt }>(items: T[], size: (item: T) => { w: number; h: number } | null, obstacles: Rect[] = []): T[] {
	const placed: { x: number; y: number; w: number; h: number }[] = [];
	return items.map((item) => {
		const s = size(item);
		if (!s) return item;
		// a slid label also steers clear of the nodes (a label kept at its routed midpoint is left as routed)
		const hit = (y: number) => placed.some((p) => Math.abs(p.x - item.m.x) < (p.w + s.w) / 2 && Math.abs(p.y - y) < (p.h + s.h) / 2)
			|| (y !== item.m.y && obstacles.some((o) => overlaps({ x: item.m.x, y }, s, o)));
		let y = item.m.y;
		for (let k = 0; k < 12 && hit(y); k++) y = item.m.y + (k % 2 ? -1 : 1) * Math.ceil((k + 1) / 2) * (s.h + 2);
		if (hit(y)) y = item.m.y;
		placed.push({ x: item.m.x, y, ...s });
		return y === item.m.y ? item : { ...item, m: { x: item.m.x, y } };
	});
}

/**
 * Estimated size of an edge's label box: 180 x 32 for an `edgeLabel` snippet (any edge), else the text's width
 * (`len * 6.8 + 16`) by 20 for a plain `label`, or null when the edge has none. Shared by label spreading and the
 * layered layout (which widens a rank gap to fit the labels crossing it).
 */
export function labelSize(edge: { label?: string }, snippet = false): { w: number; h: number } | null {
	return snippet ? { w: 180, h: 32 } : edge.label ? { w: edge.label.length * 6.8 + 16, h: 20 } : null;
}

/** Route an edge between two anchors with the chosen method. `obstacles` is used by `avoid`, and by `step` / `smoothstep` to go around nodes. */
export function routeEdge(type: EdgeType, a: Anchor, b: Anchor, obstacles: Rect[] = [], label: Box | null = null): Routed {
	switch (type) {
		case 'straight':
			return { d: `M${a.x},${a.y} L${b.x},${b.y}`, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
		case 'step': { const p = clearPoints(a, b, obstacles); return { d: pathOf(p, 0), mid: labelPoint(p, label, obstacles) }; }
		case 'smoothstep': { const p = clearPoints(a, b, obstacles); return { d: pathOf(p, 12), mid: labelPoint(p, label, obstacles) }; }
		case 'avoid': {
			const p = avoidPoints(a, b, obstacles) ?? orthogonalPoints(a, b);
			return { d: pathOf(p, 10), mid: labelPoint(p, label, obstacles) };
		}
		default:
			return bezier(a, b);
	}
}
