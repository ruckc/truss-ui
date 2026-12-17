import { cardHeight } from './card.js';
import { labelSize } from './routing.js';
import { NODE_H, NODE_W, type GraphEdge, type GraphNode } from './types.js';

/** Ids from `pin` that exist in `nodes`, or null when none do (the layout then runs from scratch). */
function pinnedIn(nodes: GraphNode[], pin?: Iterable<string>): Set<string> | null {
	if (!pin) return null;
	const ids = new Set(nodes.map((n) => n.id)), out = new Set<string>();
	for (const id of pin) if (ids.has(id)) out.add(id);
	return out.size ? out : null;
}

/**
 * With `labelLines`, runs a layout with the height each default card will be drawn at: one whose label wraps is taller than `NODE_H`. The
 * estimate stays out of the result, so the card can still grow. Nodes with a `height`, a `type` (a renderer of the app) or another shape are
 * taken as they are. Without `labelLines` nothing changes: a layout cannot know whether the app draws its nodes itself.
 */
function withCardHeights(nodes: GraphNode[], labelLines: number | undefined, run: (nodes: GraphNode[]) => GraphNode[]): GraphNode[] {
	if (labelLines == null) return run(nodes);
	const cards = nodes.map((n) => (n.height != null || n.type || (n.shape && n.shape !== 'rect') ? n : { ...n, height: cardHeight(n, labelLines) }));
	return run(cards).map((o, i) => ({ ...nodes[i], x: o.x, y: o.y }));
}

const PAD = 16;
/** Clear space kept on each side of an edge label inside its rank gap. */
const LABEL_MARGIN = 12;
type Place = { x: number; y: number };

/**
 * Incremental placement: pinned nodes are returned untouched; every other node is placed near the nodes it is
 * connected to (`want` picks the spot from its already-placed neighbours), then nudged along `probe` until it
 * overlaps nothing. Nodes with no placed neighbour (and no path to one) stack to the right of everything placed.
 * Deterministic: node and edge order decide everything.
 */
function placeAround(
	nodes: GraphNode[],
	edges: GraphEdge[],
	pinned: Set<string>,
	want: (n: GraphNode, placed: GraphNode[], sibling: number) => Place,
	probe: (k: number, at: Place, n: GraphNode) => Place,
	gap: number
): GraphNode[] {
	const out = new Map<string, GraphNode>();
	for (const n of nodes) if (pinned.has(n.id)) out.set(n.id, { ...n });
	const nbrs = new Map<string, string[]>(nodes.map((n) => [n.id, []]));
	for (const e of edges) if (nbrs.has(e.from) && nbrs.has(e.to) && e.from !== e.to) { nbrs.get(e.from)!.push(e.to); nbrs.get(e.to)!.push(e.from); }
	const kids = new Map<string, number>();
	const clear = (n: GraphNode, at: Place) => {
		for (const m of out.values()) {
			const a = sizeOf(n), b = sizeOf(m);
			if (at.x < m.x + b.w + PAD && m.x < at.x + a.w + PAD && at.y < m.y + b.h + PAD && m.y < at.y + a.h + PAD) return false;
		}
		return true;
	};
	const vertical = (k: number, at: Place, n: GraphNode): Place => {
		const step = sizeOf(n).h + PAD;
		return { x: at.x, y: at.y + (k % 2 ? Math.ceil(k / 2) : -(k / 2)) * step };
	};
	let rest = nodes.filter((n) => !pinned.has(n.id));
	while (rest.length) {
		const ready = rest.filter((n) => nbrs.get(n.id)!.some((i) => out.has(i)));
		for (const n of ready.length ? ready : [rest[0]]) {
			const placed = nbrs.get(n.id)!.map((i) => out.get(i)).filter((m): m is GraphNode => !!m);
			let at: Place, find = probe;
			if (placed.length) {
				const sib = kids.get(placed[0].id) ?? 0;
				kids.set(placed[0].id, sib + 1);
				at = want(n, placed, sib);
			} else {
				let right = -Infinity, top = Infinity;
				for (const m of out.values()) { right = Math.max(right, m.x + sizeOf(m).w); top = Math.min(top, m.y); }
				at = { x: right + gap, y: top };
				find = vertical;
			}
			let spot = at;
			for (let k = 0; k < 80; k++) { const c = find(k, at, n); if (clear(n, c)) { spot = c; break; } }
			out.set(n.id, { ...n, x: Math.round(spot.x), y: Math.round(spot.y) });
		}
		rest = rest.filter((n) => !out.has(n.id));
	}
	return nodes.map((n) => out.get(n.id)!);
}

/**
 * Layered (Sugiyama-lite) auto layout: longest-path layering, one barycenter sweep to
 * reduce crossings, columns centred vertically. Cycle-safe: back-edges (found by a depth-first walk in input order) are left out of the ranking, so loops keep the forward order. Returns new node objects.
 *
 * `gapX` is the minimum space between ranks (columns in LR, rows in TB), `gapY` the space between nodes inside a rank.
 * A rank gap grows to fit the widest label of the edges crossing it (`labelSize`; pass `edgeLabel` when the graph
 * renders an `edgeLabel` snippet), plus a margin; a gap no edge labels stays at `gapX`. A multi-rank edge counts in
 * the middle gap it spans, where its label sits.
 *
 * `pin` (node ids) makes it incremental: pinned nodes keep their exact position and every other node is placed
 * in the column after (or before) its placed neighbours, nudged along the column until it overlaps nothing.
 *
 * A node without a `height` counts as 56px. Pass `labelLines` (the graph's, 2 by default there) to space default cards by
 * the height they grow to when the label wraps; `Graph` makes room for them anyway, where they would overlap.
 */
export function autoLayout(
	nodes: GraphNode[],
	edges: GraphEdge[],
	opts: { gapX?: number; gapY?: number; direction?: 'LR' | 'TB'; pin?: Iterable<string>; edgeLabel?: boolean; labelLines?: number } = {}
): GraphNode[] {
	return withCardHeights(nodes, opts.labelLines, (sized) => layered(sized, edges, opts));
}

function layered(nodes: GraphNode[], edges: GraphEdge[], opts: { gapX?: number; gapY?: number; direction?: 'LR' | 'TB'; pin?: Iterable<string>; edgeLabel?: boolean }): GraphNode[] {
	const { gapX = 90, gapY = 28, direction = 'LR' } = opts;
	const pinned = pinnedIn(nodes, opts.pin);
	if (pinned) {
		const lr = direction === 'LR';
		const along = (n: GraphNode) => (lr ? n.x : n.y), across = (n: GraphNode) => (lr ? n.y : n.x);
		const alongSize = (n: GraphNode) => (lr ? sizeOf(n).w : sizeOf(n).h), acrossSize = (n: GraphNode) => (lr ? sizeOf(n).h : sizeOf(n).w);
		const forward = new Set(edges.map((e) => `${e.from}>${e.to}`));
		const want = (n: GraphNode, placed: GraphNode[]): Place => {
			const before = placed.filter((p) => forward.has(`${p.id}>${n.id}`));
			const set = before.length ? before : placed;
			const mid = set.reduce((a, p) => a + across(p) + acrossSize(p) / 2, 0) / set.length - acrossSize(n) / 2;
			const a = before.length ? Math.max(...before.map((p) => along(p) + alongSize(p))) + gapX : Math.min(...set.map(along)) - gapX - alongSize(n);
			return lr ? { x: a, y: mid } : { x: mid, y: a };
		};
		const probe = (k: number, at: Place, n: GraphNode): Place => {
			const d = (k % 2 ? Math.ceil(k / 2) : -(k / 2)) * (acrossSize(n) + gapY);
			return lr ? { x: at.x, y: at.y + d } : { x: at.x + d, y: at.y };
		};
		return placeAround(nodes, edges, pinned, want, probe, gapX);
	}
	const ids = new Set(nodes.map((n) => n.id));
	// Cycles: a depth-first walk in input order (sources first, then whatever is left) finds the back-edges, those
	// pointing at a node still on the walk's stack. Ranking ignores them, so the forward order stays intact and the
	// layers do not shift; they are routed around the side by `routeEdge`.
	const outs = new Map<string, string[]>(nodes.map((n) => [n.id, []]));
	const hasIn = new Set<string>();
	for (const e of edges) if (ids.has(e.from) && ids.has(e.to) && e.from !== e.to) { outs.get(e.from)!.push(e.to); hasIn.add(e.to); }
	const preds = new Map<string, string[]>(nodes.map((n) => [n.id, []]));
	const state = new Map<string, 1 | 2>(); // 1 = on the stack, 2 = done
	const walk = (id: string) => {
		state.set(id, 1);
		for (const to of outs.get(id)!) {
			if (state.get(to) === 1) continue; // back-edge
			preds.get(to)!.push(id);
			if (!state.has(to)) walk(to);
		}
		state.set(id, 2);
	};
	for (const n of nodes) if (!hasIn.has(n.id) && !state.has(n.id)) walk(n.id);
	for (const n of nodes) if (!state.has(n.id)) walk(n.id);

	const layer = new Map<string, number>();
	const depth = (id: string): number => {
		if (layer.has(id)) return layer.get(id)!;
		const d = preds.get(id)!.reduce((m, p) => Math.max(m, depth(p) + 1), 0);
		layer.set(id, d);
		return d;
	};
	nodes.forEach((n) => depth(n.id));

	const cols: GraphNode[][] = [];
	for (const n of nodes) (cols[layer.get(n.id)!] ??= []).push(n);

	const order = new Map<string, number>();
	cols.forEach((col, ci) => {
		if (ci > 0) {
			const bary = (n: GraphNode) => {
				const ps = preds.get(n.id)!.map((p) => order.get(p)).filter((v): v is number => v != null);
				return ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : Infinity;
			};
			col.sort((a, b) => bary(a) - bary(b));
		}
		col.forEach((n, i) => order.set(n.id, i));
	});

	const w = (n: GraphNode) => n.width ?? NODE_W;
	const h = (n: GraphNode) => n.height ?? NODE_H;
	// rank gaps: gapX, or more where the labels of the edges crossing it need the room (their extent along the rank axis)
	const need = new Array<number>(cols.length).fill(0);
	for (const e of edges) {
		const a = layer.get(e.from), b = layer.get(e.to), size = labelSize(e, opts.edgeLabel);
		if (a == null || b == null || b <= a || !size) continue;
		const g = Math.floor((a + b - 1) / 2);
		need[g] = Math.max(need[g], (direction === 'LR' ? size.w : size.h) + LABEL_MARGIN * 2);
	}
	const pos = new Map<string, { x: number; y: number }>();
	const span = (col: GraphNode[]) => col.reduce((a, n) => a + (direction === 'LR' ? h(n) : w(n)) + gapY, -gapY);
	const tallest = Math.max(0, ...cols.filter(Boolean).map(span));
	let offset = 0;
	cols.forEach((col, ci) => {
		const colSize = col.reduce((m, n) => Math.max(m, direction === 'LR' ? w(n) : h(n)), 0);
		let cursor = (tallest - span(col)) / 2;
		for (const n of col) {
			pos.set(n.id, direction === 'LR' ? { x: offset, y: cursor } : { x: cursor, y: offset });
			cursor += (direction === 'LR' ? h(n) : w(n)) + gapY;
		}
		offset += colSize + Math.max(gapX, need[ci]);
	});
	return nodes.map((n) => ({ ...n, ...pos.get(n.id)! }));
}

/** Small deterministic PRNG (mulberry32) so layouts are reproducible for a given seed. */
function rng(seed: number) {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

const sizeOf = (n: GraphNode) => ({ w: n.width ?? NODE_W, h: n.height ?? NODE_H });

/** Valid, de-duplicated, non-loop edges as index pairs. */
function pairsOf(nodes: GraphNode[], edges: GraphEdge[]): [number, number][] {
	const idx = new Map(nodes.map((n, i) => [n.id, i]));
	const seen = new Set<string>();
	const out: [number, number][] = [];
	for (const e of edges) {
		const a = idx.get(e.from), b = idx.get(e.to);
		if (a == null || b == null || a === b) continue;
		const key = a < b ? `${a}:${b}` : `${b}:${a}`;
		if (seen.has(key)) continue;
		seen.add(key);
		out.push([a, b]);
	}
	return out;
}

/** Shift so the top-left of the bounding box is the origin and round to whole units. */
function normalise(nodes: GraphNode[], cx: Float64Array, cy: Float64Array): GraphNode[] {
	let x0 = Infinity, y0 = Infinity;
	nodes.forEach((n, i) => {
		const { w, h } = sizeOf(n);
		x0 = Math.min(x0, cx[i] - w / 2);
		y0 = Math.min(y0, cy[i] - h / 2);
	});
	return nodes.map((n, i) => {
		const { w, h } = sizeOf(n);
		return { ...n, x: Math.round(cx[i] - w / 2 - x0), y: Math.round(cy[i] - h / 2 - y0) };
	});
}

/**
 * Force-directed layout (Fruchterman-Reingold). Deterministic for a given `seed`; repulsion is
 * computed through a uniform grid so large graphs (1000+ nodes) stay fast. Ends with a rectangle
 * overlap-removal pass. Returns new node objects.
 *
 * `pin` (node ids) makes it incremental: pinned nodes stay exactly where they are (still pushing and pulling
 * the rest), new nodes start next to their neighbours and settle around them; the result is not re-centred.
 */
export function forceLayout(
	nodes: GraphNode[],
	edges: GraphEdge[],
	opts: { iterations?: number; seed?: number; spacing?: number; gravity?: number; pin?: Iterable<string>; labelLines?: number } = {}
): GraphNode[] {
	return withCardHeights(nodes, opts.labelLines, (sized) => force(sized, edges, opts));
}

function force(nodes: GraphNode[], edges: GraphEdge[], opts: { iterations?: number; seed?: number; spacing?: number; gravity?: number; pin?: Iterable<string> }): GraphNode[] {
	const n = nodes.length;
	if (!n) return [];
	const { seed = 1, spacing = 260, gravity = 0.02 } = opts;
	const iterations = opts.iterations ?? (n > 400 ? 120 : n > 150 ? 220 : 300);
	const rand = rng(seed);
	const k = spacing;
	const pairs = pairsOf(nodes, edges);
	const pin = pinnedIn(nodes, opts.pin);
	const fixed = nodes.map((nd) => !!pin?.has(nd.id));
	const px = new Float64Array(n), py = new Float64Array(n);
	let gx0 = 0, gy0 = 0; // gravity pulls towards the pinned nodes' centroid (the origin on a fresh layout)
	if (pin) {
		let c = 0;
		nodes.forEach((nd, i) => { if (fixed[i]) { px[i] = nd.x + sizeOf(nd).w / 2; py[i] = nd.y + sizeOf(nd).h / 2; gx0 += px[i]; gy0 += py[i]; c++; } });
		gx0 /= c; gy0 /= c;
		// new nodes start beside the neighbours that are already placed, a few rounds so chains of new nodes follow
		const adj: number[][] = nodes.map(() => []);
		for (const [a, b] of pairs) { adj[a].push(b); adj[b].push(a); }
		const done = [...fixed];
		let left = fixed.filter((f) => !f).length, fresh = 0;
		while (left) {
			const ready = nodes.map((_, i) => i).filter((i) => !done[i] && adj[i].some((j) => done[j]));
			const batch = ready.length ? ready : [done.indexOf(false)];
			for (const i of batch) {
				const near = adj[i].filter((j) => done[j]);
				if (near.length) {
					px[i] = near.reduce((a, j) => a + px[j], 0) / near.length + (rand() - 0.5) * k * 0.6;
					py[i] = near.reduce((a, j) => a + py[j], 0) / near.length + (rand() - 0.5) * k * 0.6;
				} else {
					const r = k * 0.55 * Math.sqrt(++fresh + 1), a = fresh * 2.399963;
					px[i] = gx0 + r * Math.cos(a);
					py[i] = gy0 + r * Math.sin(a);
				}
				done[i] = true; left--;
			}
		}
	} else for (let i = 0; i < n; i++) {
		// phyllotaxis start: even coverage, seeded jitter breaks symmetry
		const r = k * 0.55 * Math.sqrt(i + 1), a = i * 2.399963 + (rand() - 0.5) * 0.4;
		px[i] = r * Math.cos(a);
		py[i] = r * Math.sin(a);
	}
	const dx = new Float64Array(n), dy = new Float64Array(n);
	const cutoff = k * 2.5;
	const t0 = pin ? k * 0.5 : k * 1.5;
	for (let it = 0; it < iterations; it++) {
		dx.fill(0); dy.fill(0);
		const grid = new Map<number, number[]>();
		for (let i = 0; i < n; i++) {
			const key = Math.floor(px[i] / cutoff) * 100003 + Math.floor(py[i] / cutoff);
			const cell = grid.get(key);
			if (cell) cell.push(i); else grid.set(key, [i]);
		}
		for (let i = 0; i < n; i++) {
			const gx = Math.floor(px[i] / cutoff), gy = Math.floor(py[i] / cutoff);
			for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
				const cell = grid.get((gx + ox) * 100003 + gy + oy);
				if (!cell) continue;
				for (const j of cell) {
					if (j <= i) continue;
					let ex = px[i] - px[j], ey = py[i] - py[j];
					let d = Math.hypot(ex, ey);
					if (d < 0.01) { ex = rand() - 0.5; ey = rand() - 0.5; d = Math.hypot(ex, ey) || 1; }
					if (d > cutoff) continue;
					const f = (k * k) / d / d; // k² / d, divided by d for the unit vector
					dx[i] += ex * f; dy[i] += ey * f;
					dx[j] -= ex * f; dy[j] -= ey * f;
				}
			}
		}
		for (const [a, b] of pairs) {
			const ex = px[a] - px[b], ey = py[a] - py[b];
			const f = (Math.hypot(ex, ey) || 0.01) / k; // d² / k, divided by d
			dx[a] -= ex * f; dy[a] -= ey * f;
			dx[b] += ex * f; dy[b] += ey * f;
		}
		const t = t0 * (1 - it / iterations) + 1;
		for (let i = 0; i < n; i++) {
			if (fixed[i]) continue;
			dx[i] -= (px[i] - gx0) * gravity;
			dy[i] -= (py[i] - gy0) * gravity;
			const len = Math.hypot(dx[i], dy[i]) || 1;
			const step = Math.min(len, t);
			px[i] += (dx[i] / len) * step;
			py[i] += (dy[i] / len) * step;
		}
	}
	removeOverlaps(nodes, px, py, 16, pin ? fixed : undefined);
	if (!pin) return normalise(nodes, px, py);
	return nodes.map((nd, i) => (fixed[i] ? { ...nd } : { ...nd, x: Math.round(px[i] - sizeOf(nd).w / 2), y: Math.round(py[i] - sizeOf(nd).h / 2) }));
}

/** Push apart any rectangles that still overlap (grid-accelerated, bounded passes). */
function removeOverlaps(nodes: GraphNode[], px: Float64Array, py: Float64Array, pad = 16, fixed?: boolean[]) {
	const n = nodes.length;
	const sz = nodes.map(sizeOf);
	const cell = Math.max(...sz.map((s) => Math.max(s.w, s.h))) + pad;
	for (let pass = 0; pass < 40; pass++) {
		const grid = new Map<number, number[]>();
		for (let i = 0; i < n; i++) {
			const key = Math.floor(px[i] / cell) * 100003 + Math.floor(py[i] / cell);
			const c = grid.get(key);
			if (c) c.push(i); else grid.set(key, [i]);
		}
		let moved = false;
		for (let i = 0; i < n; i++) {
			const gx = Math.floor(px[i] / cell), gy = Math.floor(py[i] / cell);
			for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
				for (const j of grid.get((gx + ox) * 100003 + gy + oy) ?? []) {
					if (j <= i) continue;
					const ex = px[j] - px[i], ey = py[j] - py[i];
					const px2 = (sz[i].w + sz[j].w) / 2 + pad - Math.abs(ex), py2 = (sz[i].h + sz[j].h) / 2 + pad - Math.abs(ey);
					if (px2 <= 0 || py2 <= 0) continue;
						if (fixed?.[i] && fixed[j]) continue; // two pinned nodes stay put, even when they overlap
					moved = true;
					const wi = fixed?.[j] ? 2 : fixed?.[i] ? 0 : 1, wj = fixed?.[i] ? 2 : fixed?.[j] ? 0 : 1; // the free one takes the whole push
					if (px2 < py2) { const s = (ex >= 0 ? 1 : -1) * (px2 / 2 + 0.5); px[i] -= s * wi; px[j] += s * wj; }
					else { const s = (ey >= 0 ? 1 : -1) * (py2 / 2 + 0.5); py[i] -= s * wi; py[j] += s * wj; }
				}
			}
		}
		if (!moved) break;
	}
}

/**
 * Radial layout: the `root` (default: the first node with no incoming edge) in the centre, every
 * other node on a ring by its distance from the root (edges treated as undirected). Subtrees get
 * angular wedges proportional to their leaf count; unreachable components hang off the root.
 *
 * `pin` (node ids) makes it incremental: pinned nodes keep their position and every other node is placed on the
 * far side of its placed neighbour (away from the pinned nodes' centre), siblings fanned out around it.
 */
export function radialLayout(
	nodes: GraphNode[],
	edges: GraphEdge[],
	opts: { root?: string; ringGap?: number; spacing?: number; pin?: Iterable<string>; labelLines?: number } = {}
): GraphNode[] {
	return withCardHeights(nodes, opts.labelLines, (sized) => radial(sized, edges, opts));
}

function radial(nodes: GraphNode[], edges: GraphEdge[], opts: { root?: string; ringGap?: number; spacing?: number; pin?: Iterable<string> }): GraphNode[] {
	const n = nodes.length;
	if (!n) return [];
	const { ringGap = 240, spacing = 200 } = opts;
	const pinned = pinnedIn(nodes, opts.pin);
	if (pinned) {
		const pn = nodes.filter((nd) => pinned.has(nd.id));
		const gx = pn.reduce((a, nd) => a + nd.x + sizeOf(nd).w / 2, 0) / pn.length, gy = pn.reduce((a, nd) => a + nd.y + sizeOf(nd).h / 2, 0) / pn.length;
		const delta = spacing / ringGap;
		const want = (nd: GraphNode, placed: GraphNode[], sibling: number): Place => {
			const c = { x: placed[0].x + sizeOf(placed[0]).w / 2, y: placed[0].y + sizeOf(placed[0]).h / 2 };
			const away = Math.hypot(c.x - gx, c.y - gy) > 1;
			const base = away ? Math.atan2(c.y - gy, c.x - gx) : 0;
			const a = base + (away ? (sibling % 2 ? 1 : -1) * Math.ceil(sibling / 2) * delta : sibling * 2.399963);
			const s = sizeOf(nd);
			return { x: c.x + ringGap * Math.cos(a) - s.w / 2, y: c.y + ringGap * Math.sin(a) - s.h / 2 };
		};
		const probe = (k: number, at: Place, nd: GraphNode): Place => {
			const s = sizeOf(nd), cx = at.x + s.w / 2 - gx, cy = at.y + s.h / 2 - gy, d = Math.hypot(cx, cy) || 1;
			return { x: at.x + (cx / d) * 60 * k, y: at.y + (cy / d) * 60 * k };
		};
		return placeAround(nodes, edges, pinned, want, probe, ringGap);
	}
	const adj: number[][] = nodes.map(() => []);
	const hasIn = new Array<boolean>(n).fill(false);
	for (const [a, b] of pairsOf(nodes, edges)) { adj[a].push(b); adj[b].push(a); }
	const idx = new Map(nodes.map((nd, i) => [nd.id, i]));
	for (const e of edges) { const t = idx.get(e.to); if (t != null && e.from !== e.to) hasIn[t] = true; }
	let root = opts.root != null ? idx.get(opts.root) : undefined;
	if (root == null) root = hasIn.findIndex((v) => !v);
	if (root < 0) root = 0;

	const parent = new Array<number>(n).fill(-1), depth = new Array<number>(n).fill(-1), order: number[] = [];
	const bfs = (start: number, d0: number, p: number) => {
		parent[start] = p; depth[start] = d0; order.push(start);
		for (let qi = order.length - 1; qi < order.length; qi++) {
			const u = order[qi];
			for (const v of adj[u]) if (depth[v] < 0) { depth[v] = depth[u] + 1; parent[v] = u; order.push(v); }
		}
	};
	bfs(root, 0, -1);
	for (let i = 0; i < n; i++) if (depth[i] < 0) bfs(i, 1, root);

	const kids: number[][] = nodes.map(() => []);
	for (const i of order) if (parent[i] >= 0) kids[parent[i]].push(i);
	const leaves = new Array<number>(n).fill(0);
	for (let qi = order.length - 1; qi >= 0; qi--) {
		const u = order[qi];
		if (!kids[u].length) leaves[u] = 1;
		if (parent[u] >= 0) leaves[parent[u]] += leaves[u];
	}
	const lo = new Array<number>(n).fill(0), hi = new Array<number>(n).fill(0);
	hi[root] = Math.PI * 2;
	for (const u of order) {
		let a = lo[u];
		for (const c of kids[u]) { lo[c] = a; a += ((hi[u] - lo[u]) * leaves[c]) / leaves[u]; hi[c] = a; }
	}
	const maxD = depth.reduce((m, d) => Math.max(m, d), 0), count = new Array<number>(maxD + 1).fill(0);
	for (const d of depth) count[d]++;
	const radius = new Array<number>(maxD + 1).fill(0);
	for (let d = 1; d <= maxD; d++) radius[d] = Math.max(radius[d - 1] + ringGap, (count[d] * spacing) / (Math.PI * 2));

	const cx = new Float64Array(n), cy = new Float64Array(n);
	for (let i = 0; i < n; i++) {
		const a = (lo[i] + hi[i]) / 2, r = radius[depth[i]];
		cx[i] = r * Math.cos(a);
		cy[i] = r * Math.sin(a);
	}
	return normalise(nodes, cx, cy);
}
