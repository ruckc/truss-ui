import { NODE_H, NODE_W, type GraphEdge, type GraphNode } from './types.js';

/**
 * Layered (Sugiyama-lite) auto layout: longest-path layering, one barycenter sweep to
 * reduce crossings, columns centred vertically. Cycle-safe. Returns new node objects.
 */
export function autoLayout(
	nodes: GraphNode[],
	edges: GraphEdge[],
	opts: { gapX?: number; gapY?: number; direction?: 'LR' | 'TB' } = {}
): GraphNode[] {
	const { gapX = 90, gapY = 28, direction = 'LR' } = opts;
	const ids = new Set(nodes.map((n) => n.id));
	const preds = new Map<string, string[]>(nodes.map((n) => [n.id, []]));
	for (const e of edges) if (ids.has(e.from) && ids.has(e.to) && e.from !== e.to) preds.get(e.to)!.push(e.from);

	const layer = new Map<string, number>();
	const visiting = new Set<string>();
	const depth = (id: string): number => {
		if (layer.has(id)) return layer.get(id)!;
		if (visiting.has(id)) return 0; // break cycles
		visiting.add(id);
		const d = preds.get(id)!.reduce((m, p) => Math.max(m, depth(p) + 1), 0);
		visiting.delete(id);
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
	const pos = new Map<string, { x: number; y: number }>();
	const span = (col: GraphNode[]) => col.reduce((a, n) => a + (direction === 'LR' ? h(n) : w(n)) + gapY, -gapY);
	const tallest = Math.max(0, ...cols.filter(Boolean).map(span));
	let offset = 0;
	cols.forEach((col) => { // forEach skips the holes a cycle can leave in `cols`
		const colSize = col.reduce((m, n) => Math.max(m, direction === 'LR' ? w(n) : h(n)), 0);
		let cursor = (tallest - span(col)) / 2;
		for (const n of col) {
			pos.set(n.id, direction === 'LR' ? { x: offset, y: cursor } : { x: cursor, y: offset });
			cursor += (direction === 'LR' ? h(n) : w(n)) + gapY;
		}
		offset += colSize + gapX;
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
 */
export function forceLayout(
	nodes: GraphNode[],
	edges: GraphEdge[],
	opts: { iterations?: number; seed?: number; spacing?: number; gravity?: number } = {}
): GraphNode[] {
	const n = nodes.length;
	if (!n) return [];
	const { seed = 1, spacing = 260, gravity = 0.02 } = opts;
	const iterations = opts.iterations ?? (n > 400 ? 120 : n > 150 ? 220 : 300);
	const rand = rng(seed);
	const k = spacing;
	const pairs = pairsOf(nodes, edges);
	const px = new Float64Array(n), py = new Float64Array(n);
	for (let i = 0; i < n; i++) {
		// phyllotaxis start: even coverage, seeded jitter breaks symmetry
		const r = k * 0.55 * Math.sqrt(i + 1), a = i * 2.399963 + (rand() - 0.5) * 0.4;
		px[i] = r * Math.cos(a);
		py[i] = r * Math.sin(a);
	}
	const dx = new Float64Array(n), dy = new Float64Array(n);
	const cutoff = k * 2.5;
	const t0 = k * 1.5;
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
			dx[i] -= px[i] * gravity;
			dy[i] -= py[i] * gravity;
			const len = Math.hypot(dx[i], dy[i]) || 1;
			const step = Math.min(len, t);
			px[i] += (dx[i] / len) * step;
			py[i] += (dy[i] / len) * step;
		}
	}
	removeOverlaps(nodes, px, py);
	return normalise(nodes, px, py);
}

/** Push apart any rectangles that still overlap (grid-accelerated, bounded passes). */
function removeOverlaps(nodes: GraphNode[], px: Float64Array, py: Float64Array, pad = 16) {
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
					moved = true;
					if (px2 < py2) { const s = (ex >= 0 ? 1 : -1) * (px2 / 2 + 0.5); px[i] -= s; px[j] += s; }
					else { const s = (ey >= 0 ? 1 : -1) * (py2 / 2 + 0.5); py[i] -= s; py[j] += s; }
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
 */
export function radialLayout(
	nodes: GraphNode[],
	edges: GraphEdge[],
	opts: { root?: string; ringGap?: number; spacing?: number } = {}
): GraphNode[] {
	const n = nodes.length;
	if (!n) return [];
	const { ringGap = 240, spacing = 200 } = opts;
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
