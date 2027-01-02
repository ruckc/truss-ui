// Automatic layouts for a Network (#447, P2). Pure and DOM-free: the same code runs in the layout worker (layout-worker.ts) and, where no
// worker can start, on the main thread. Every algorithm is deterministic: the only randomness is a generator seeded from the input.
import { CLEAR } from './geometry.js';
import type { Id, LayoutKind } from './types.js';

/**
 * One entity as a layout sees it. `x`/`y` is where its links attach (the shape's centre); `l`, `t`, `r`, `b` are the edges of the box it
 * takes (shape, label and rows) relative to that point. A theme line (`line`) is a horizontal line at `y`: never an obstacle.
 */
export type LayoutNode = {
	id: Id;
	x: number;
	y: number;
	l: number;
	t: number;
	r: number;
	b: number;
	/** 0: fixed (an obstacle), 1: moves freely, 2: moves vertically only (a timed item on a time axis, a theme line). */
	move: 0 | 1 | 2;
	line?: boolean;
	/** grouped: the group key. */
	group?: string;
};

/**
 * A link by node index, from `a` to `b`. `ax` / `bx`: where it meets a theme line end, if the link says. `gap`: the least line that must
 * show between the two outlines (a labelled link: its label's box and a stub of line on each side), in chart units.
 */
export type LayoutEdge = { id?: Id; a: number; b: number; ax?: number; bx?: number; gap?: number };

export type LayoutRequest = {
	kind: LayoutKind;
	nodes: LayoutNode[];
	edges: LayoutEdge[];
	roots?: Id[];
	direction?: 'down' | 'up' | 'right' | 'left';
	/** The gap between neighbours, in chart units (default 48). */
	spacing?: number;
	/** The room kept between a link and an entity it does not belong to (default 12). */
	clearance?: number;
	/** The random seed (default: derived from the request). */
	seed?: number;
};

/** New anchor positions for every node (fixed ones unchanged), and how long the computation took. */
export type LayoutResult = { x: number[]; y: number[]; ms: number };

export type Readability = {
	/** Link and entity pairs where the link runs behind (through the box of) an entity that is not one of its ends. */
	linkOverlaps: number;
	/** Pairs of links that cross (links sharing an end never count). */
	crossings: number;
	/** Pairs of entities whose boxes overlap. */
	entityOverlaps: number;
	/** Each link-behind-entity pair, as [link id or index, entity id]. */
	pairs: [string, Id][];
};

/* ───────────── small helpers ───────────── */

/** mulberry32: a small, fast, seeded generator. */
export function rng(seed: number) {
	let a = seed | 0;
	return () => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** A seed from the input itself: the same document and options always give the same result. */
export function seedOf(req: LayoutRequest): number {
	let h = 2166136261;
	const mix = (s: string) => {
		for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
	};
	mix(req.kind);
	for (const n of req.nodes) mix(`${n.id}|${n.move}`);
	mix(String(req.edges.length));
	return h >>> 0;
}

/** Whether segment (x1,y1)-(x2,y2) meets the rectangle [rx0,ry0]-[rx1,ry1] (Liang-Barsky clipping, without allocating). */
export function segRect(x1: number, y1: number, x2: number, y2: number, rx0: number, ry0: number, rx1: number, ry1: number): boolean {
	// quick rejection by bounding boxes
	if (Math.max(x1, x2) < rx0 || Math.min(x1, x2) > rx1 || Math.max(y1, y2) < ry0 || Math.min(y1, y2) > ry1) return false;
	const dx = x2 - x1;
	const dy = y2 - y1;
	let t0 = 0;
	let t1 = 1;
	// the four edges in turn: p is the direction along the edge's normal, q the distance inside it
	for (let e = 0; e < 4; e++) {
		const p = e === 0 ? -dx : e === 1 ? dx : e === 2 ? -dy : dy;
		const q = e === 0 ? x1 - rx0 : e === 1 ? rx1 - x1 : e === 2 ? y1 - ry0 : ry1 - y1;
		if (p === 0) {
			if (q < 0) return false;
			continue;
		}
		const r = q / p;
		if (p < 0) {
			if (r > t1) return false;
			if (r > t0) t0 = r;
		} else {
			if (r < t0) return false;
			if (r < t1) t1 = r;
		}
	}
	return t0 <= t1;
}

const orient = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
/** Whether two segments cross properly (touching at an end or lying on one line does not count). */
export function segSeg(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number): boolean {
	const d1 = orient(cx, cy, dx, dy, ax, ay);
	const d2 = orient(cx, cy, dx, dy, bx, by);
	const d3 = orient(ax, ay, bx, by, cx, cy);
	const d4 = orient(ax, ay, bx, by, dx, dy);
	return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/** The area a grid covers: [x0, y0, x1, y1]. Points outside fall in its edge cells (still found, only less selectively). */
type World = [number, number, number, number];

/**
 * A uniform grid of boxes by integer id over a fixed area (dense cells: no hashing on the hot path), with updates (an item moved leaves its
 * old cells) and de-duplicated queries. Items spanning too many cells are kept in a list checked every time.
 */
class Grid {
	private lists: (number[] | undefined)[];
	private cols: number;
	private rows: number;
	private cell: number;
	private ox: number;
	private oy: number;
	private big = new Set<number>();
	private span: Int32Array;
	private seen: Uint32Array;
	private stamp = 0;
	constructor(cell: number, size: number, world: World) {
		const w = Math.max(1, world[2] - world[0]);
		const h = Math.max(1, world[3] - world[1]);
		// at most about a million cells
		this.cell = Math.max(cell, Math.sqrt((w * h) / 1e6));
		this.cols = Math.max(1, Math.ceil(w / this.cell));
		this.rows = Math.max(1, Math.ceil(h / this.cell));
		this.ox = world[0];
		this.oy = world[1];
		this.lists = new Array(this.cols * this.rows);
		this.seen = new Uint32Array(Math.max(1, size));
		this.span = new Int32Array(Math.max(1, size) * 4).fill(-1);
	}
	private ci(x: number) {
		const k = Math.floor((x - this.ox) / this.cell);
		return k < 0 ? 0 : k >= this.cols ? this.cols - 1 : k;
	}
	private cj(y: number) {
		const k = Math.floor((y - this.oy) / this.cell);
		return k < 0 ? 0 : k >= this.rows ? this.rows - 1 : k;
	}
	add(id: number, x0: number, y0: number, x1: number, y1: number) {
		this.remove(id);
		const i0 = this.ci(x0);
		const j0 = this.cj(y0);
		const i1 = this.ci(x1);
		const j1 = this.cj(y1);
		if ((i1 - i0 + 1) * (j1 - j0 + 1) > 256) {
			this.big.add(id);
			return;
		}
		const o = id * 4;
		this.span[o] = i0;
		this.span[o + 1] = j0;
		this.span[o + 2] = i1;
		this.span[o + 3] = j1;
		for (let i = i0; i <= i1; i++)
			for (let j = j0; j <= j1; j++) {
				const k = i * this.rows + j;
				const list = this.lists[k];
				if (list) list.push(id);
				else this.lists[k] = [id];
			}
	}
	remove(id: number) {
		if (this.big.delete(id)) return;
		const o = id * 4;
		const i0 = this.span[o];
		if (i0 < 0) return;
		const j0 = this.span[o + 1];
		const i1 = this.span[o + 2];
		const j1 = this.span[o + 3];
		for (let i = i0; i <= i1; i++)
			for (let j = j0; j <= j1; j++) {
				const list = this.lists[i * this.rows + j]!;
				const at = list.indexOf(id);
				list[at] = list[list.length - 1];
				list.pop();
			}
		this.span[o] = -1;
	}
	/** Calls `fn` for each item `query` finds (not on hot paths: it allocates). */
	each(x0: number, y0: number, x1: number, y1: number, fn: (id: number) => void) {
		const out: number[] = [];
		const n = this.query(x0, y0, x1, y1, out);
		for (let q = 0; q < n; q++) fn(out[q]);
	}
	/** Fills `out` with each item whose cells meet the box (and every large item), once; returns how many. */
	query(x0: number, y0: number, x1: number, y1: number, out: number[]): number {
		if (++this.stamp === 0xffffffff) {
			this.seen.fill(0);
			this.stamp = 1;
		}
		const s = this.stamp;
		const seen = this.seen;
		const rows = this.rows;
		const lists = this.lists;
		let n = 0;
		const i0 = this.ci(x0);
		const j0 = this.cj(y0);
		const i1 = this.ci(x1);
		const j1 = this.cj(y1);
		for (let i = i0; i <= i1; i++)
			for (let j = j0; j <= j1; j++) {
				const list = lists[i * rows + j];
				if (!list) continue;
				for (let q = 0; q < list.length; q++) {
					const id = list[q];
					if (seen[id] !== s) {
						seen[id] = s;
						out[n++] = id;
					}
				}
			}
		for (const id of this.big)
			if (seen[id] !== s) {
				seen[id] = s;
				out[n++] = id;
			}
		return n;
	}
}

/* ───────────── the working state ───────────── */

/** Node positions, links and the geometry every pass shares. */
class State {
	n: number;
	X: Float64Array;
	Y: Float64Array;
	/** Box edges relative to the anchor. */
	L: Float64Array;
	T: Float64Array;
	R: Float64Array;
	B: Float64Array;
	line: Uint8Array;
	movable: number[];
	/**
	 * Nodes a pass left where they were because they already read as well as it would leave them (force's `unlessReadable`): the passes
	 * after it (stretch, separate, the readability pass) leave them alone too, so a second run moves nothing. A move clears the mark.
	 */
	kept: Uint8Array;
	inc: number[][];
	spacing: number;
	clearance: number;
	rand: () => number;
	/** Typical node radius. */
	r0: number;
	/** The area grids cover: the nodes, with room around them to move into. */
	world: World;
	/** The last link ends `seg` computed. */
	ax = 0;
	ay = 0;
	bx = 0;
	by = 0;
	constructor(
		public req: LayoutRequest,
		public nodes: LayoutNode[] = req.nodes.slice(),
		public edges: LayoutEdge[] = req.edges.filter((e) => e.a !== e.b && e.a >= 0 && e.b >= 0 && e.a < req.nodes.length && e.b < req.nodes.length)
	) {
		this.n = nodes.length;
		const num = (v: number) => (Number.isFinite(v) ? v : 0);
		this.X = Float64Array.from(nodes, (p) => num(p.x));
		this.Y = Float64Array.from(nodes, (p) => num(p.y));
		this.L = Float64Array.from(nodes, (p) => num(p.l));
		this.T = Float64Array.from(nodes, (p) => num(p.t));
		this.R = Float64Array.from(nodes, (p) => num(p.r));
		this.B = Float64Array.from(nodes, (p) => num(p.b));
		this.line = Uint8Array.from(nodes, (p) => (p.line ? 1 : 0));
		this.movable = nodes.map((p, i) => (p.move ? i : -1)).filter((i) => i >= 0);
		this.kept = new Uint8Array(this.n);
		this.inc = nodes.map(() => []);
		this.edges.forEach((e, k) => {
			this.inc[e.a].push(k);
			this.inc[e.b].push(k);
		});
		this.spacing = req.spacing && req.spacing > 0 ? req.spacing : 48;
		this.clearance = req.clearance !== undefined && req.clearance >= 0 ? req.clearance : 12;
		this.rand = rng(req.seed ?? seedOf(req));
		let sum = 0;
		let count = 0;
		for (let i = 0; i < this.n; i++)
			if (!this.line[i]) {
				sum += this.radius(i);
				count++;
			}
		this.r0 = count ? sum / count : 40;
		let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
		for (let i = 0; i < this.n; i++) {
			x0 = Math.min(x0, this.X[i] + this.L[i]);
			y0 = Math.min(y0, this.Y[i] + this.T[i]);
			x1 = Math.max(x1, this.X[i] + this.R[i]);
			y1 = Math.max(y1, this.Y[i] + this.B[i]);
		}
		if (!this.n) [x0, y0, x1, y1] = [0, 0, 1, 1];
		const m = Math.max(1000, (x1 - x0) / 4, (y1 - y0) / 4);
		this.world = [x0 - m, y0 - m, x1 + m, y1 + m];
	}
	radius(i: number) {
		return Math.max(this.R[i] - this.L[i], this.B[i] - this.T[i]) / 2;
	}
	/**
	 * How much line link `k` lacks (its `gap` less the line drawn between the two boxes, along the line between their anchors), or 0. Links to a theme line, and links without a gap, never lack any.
	 */
	short(k: number): number {
		const e = this.edges[k];
		if (!e.gap || this.line[e.a] || this.line[e.b]) return 0;
		const vx = this.X[e.b] - this.X[e.a];
		const vy = this.Y[e.b] - this.Y[e.a];
		const d = Math.hypot(vx, vy);
		if (d < 1e-9) return e.gap;
		const [ux, uy] = [vx / d, vy / d];
		// where the drawn line starts: the box grown by the room a line end keeps from an outline (CLEAR), as `clip` does
		const out = (i: number, x: number, y: number) =>
			Math.min(x > 1e-9 ? (this.R[i] + CLEAR) / x : x < -1e-9 ? (this.L[i] - CLEAR) / x : Infinity, y > 1e-9 ? (this.B[i] + CLEAR) / y : y < -1e-9 ? (this.T[i] - CLEAR) / y : Infinity);
		return Math.max(0, e.gap - (d - out(e.a, ux, uy) - out(e.b, -ux, -uy)));
	}
	/** Sets `ax`, `ay`, `bx`, `by` to the ends of link `k`: a theme line end where the link says, else under the other end. */
	seg(k: number) {
		const e = this.edges[k];
		const la = this.line[e.a];
		const lb = this.line[e.b];
		let ax = this.X[e.a];
		let bx = this.X[e.b];
		if (la && lb) {
			ax = e.ax ?? e.bx ?? 0;
			bx = e.bx ?? ax;
		} else if (la) ax = e.ax ?? bx;
		else if (lb) bx = e.bx ?? ax;
		this.ax = ax;
		this.ay = this.Y[e.a];
		this.bx = bx;
		this.by = this.Y[e.b];
	}
	set(i: number, x: number, y: number) {
		if (this.nodes[i].move !== 2) this.X[i] = x;
		this.Y[i] = y;
	}
	ends(k: number): [number, number, number, number] {
		this.seg(k);
		return [this.ax, this.ay, this.bx, this.by];
	}
	/** Whether the segment meets node `j`'s box grown by `pad`. */
	hits(ax: number, ay: number, bx: number, by: number, j: number, pad: number) {
		return segRect(ax, ay, bx, by, this.X[j] + this.L[j] - pad, this.Y[j] + this.T[j] - pad, this.X[j] + this.R[j] + pad, this.Y[j] + this.B[j] + pad);
	}
	/** A grid of the solid nodes' boxes (grown by `pad`). */
	nodeGrid(pad: number): Grid {
		const g = new Grid(Math.max(32, this.r0 * 2), this.n, this.world);
		for (let i = 0; i < this.n; i++) if (!this.line[i]) this.indexNode(g, i, pad);
		return g;
	}
	indexNode(g: Grid, i: number, pad: number) {
		g.add(i, this.X[i] + this.L[i] - pad, this.Y[i] + this.T[i] - pad, this.X[i] + this.R[i] + pad, this.Y[i] + this.B[i] + pad);
	}
	edgeGrid(): Grid {
		const g = new Grid(Math.max(32, this.r0 * 2), this.edges.length, this.world);
		for (let k = 0; k < this.edges.length; k++) this.indexEdge(g, k);
		return g;
	}
	indexEdge(g: Grid, k: number) {
		this.seg(k);
		g.add(k, Math.min(this.ax, this.bx), Math.min(this.ay, this.by), Math.max(this.ax, this.bx), Math.max(this.ay, this.by));
	}
}

const shares = (e: LayoutEdge, f: LayoutEdge) => f.a === e.a || f.a === e.b || f.b === e.a || f.b === e.b;

/* ───────────── readability: the metric and the post-pass ───────────── */

/**
 * Counts what makes a chart hard to read: links that run behind an entity they do not belong to (with `clearance` chart units of room
 * around each entity), pairs of links that cross, and entities that overlap. Theme lines are lines, not boxes: they are never an obstacle.
 */
export function readability(nodes: LayoutNode[], edges: LayoutEdge[], clearance = 0): Readability {
	const s = new State({ kind: 'force', nodes, edges, clearance });
	const out: Readability = { linkOverlaps: 0, crossings: 0, entityOverlaps: 0, pairs: [] };
	const ng = s.nodeGrid(clearance);
	const eg = s.edgeGrid();
	const buf: number[] = [];
	for (let k = 0; k < s.edges.length; k++) {
		const e = s.edges[k];
		s.seg(k);
		const { ax, ay, bx, by } = s;
		let n = ng.query(Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by), buf);
		for (let q = 0; q < n; q++) {
			const j = buf[q];
			if (j === e.a || j === e.b || !s.hits(ax, ay, bx, by, j, clearance)) continue;
			out.linkOverlaps++;
			out.pairs.push([e.id ?? String(k), nodes[j].id]);
		}
		n = eg.query(Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by), buf);
		for (let q = 0; q < n; q++) {
			const o = buf[q];
			if (o <= k || shares(e, s.edges[o])) continue;
			s.seg(o);
			if (segSeg(ax, ay, bx, by, s.ax, s.ay, s.bx, s.by)) out.crossings++;
		}
	}
	for (let i = 0; i < s.n; i++) {
		if (s.line[i]) continue;
		const [x0, y0, x1, y1] = [s.X[i] + s.L[i], s.Y[i] + s.T[i], s.X[i] + s.R[i], s.Y[i] + s.B[i]];
		const n = ng.query(x0, y0, x1, y1, buf);
		for (let q = 0; q < n; q++) {
			const j = buf[q];
			if (j > i && x0 < s.X[j] + s.R[j] && s.X[j] + s.L[j] < x1 && y0 < s.Y[j] + s.B[j] && s.Y[j] + s.T[j] < y1) out.entityOverlaps++;
		}
	}
	return out;
}

/**
 * The readability post-pass. Every movable entity that overlaps another, sits on a link it does not belong to, or has a link running behind
 * an unrelated entity is moved to the nearest place (rings around where it is, and around its neighbours) where that count is lowest. A move
 * only ever lowers the count of problems involving the moved entity, so the total goes down round after round. The work is bounded: a
 * budget of candidate positions is shared by every search.
 */
class Tidy {
	private ng: Grid;
	private eg: Grid;
	private c: number;
	private bufA: number[] = [];
	private bufB: number[] = [];
	budget: number;
	/** The free part (by `group`) whose nodes and links are left out of every count, or -1. */
	private skip = -1;
	/**
	 * With `group` (a free part per node, or -1), an entity keeps `gap` (rather than the clearance) from the entities of other free parts.
	 */
	constructor(
		private s: State,
		private group?: Int32Array,
		private gap = 0
	) {
		this.c = s.clearance;
		this.ng = s.nodeGrid(0);
		this.eg = s.edgeGrid();
		this.budget = Math.min(60000, 20000 + s.movable.length * 60);
	}
	/**
	 * Leaves node `i`'s free part out of the counts (or none, for -1): while the part moves as a block its own overlaps and crossings
	 * stay the same, so they need not be counted, nor its nodes and links indexed again at every offset tried.
	 */
	only(i: number) {
		this.skip = i >= 0 && this.group ? this.group[i] : -1;
	}
	/** Node `i` moved: its box and its links are indexed again. */
	moved(i: number) {
		const s = this.s;
		if (!s.line[i]) s.indexNode(this.ng, i, 0);
		for (const k of s.inc[i]) s.indexEdge(this.eg, k);
	}
	/**
	 * Problems involving node `i` if it stood at (x, y): an overlap weighs 3, a link behind an entity 2. Counting stops once it reaches
	 * `limit` (a candidate that cannot beat the best so far needs no exact count).
	 */
	cost(i: number, x: number, y: number, limit = Infinity): number {
		const s = this.s;
		const ox = s.X[i];
		const oy = s.Y[i];
		s.X[i] = x;
		s.Y[i] = y;
		this.budget--;
		const cost = this.count(i, x, y, limit);
		s.X[i] = ox;
		s.Y[i] = oy;
		return cost;
	}
	/** Whether node `i` overlaps no other entity where it stands (with room between, as `cost` counts it). */
	clear(i: number): boolean {
		return !this.crowd(i, this.s.X[i], this.s.Y[i], 1);
	}
	/** Overlaps of node `i` standing at (x, y) with other entities, weighing 3 each, up to `limit`. */
	private crowd(i: number, x: number, y: number, limit: number): number {
		const s = this.s;
		const c = this.c;
		let cost = 0;
		const A = this.bufA;
		// other entities overlapping this one (with room between: more from another free part)
		const gi = this.group ? this.group[i] : -1;
		const g = gi >= 0 ? Math.max(c, this.gap) : c;
		const n = this.ng.query(x + s.L[i] - g, y + s.T[i] - g, x + s.R[i] + g, y + s.B[i] + g, A);
		for (let q = 0; q < n; q++) {
			const j = A[q];
			if (j === i || this.mine(j)) continue;
			const p = g > c && this.group![j] >= 0 && this.group![j] !== gi ? g : c;
			if (x + s.L[i] - p < s.X[j] + s.R[j] && s.X[j] + s.L[j] < x + s.R[i] + p && y + s.T[i] - p < s.Y[j] + s.B[j] && s.Y[j] + s.T[j] < y + s.B[i] + p && (cost += 3) >= limit) return cost;
		}
		return cost;
	}
	private mine(j: number): boolean {
		return this.skip >= 0 && this.group![j] === this.skip;
	}
	private count(i: number, x: number, y: number, limit: number): number {
		const s = this.s;
		const c = this.c;
		let cost = this.crowd(i, x, y, limit);
		if (cost && cost >= limit) return cost;
		const x0 = x + s.L[i] - c;
		const y0 = y + s.T[i] - c;
		const x1 = x + s.R[i] + c;
		const y1 = y + s.B[i] + c;
		const A = this.bufA;
		let n = 0;
		// this one's links running behind others
		const B = this.bufB;
		for (const k of s.inc[i]) {
			const e = s.edges[k];
			// a labelled link too short to show its label with line on both sides
			if (s.short(k) > 0.5 && (cost += 1) >= limit) return cost;
			s.seg(k);
			const { ax, ay, bx, by } = s;
			n = this.ng.query(Math.min(ax, bx) - c, Math.min(ay, by) - c, Math.max(ax, bx) + c, Math.max(ay, by) + c, B);
			for (let q = 0; q < n; q++) {
				const j = B[q];
				if (j !== e.a && j !== e.b && !this.mine(j) && s.hits(ax, ay, bx, by, j, c) && (cost += 2) >= limit) return cost;
			}
		}
		// links of others running behind this one
		n = this.eg.query(x0, y0, x1, y1, A);
		for (let q = 0; q < n; q++) {
			const k = A[q];
			const e = s.edges[k];
			if (e.a === i || e.b === i || this.mine(e.a)) continue;
			s.seg(k);
			if (segRect(s.ax, s.ay, s.bx, s.by, x0, y0, x1, y1) && (cost += 2) >= limit) return cost;
		}
		return cost;
	}
	/** Runs up to `rounds` rounds; returns how many moves were made. */
	run(rounds: number, rings: number): number {
		const s = this.s;
		let total = 0;
		const who = s.movable.filter((i) => !s.line[i] && !s.kept[i]);
		// a node whose search found nothing better is not searched again (what is around it rarely changes enough)
		const stuck = new Uint8Array(s.n);
		for (let round = 0; round < rounds && this.budget > 0; round++) {
			let moved = 0;
			for (const i of who) {
				if (this.budget <= 0) break;
				if (stuck[i]) continue;
				const now = this.cost(i, s.X[i], s.Y[i]);
				if (!now) continue;
				const best = this.search(i, now, rings);
				if (best) {
					s.set(i, best[0], best[1]);
					this.moved(i);
					moved++;
				} else stuck[i] = 1;
			}
			total += moved;
			if (!moved) break;
		}
		return total;
	}
	private search(i: number, now: number, rings: number): [number, number] | null {
		const s = this.s;
		const x = s.X[i];
		const y = s.Y[i];
		const step = Math.max(12, Math.min(s.R[i] - s.L[i], s.B[i] - s.T[i]) / 2 + this.c);
		const yOnly = s.nodes[i].move === 2;
		let best: [number, number] | null = null;
		let bestCost = now;
		const consider = (cx: number, cy: number) => {
			if (yOnly) cx = x;
			const d = (Math.hypot(cx - x, cy - y) / step) * 0.01;
			const c = this.cost(i, cx, cy, bestCost - d) + d;
			if (c < bestCost - 1e-9) {
				bestCost = c;
				best = [cx, cy];
			}
		};
		const centres: [number, number][] = [[x, y]];
		// around the neighbours' centre too: an entity pushed far from its links reads badly
		let mx = 0;
		let my = 0;
		let count = 0;
		for (const k of s.inc[i]) {
			const j = s.edges[k].a === i ? s.edges[k].b : s.edges[k].a;
			if (s.line[j]) continue;
			mx += s.X[j];
			my += s.Y[j];
			count++;
		}
		if (count && Math.hypot(mx / count - x, my / count - y) > step) centres.push([mx / count, my / count]);
		for (let r = 1; r <= rings && this.budget > 0; r++) {
			for (const [cx, cy] of centres) {
				if (yOnly) {
					consider(cx, cy - r * step);
					consider(cx, cy + r * step);
					continue;
				}
				const k = Math.min(16, 6 + 2 * r);
				for (let a = 0; a < k; a++) {
					const ang = (a / k) * Math.PI * 2 + r * 0.37;
					consider(cx + Math.cos(ang) * r * step, cy + Math.sin(ang) * r * step);
				}
			}
			if (bestCost < 0.5) break;
		}
		return best;
	}
}

/* ───────────── force ───────────── */

/** Movable nodes above this count repel only within a cut-off distance, found through a grid (the grid variant of Fruchterman-Reingold). */
const GLOBAL_MAX = 200;

/** A cell key that stays a small integer (fast as a Map key); far cells may share one, which only adds candidates. */
const key = (i: number, j: number) => (i & 0x7fff) * 32768 + (j & 0x7fff);

/** Buckets points by cell (rebuilt every iteration): cell key → node indexes. */
function buckets(s: State, ids: number[], cell: number): Map<number, number[]> {
	const out = new Map<number, number[]>();
	for (const i of ids) {
		const k = key(Math.floor(s.X[i] / cell), Math.floor(s.Y[i] / cell));
		const list = out.get(k);
		if (list) list.push(i);
		else out.set(k, [i]);
	}
	return out;
}

/**
 * The force layout, part by part (#447). The movable nodes split into connected parts (over links between movable nodes). A part that is
 * held (a link to a fixed entity, or a node that moves vertically only, such as a timed event on a time axis) keeps its place through
 * those links: every held part runs in one spring-electrical pass with the fixed entities, as a whole chart would. A lone free part with
 * nothing else around is a whole chart too. Otherwise the free parts, whose only pull is each other, each keep the spacing (or the
 * clearance, if larger) from the others, and stay by where they were:
 * - a few (up to FEW parts and FEW_NODES nodes): each part with links runs on its own with damped steps until it settles (a few passes at
 *   most), then every part goes back to where it was, or to the nearest spot from there where it meets nothing (`place`), one after
 *   another in the canonical order;
 * - more: a part that already reads well stays (a single entity clear of the others; a part whose links are half to twice the ideal length,
 *   with nothing overlapping it or behind it and no crossings). Single entities go to the nearest free spot as above, unless more than
 *   PLACE_MAX of them crowd each other; the rest run in one pass with repulsion cut off at a distance (the fixed entities, held parts and
 *   what stays repel them too), each node pulled towards where its own part started.
 * A part whose only links out go to theme lines is free too (1.96.1 held it: with no fixed entity, nothing but the lines, which pull only
 * vertically, kept such parts from pushing each other thousands of units apart). Its links still pull it towards its lines in its pass
 * (a line is a fixed end there), and it is placed where that pass leaves it, by its lines, rather than back where it was.
 * Free parts never feel all-pairs repulsion among themselves: without a cut-off it pushes unlinked parts thousands of units apart.
 * What already reads well stays, so re-running the layout on its own result moves nothing wherever that result passes these checks:
 * - a free part with links goes back to where it was after its pass if nothing overlapped it or ran behind it, its links were no shorter
 *   or longer than the pass makes them by much, and the pass left no fewer crossings (`judge`; a part linked to a theme line is weighed
 *   as the held parts are);
 * - the held parts together, and a lone free part, go back to where they were if they read at least as well as the pass leaves them,
 *   readability problems and crossings together (`unlessReadable`). They are marked `kept`, so the passes after this one leave them
 *   alone too. A chart laid out for the first time reads far worse than any pass leaves it, and is laid out as before.
 */
function force(s: State) {
	const M = s.movable.filter((i) => !s.line[i]);
	if (!M.length) return;
	const isM = new Uint8Array(s.n);
	for (const i of M) isM[i] = 1;
	// connected parts, each in the canonical order, listed by their first node
	const part = new Int32Array(s.n).fill(-1);
	const held: number[] = [];
	const free: number[][] = [];
	// per free part: whether it links to a theme line
	const lined: boolean[] = [];
	for (const i of M) {
		if (part[i] >= 0) continue;
		const list = [i];
		part[i] = i;
		let anchored = false;
		let toLine = false;
		for (let h = 0; h < list.length; h++) {
			const a = list[h];
			if (s.nodes[a].move !== 1) anchored = true;
			for (const k of s.inc[a]) {
				const e = s.edges[k];
				const b = e.a === a ? e.b : e.a;
				if (!isM[b]) {
					if (s.line[b]) toLine = true;
					else anchored = true;
				} else if (part[b] < 0) {
					part[b] = i;
					list.push(b);
				}
			}
		}
		list.sort((x, y) => x - y);
		if (anchored) held.push(...list);
		else {
			free.push(list);
			lined.push(toLine);
		}
	}
	held.sort((x, y) => x - y);
	const fixedIds: number[] = [];
	for (let i = 0; i < s.n; i++) if (!isM[i] && !s.line[i]) fixedIds.push(i);
	const run = new Uint8Array(s.n);
	const dx = new Float64Array(s.n);
	const dy = new Float64Array(s.n);
	const K = s.r0 * 2 + s.spacing;
	const once = new Uint8Array(s.edges.length);
	// the links of the nodes of `p`, each once; `solid`: only those between two entities (a link to a theme line has no ideal length)
	const linksOf = (p: number[], solid = false) => {
		const out: number[] = [];
		for (const i of p)
			for (const k of s.inc[i]) {
				const e = s.edges[k];
				if (once[k] || (solid && (s.line[e.a] || s.line[e.b]))) continue;
				once[k] = 1;
				out.push(k);
			}
		for (const k of out) once[k] = 0;
		return out;
	};
	const length = (k: number) => Math.hypot(s.X[s.edges[k].a] - s.X[s.edges[k].b], s.Y[s.edges[k].a] - s.Y[s.edges[k].b]);
	/** What measures the shortest and the longest link between entities of `p`, wherever they are when it is called. */
	const lengths = (p: number[]) => {
		const solid = linksOf(p, true);
		return () => solid.reduce(([lo, hi], k) => [Math.min(lo, length(k)), Math.max(hi, length(k))], [Infinity, 0]);
	};
	/**
	 * Whether links from `lo` to `hi` long are neither much shorter nor much longer than a pass made them (`after`): no shorter than half
	 * the ideal length or 0.8 of the pass's shortest, no longer than twice it or `most` times the pass's longest.
	 */
	const near = (lo: number, hi: number, [nlo, nhi]: number[], most = 1.25) => lo >= Math.min(K / 2, nlo * 0.8) && hi <= Math.max(K * 2, nhi * most);
	/**
	 * Whether `p` read at least as well before its pass (with `bad` readability problems and `before` crossings among its links) as the
	 * pass leaves it (`crossed` crossings, and the problems a readability pass over the nodes where they are now, from `after`, counts):
	 * no more problems in all, give or take two crossings and a quarter of the pass's, which the readability pass can add. So the layout's
	 * own result, which has been through the readability pass, stays, even where that pass could not clear every problem; a chart laid
	 * out for the first time reads far worse than any pass leaves it.
	 */
	const noWorse = (p: number[], bad: number, before: number, crossed: number, after: () => Tidy) => {
		const need = bad + before - crossed - 2 - Math.floor(crossed / 4);
		if (need <= 0) return true;
		const t = after();
		let left = 0;
		for (const i of p) if ((left += t.cost(i, s.X[i], s.Y[i], need - left)) >= need) break;
		return left >= need;
	};
	/**
	 * Judges `p` (a free part) where it is now, and returns what to call after its pass: that puts it back if it already read well: nothing
	 * overlapped it or ran behind it, its links between entities were neither much shorter nor much longer than the pass made them (`near`),
	 * and the pass did not cross its links less. A part linked to a theme line, which its links stretch towards the line, is weighed as
	 * the held parts are: links up to twice the pass's longest, and no more problems in all than the pass leaves (`noWorse`, with a
	 * readability pass from `after`). So a second run moves nothing. The call returns whether it put `p` back.
	 */
	const judge = (p: number[], tidy: Tidy, lined = false) => {
		const ks = linksOf(p);
		const range = lengths(p);
		const [lo, hi] = range();
		let bad = 0;
		if (lined) for (const i of p) bad += tidy.cost(i, s.X[i], s.Y[i]);
		// (links three times the ideal length are longer than any pass leaves a free part's: no need to weigh the rest)
		const kept = lined || (hi <= K * 3 && p.every((i) => !tidy.cost(i, s.X[i], s.Y[i]))) ? p.map((i) => [s.X[i], s.Y[i]]) : null;
		const before = kept ? crossingsAmong(s, ks) : 0;
		return (after: () => Tidy) => {
			if (!kept || !near(lo, hi, range(), lined ? 2 : 1.25)) return false;
			const crossed = crossingsAmong(s, ks);
			if (lined ? !noWorse(p, bad, before, crossed, after) : before > crossed) return false;
			p.forEach((i, j) => s.set(i, kept[j][0], kept[j][1]));
			return true;
		};
	};
	/**
	 * Runs `pass` over `p` (the held parts, or a lone free part: a whole chart's pass), then puts `p` back if it already read at least as
	 * well as the pass leaves it (as `noWorse` weighs it), with links between entities neither much shorter nor much longer than the pass
	 * made them (`near`, up to twice the pass's longest). A chart that reads worse is laid out as before. The nodes put back are marked
	 * `kept`. What the pass leaves is counted first, and what was there before only up to that: a chart laid out for the first time, with
	 * long links everywhere, would cost far more to count in full than the pass itself.
	 */
	const unlessReadable = (p: number[], pass: () => void) => {
		const ks = linksOf(p);
		const range = lengths(p);
		const [lo, hi] = range();
		const was = p.map((i) => [s.X[i], s.Y[i]]);
		pass();
		if (!near(lo, hi, range(), 2)) return;
		const now = p.map((i) => [s.X[i], s.Y[i]]);
		const to = (at: number[][]) => p.forEach((i, j) => s.set(i, at[j][0], at[j][1]));
		const crossed = crossingsAmong(s, ks);
		const after = new Tidy(s);
		// the problems `p` may have had for it to stay
		let room = crossed + 2 + Math.floor(crossed / 4);
		for (const i of p) room += after.cost(i, s.X[i], s.Y[i]);
		to(was);
		const tidy = new Tidy(s);
		for (const i of p) if ((room -= tidy.cost(i, s.X[i], s.Y[i], room + 1)) < 0) return to(now);
		if (crossingsAmong(s, ks, room + 1) > room) return to(now);
		for (const i of p) s.kept[i] = 1;
	};
	// held parts feel the fixed entities, and drift only when there are none (a little gravity then)
	if (held.length) unlessReadable(held, () => spring(s, held, fixedIds, !fixedIds.length, false, 1, run, dx, dy));
	const obstacles = fixedIds.length > 0 || held.length > 0;
	if (!free.length) return;
	if (free.length === 1 && !obstacles) {
		if (free[0].length > 1 || lined[0]) unlessReadable(free[0], () => spring(s, free[0], [], true, false, 1, run, dx, dy));
		return;
	}
	// every free part keeps `spacing` from the others (and the clearance from everything else)
	const group = new Int32Array(s.n).fill(-1);
	free.forEach((p, k) => p.forEach((i) => (group[i] = k)));
	const gap = Math.max(s.spacing, s.clearance);
	const was = free.map((p) => centreOf(s, p));
	if (free.length > FEW || free.reduce((t, p) => t + p.length, 0) > FEW_NODES) {
		// many: the parts that already read well stay (a single entity clear of everything; a part whose links are also half to twice the ideal
		// length and cross nowhere); the rest run in one pass, with repulsion cut off at a distance (what stays repels them too) and each
		// pulled towards where its own part started, so each stays by where it was, as a few do
		const tidy = new Tidy(s, group, gap);
		// (a single entity only has to be clear of the others: a link running behind it is the readability pass's to fix)
		const settled = (p: number[]) =>
			p.length === 1
				? tidy.clear(p[0])
				: linksOf(p, true).every((k) => length(k) >= K / 2 && length(k) <= K * 2) && p.every((i) => !tidy.cost(i, s.X[i], s.Y[i])) && !crossingsAmong(s, linksOf(p));
		const stay: number[] = [];
		const moving: number[] = [];
		free.forEach((p, k) => (settled(p) ? stay.push(...p) : moving.push(k)));
		// a single entity goes to the nearest free spot, as a few do, unless more than PLACE_MAX of them crowd each other (closer than the
		// spacing): a crowd runs in the pass (placing it one by one would search long and far), as does every part with links
		const near = new Grid(Math.max(32, s.r0 * 2), s.n, s.world);
		const pad = gap / 2;
		const box = (i: number): [number, number, number, number] => [s.X[i] + s.L[i] - pad, s.Y[i] + s.T[i] - pad, s.X[i] + s.R[i] + pad, s.Y[i] + s.B[i] + pad];
		for (const k of moving) for (const i of free[k]) near.add(i, ...box(i));
		const buf: number[] = [];
		const crowded = (i: number) => {
			const [x0, y0, x1, y1] = box(i);
			const n = near.query(x0, y0, x1, y1, buf);
			for (let q = 0; q < n; q++) {
				const [a, b, c, d] = box(buf[q]);
				if (buf[q] !== i && x0 < c && a < x1 && y0 < d && b < y1) return true;
			}
			return false;
		};
		const crowd = new Set(moving.filter((k) => free[k].length === 1 && crowded(free[k][0])));
		const few = crowd.size <= PLACE_MAX;
		// (a single entity linked to a theme line runs in the pass, which pulls it towards the line)
		const alone = moving.filter((k) => free[k].length === 1 && !lined[k] && (few || !crowd.has(k)));
		const pass = moving.filter((k) => free[k].length > 1 || lined[k] || (!few && crowd.has(k)));
		if (pass.length) {
			const all = pass.flatMap((k) => free[k]).sort((x, y) => x - y);
			const anchors: [Float64Array, Float64Array] = [new Float64Array(s.n), new Float64Array(s.n)];
			for (const k of pass) for (const i of free[k]) [anchors[0][i], anchors[1][i]] = was[k];
			const keeps = pass.map((k) => judge(free[k], tidy, lined[k]));
			const others = [...fixedIds, ...held, ...stay, ...alone.map((k) => free[k][0])].sort((x, y) => x - y);
			spring(s, all, others, true, true, 1, run, dx, dy, anchors);
			// (one readability pass over where the pass left them all, for the parts linked to a theme line, kept up to date as parts go back)
			let after: Tidy | undefined;
			const shared = () => (after ??= new Tidy(s, group, gap));
			keeps.forEach((keep, q) => {
				if (keep(shared) && after) for (const i of free[pass[q]]) after.moved(i);
			});
		}
		if (alone.length) {
			const after = new Tidy(s, group, gap);
			after.budget = PLACE_BUDGET;
			const step = Math.min(s.r0, s.spacing) / 2;
			for (const k of alone) place(s, free[k], [0], [0], was[k], true, step, 2000, 8000, after);
		}
		return;
	}
	// a few: each part alone, with damped steps (it stops once its largest step falls below half a unit, instead of swinging about a balance)
	const before = new Tidy(s, group, gap);
	const keeps = free.map((p, k) => (p.length > 1 || lined[k] ? judge(p, before, lined[k]) : null));
	free.forEach((p, k) => {
		if (!keeps[k]) return;
		// until it settles (a few more passes at most), so a second run starts where this one ended; a pass that crosses more links is undone
		const ks = linksOf(p);
		let settled = spring(s, p, [], true, true, 0.3, run, dx, dy);
		for (let again = 0; again < 4 && !settled; again++) {
			const [at, c] = [p.map((i) => [s.X[i], s.Y[i]]), crossingsAmong(s, ks)];
			settled = spring(s, p, [], true, true, 0.3, run, dx, dy);
			if (crossingsAmong(s, ks) > c) {
				p.forEach((i, j) => s.set(i, at[j][0], at[j][1]));
				break;
			}
		}
		keeps[k]!(() => new Tidy(s, group, gap));
	});
	// then back where it was (a part linked to a theme line: where its pass left it, by the line), or the nearest free spot on a fine spiral
	// (half an entity or half the spacing a step, wider for a larger part)
	const tidy = new Tidy(s, group, gap);
	tidy.budget = PLACE_BUDGET;
	const step = Math.min(s.r0, s.spacing) / 2;
	free.forEach((p, k) => {
		const [cx, cy] = centreOf(s, p);
		place(s, p, p.map((i) => s.X[i] - cx), p.map((i) => s.Y[i] - cy), lined[k] ? [cx, cy] : was[k], true, step * Math.sqrt(p.length), 2000, 8000, tidy);
	});
}

/** How many pairs of the links `ks` cross (links sharing an end never count), counted up to `limit`. */
function crossingsAmong(s: State, ks: number[], limit = Infinity): number {
	let c = 0;
	if (ks.length <= 64) {
		for (let u = 0; u < ks.length; u++) {
			const [ax, ay, bx, by] = s.ends(ks[u]);
			for (let v = u + 1; v < ks.length; v++) {
				if (shares(s.edges[ks[u]], s.edges[ks[v]])) continue;
				s.seg(ks[v]);
				if (segSeg(ax, ay, bx, by, s.ax, s.ay, s.bx, s.by) && ++c >= limit) return c;
			}
		}
		return c;
	}
	const g = new Grid(Math.max(32, s.r0 * 2), s.edges.length, s.world);
	for (const k of ks) s.indexEdge(g, k);
	const buf: number[] = [];
	for (const k of ks) {
		const [ax, ay, bx, by] = s.ends(k);
		const n = g.query(Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by), buf);
		for (let q = 0; q < n; q++) {
			const o = buf[q];
			if (o <= k || shares(s.edges[k], s.edges[o])) continue;
			s.seg(o);
			if (segSeg(ax, ay, bx, by, s.ax, s.ay, s.bx, s.by) && ++c >= limit) return c;
		}
	}
	return c;
}

/** Up to this many free parts, with up to `FEW_NODES` nodes in all, are placed one by one where they were; more run together. */
const FEW = 16;
const FEW_NODES = 64;
/** Among many free parts, single entities that crowd each other are still placed one by one when there are up to this many. */
const PLACE_MAX = 32;
/** A fine search around the start covers this many fine offsets (about three coarse steps out) before coarse steps take over. */
const NEAR = 160;
/** About this many positions are weighed in placing free parts one by one, in all (then each stays at the best spot found so far). */
const PLACE_BUDGET = 20000;

/**
 * A spring-electrical pass (Fruchterman-Reingold) over the nodes of M. They repel each other (all pairs when there are few; within a
 * cut-off, through a grid, when there are many or the pass is `local`); the fixed nodes repel only nearby ones (a whole chart held fixed
 * would otherwise push a few movable nodes far away) and pull them through their links. Gravity pulls towards the pass's centre, or with
 * `anchors` each node towards its own point; the fixed nodes repel within `reach` at most. A step is `gain` times the net force, at most the temperature: 1 gives the classic steps, less
 * gives damped ones, which settle where the forces balance (the pass stops once no net force would move a node half a unit). `run`, `dx` and `dy` are
 * scratch arrays shared between passes. Returns whether a damped pass settled.
 */
function spring(s: State, M: number[], fixedIds: number[], gravity: boolean, local: boolean, gain: number, run: Uint8Array, dx: Float64Array, dy: Float64Array, anchors?: [Float64Array, Float64Array], reach = Infinity): boolean {
	const K = s.r0 * 2 + s.spacing;
	const k2 = K * K;
	for (const i of M) run[i] = 1;
	// start from where things are; stacked nodes (new ones at one spot) get a seeded nudge apart
	const spread = new Set<string>();
	for (const i of M) {
		const k = `${Math.round(s.X[i])},${Math.round(s.Y[i])}`;
		if (spread.has(k)) s.set(i, s.X[i] + (s.rand() - 0.5) * K, s.Y[i] + (s.rand() - 0.5) * K);
		spread.add(k);
	}
	const [cx, cy] = centreOf(s, M);
	const cut = K * 2.5;
	const fixed = buckets(s, fixedIds, cut);
	// each link of the pass once (from its `a` end, or from its `b` end when `a` is not in the pass), in the canonical order
	const springs: number[] = [];
	for (const i of M)
		for (const k of s.inc[i]) {
			const e = s.edges[k];
			if (e.a === i || !run[e.a]) springs.push(k);
		}
	springs.sort((a, b) => a - b);
	const n = M.length;
	const iters = n > 2000 ? 80 : n > GLOBAL_MAX ? 120 : 200;
	const X = s.X;
	const Y = s.Y;
	let temp = K * 2;
	const cool = Math.pow(0.02, 1 / iters);
	const step = gain < 1 ? new Float64Array(n).fill(gain) : null;
	const px = new Float64Array(step ? n : 0);
	const py = new Float64Array(step ? n : 0);
	let settled = false;
	/** Adds the repulsion between i (movable) and j to i, and to j when it moves too (strength k2 / d, scaled). */
	const push = (i: number, j: number, scale: number, both: boolean, limit = cut * cut) => {
		let ex = X[i] - X[j];
		let ey = Y[i] - Y[j];
		let d2 = ex * ex + ey * ey;
		if (d2 > limit && scale !== 1) return;
		if (d2 < 1) {
			// the same spot: apart in a direction that depends on the pair only
			ex = Math.cos((i * 31 + j) * 2.399);
			ey = Math.sin((i * 31 + j) * 2.399);
			d2 = 1;
		}
		const k = (k2 / d2) * scale;
		dx[i] += ex * k;
		dy[i] += ey * k;
		if (both) {
			dx[j] -= ex * k;
			dy[j] -= ey * k;
		}
	};
	const near = (grid: Map<number, number[]>, i: number, fn: (j: number) => void) => {
		const gx = Math.floor(X[i] / cut);
		const gy = Math.floor(Y[i] / cut);
		for (let a = -1; a <= 1; a++)
			for (let b = -1; b <= 1; b++) {
				const list = grid.get(key(gx + a, gy + b));
				if (list) for (const j of list) fn(j);
			}
	};
	for (let it = 0; it < iters; it++) {
		for (const i of M) dx[i] = dy[i] = 0;
		if (n <= GLOBAL_MAX && !local) {
			for (let a = 0; a < n; a++) {
				const i = M[a];
				const xi = X[i];
				const yi = Y[i];
				let fx = 0;
				let fy = 0;
				for (let b = a + 1; b < n; b++) {
					const j = M[b];
					let ex = xi - X[j];
					let ey = yi - Y[j];
					let d2 = ex * ex + ey * ey;
					if (d2 < 1) {
						ex = Math.cos((i * 31 + j) * 2.399);
						ey = Math.sin((i * 31 + j) * 2.399);
						d2 = 1;
					}
					const k = k2 / d2;
					fx += ex * k;
					fy += ey * k;
					dx[j] -= ex * k;
					dy[j] -= ey * k;
				}
				dx[i] += fx;
				dy[i] += fy;
			}
		} else {
			const grid = buckets(s, M, cut);
			for (const i of M) near(grid, i, (j) => j > i && push(i, j, 0.999, true));
		}
		const reach2 = Math.min(reach, cut) ** 2;
		if (fixedIds.length) for (const i of M) near(fixed, i, (j) => push(i, j, 1.5, false, reach2));
		for (const k of springs) {
			const e = s.edges[k];
			s.seg(k);
			const ex = s.ax - s.bx;
			const ey = s.ay - s.by;
			const pull = Math.sqrt(ex * ex + ey * ey) / K;
			if (run[e.a]) {
				dx[e.a] -= ex * pull;
				dy[e.a] -= ey * pull;
			}
			if (run[e.b]) {
				dx[e.b] += ex * pull;
				dy[e.b] += ey * pull;
			}
		}
		if (anchors)
			for (const i of M) {
				// towards where its part started
				dx[i] -= (X[i] - anchors[0][i]) * 0.02;
				dy[i] -= (Y[i] - anchors[1][i]) * 0.02;
			}
		else if (gravity)
			for (const i of M) {
				// a little gravity keeps the pass from drifting
				dx[i] -= (X[i] - cx) * 0.02;
				dy[i] -= (Y[i] - cy) * 0.02;
			}
		let most = 0;
		for (let a = 0; a < n; a++) {
			const i = M[a];
			const mx = s.nodes[i].move === 2 ? 0 : dx[i];
			const d = Math.hypot(mx, dy[i]);
			if (d < 1e-9) continue;
			let k = Math.min(d, temp) / d;
			if (step) {
				// damped: each node's step halves when its force turns back (it swung past the balance) and grows again up to `gain` while not
				step[a] = mx * px[a] + dy[i] * py[a] < 0 ? step[a] / 2 : Math.min(gain, step[a] * 1.2);
				px[a] = mx;
				py[a] = dy[i];
				k = Math.min(d * step[a], temp) / d;
			}
			// settled: every net force small (not merely every step, which shrinks while a node swings)
			most = Math.max(most, d * gain);
			s.set(i, X[i] + mx * k, Y[i] + dy[i] * k);
		}
		// a damped pass stops once it has settled
		if (step && most < 0.5) {
			settled = true;
			break;
		}
		temp *= cool;
	}
	for (const i of M) run[i] = 0;
	return settled;
}

/**
 * Lengthens labelled links that are too short to show their label with a stub of line on each side (`gap`): their movable ends move apart
 * along the link, halfway each when both move. A few sweeps, before the post-pass (which then also counts a short link as a fault).
 */
function stretch(s: State, sweeps = 8) {
	const ks = s.edges.map((_, k) => k).filter((k) => s.edges[k].gap);
	for (let sweep = 0; sweep < sweeps; sweep++) {
		let any = false;
		for (const k of ks) {
			const lack = s.short(k);
			const e = s.edges[k];
			const [ma, mb] = [s.kept[e.a] ? 0 : s.nodes[e.a].move, s.kept[e.b] ? 0 : s.nodes[e.b].move];
			if (lack <= 0.5 || (!ma && !mb)) continue;
			any = true;
			const vx = s.X[e.b] - s.X[e.a];
			const vy = s.Y[e.b] - s.Y[e.a];
			const d = Math.hypot(vx, vy);
			const [ux, uy] = d < 1e-9 ? [1, 0] : [vx / d, vy / d];
			const push = (lack + 1) * (ma && mb ? 0.5 : 1);
			if (mb) s.set(e.b, s.X[e.b] + ux * push, s.Y[e.b] + uy * push);
			if (ma) s.set(e.a, s.X[e.a] - ux * push, s.Y[e.a] - uy * push);
		}
		if (!any) return;
	}
}

/** Pushes overlapping movable boxes apart (a few sweeps), before the finer post-pass. */
function separate(s: State, sweeps: number) {
	const M = s.movable.filter((i) => !s.line[i] && !s.kept[i]);
	const pad = s.clearance / 2;
	const g = s.nodeGrid(pad);
	const buf: number[] = [];
	for (let sweep = 0; sweep < sweeps; sweep++) {
		let any = false;
		for (const i of M) {
			const n = g.query(s.X[i] + s.L[i] - pad, s.Y[i] + s.T[i] - pad, s.X[i] + s.R[i] + pad, s.Y[i] + s.B[i] + pad, buf);
			for (let q = 0; q < n; q++) {
				const j = buf[q];
				if (j === i) continue;
				const ox = Math.min(s.X[i] + s.R[i], s.X[j] + s.R[j]) - Math.max(s.X[i] + s.L[i], s.X[j] + s.L[j]) + 2 * pad;
				const oy = Math.min(s.Y[i] + s.B[i], s.Y[j] + s.B[j]) - Math.max(s.Y[i] + s.T[i], s.Y[j] + s.T[j]) + 2 * pad;
				if (ox <= 0 || oy <= 0) continue;
				any = true;
				const both = s.nodes[j].move && !s.kept[j] ? 0.5 : 1;
				if (ox < oy && s.nodes[i].move !== 2) {
					const d = (s.X[i] + (s.L[i] + s.R[i]) / 2 < s.X[j] + (s.L[j] + s.R[j]) / 2 ? -1 : 1) * ox * both;
					s.set(i, s.X[i] + d, s.Y[i]);
				} else {
					const d = (s.Y[i] + (s.T[i] + s.B[i]) / 2 < s.Y[j] + (s.T[j] + s.B[j]) / 2 ? -1 : 1) * oy * both;
					s.set(i, s.X[i], s.Y[i] + d);
				}
			}
			s.indexNode(g, i, pad);
		}
		if (!any) return;
	}
}

/* ───────────── structured layouts: circular, hierarchical, grouped ───────────── */

/** The movable, non-line nodes, and for each its movable neighbours. */
function sub(s: State) {
	const M = s.movable.filter((i) => !s.nodes[i].line && s.nodes[i].move === 1);
	const inM = new Map(M.map((i, k) => [i, k]));
	const nb: number[][] = M.map(() => []);
	const out: number[][] = M.map(() => []);
	for (const e of s.edges) {
		const a = inM.get(e.a);
		const b = inM.get(e.b);
		if (a === undefined || b === undefined) continue;
		nb[a].push(b);
		nb[b].push(a);
		out[a].push(b);
	}
	return { M, nb, out };
}

/** Where the movable nodes are now: their centre. */
function centreOf(s: State, M: number[]): [number, number] {
	let x = 0;
	let y = 0;
	for (const i of M) {
		x += s.X[i];
		y += s.Y[i];
	}
	return [x / M.length, y / M.length];
}

/**
 * Places a block laid out in local coordinates (lx, ly per node of M, centred on 0) in the chart: at `mid` (by default the movable nodes'
 * centre), or, with obstacles around (by default: fixed entities), at the nearest offset where it overlaps and crosses them least, searched
 * on a spiral outwards `step` by `step`: at most `most` offsets, and about `budget` node positions weighed in all. With a `fine` step,
 * the search runs `fine` by `fine` close to `mid`, `step` by `step` farther out, then `fine` by `fine` around the best offset found, so the
 * block lands within a fine step of the nearest good spot without weighing every fine offset on the way there. A `shared` readability pass
 * (kept up to date as blocks move) also bounds the search by its own budget, shared by every block placed with it.
 */
function place(
	s: State,
	M: number[],
	lx: number[],
	ly: number[],
	mid = centreOf(s, M),
	others = s.nodes.some((p) => !p.line && !p.move),
	step = s.r0 + s.spacing,
	most = 240,
	budget = 40000,
	shared?: Tidy,
	fine = step
) {
	const [cx, cy] = mid;
	const apply = (ox: number, oy: number) => M.forEach((i, k) => s.set(i, ox + lx[k], oy + ly[k]));
	apply(cx, cy);
	if (!others) return;
	const tidy = shared ?? new Tidy(s);
	const index = () => {
		for (const i of M) tidy.moved(i);
	};
	if (shared) {
		index();
		shared.only(M[0]);
	}
	const score = (limit: number) => {
		let t = 0;
		for (const i of M) if ((t += tidy.cost(i, s.X[i], s.Y[i], limit - t)) >= limit) break;
		return t;
	};
	let best = score(Infinity);
	if (!best) return shared?.only(-1);
	let at: [number, number] = [cx, cy];
	const tries = Math.max(24, Math.min(most, Math.floor(budget / Math.max(1, M.length))));
	const spent = () => shared !== undefined && shared.budget <= 0;
	// an offset costs at least its distance (0.05 a fine step), so once that reaches the best, nothing farther out can beat it
	const away = (ox: number, oy: number) => (Math.hypot(ox - cx, oy - cy) / fine) * 0.05;
	const weigh = (ox: number, oy: number) => {
		const d = away(ox, oy);
		if (d >= best) return;
		apply(ox, oy);
		if (!shared) index();
		const sc = score(best - d) + d;
		if (sc < best) {
			best = sc;
			at = [ox, oy];
		}
	};
	// a spiral outwards: fine steps within NEAR fine offsets of the start, coarse steps beyond
	const near = fine < step ? NEAR : 0;
	for (let t = 1; t <= near && 0.05 * Math.sqrt(t) < best && !spent(); t++) weigh(cx + Math.cos(t * 2.399) * Math.sqrt(t) * fine, cy + Math.sin(t * 2.399) * Math.sqrt(t) * fine);
	const from = near ? Math.ceil(near * (fine / step) ** 2) : 1;
	for (let t = from; t <= tries && (Math.sqrt(t) * step * 0.05) / fine < best && !spent(); t++) weigh(cx + Math.cos(t * 2.399) * Math.sqrt(t) * step, cy + Math.sin(t * 2.399) * Math.sqrt(t) * step);
	// then fine steps around the best coarse offset (within a coarse step of it)
	if (near && best) {
		const [bx, by] = at;
		const around = Math.ceil((step / fine) ** 2);
		for (let t = 1; t <= around && !spent(); t++) weigh(bx + Math.cos(t * 2.399) * Math.sqrt(t) * fine, by + Math.sin(t * 2.399) * Math.sqrt(t) * fine);
	}
	apply(...at);
	if (shared) {
		shared.only(-1);
		index();
	}
}

/** Nodes in depth-first order over the links, components one after another, from the best-connected node of each. */
function dfsOrder(M: number[], nb: number[][]): number[] {
	const seen = new Uint8Array(M.length);
	const order: number[] = [];
	const starts = M.map((_, k) => k).sort((a, b) => nb[b].length - nb[a].length || a - b);
	for (const st of starts) {
		if (seen[st]) continue;
		const stack = [st];
		while (stack.length) {
			const k = stack.pop()!;
			if (seen[k]) continue;
			seen[k] = 1;
			order.push(k);
			// visit the least-connected neighbour first, so chains stay together
			const next = nb[k].filter((j) => !seen[j]).sort((a, b) => nb[b].length - nb[a].length || b - a);
			stack.push(...next);
		}
	}
	return order;
}

function circular(s: State) {
	const { M, nb } = sub(s);
	if (!M.length) return;
	let order = dfsOrder(M, nb);
	const size = M.map((i) => s.radius(i) * 2 + s.spacing / 2);
	// fewer crossings: swap neighbours on the circle while it helps (small charts)
	if (M.length <= 120) order = improveCircle(order, nb);
	const circ = order.reduce((t, k) => t + size[k], 0);
	const R = Math.max(circ / (2 * Math.PI), s.r0 * 2);
	const lx = new Array(M.length).fill(0);
	const ly = new Array(M.length).fill(0);
	let acc = 0;
	for (const k of order) {
		const a = ((acc + size[k] / 2) / circ) * Math.PI * 2 - Math.PI / 2;
		acc += size[k];
		lx[k] = M.length === 1 ? 0 : Math.cos(a) * R;
		ly[k] = M.length === 1 ? 0 : Math.sin(a) * R;
	}
	place(s, M, lx, ly);
}

/** Chords cross when their ends interleave around the circle. */
function circleCrossings(pos: number[], edges: [number, number][]): number {
	let c = 0;
	for (let i = 0; i < edges.length; i++) {
		let [a, b] = [pos[edges[i][0]], pos[edges[i][1]]];
		if (a > b) [a, b] = [b, a];
		for (let j = i + 1; j < edges.length; j++) {
			const [u, v] = [pos[edges[j][0]], pos[edges[j][1]]];
			if (u === a || u === b || v === a || v === b) continue;
			if ((u > a && u < b) !== (v > a && v < b)) c++;
		}
	}
	return c;
}

function improveCircle(order: number[], nb: number[][]): number[] {
	const edges: [number, number][] = [];
	nb.forEach((list, a) => list.forEach((b) => a < b && edges.push([a, b])));
	const pos: number[] = [];
	order.forEach((k, i) => (pos[k] = i));
	let best = circleCrossings(pos, edges);
	for (let pass = 0; pass < 4 && best > 0; pass++) {
		let better = false;
		for (let i = 0; i < order.length; i++) {
			const j = (i + 1) % order.length;
			[order[i], order[j]] = [order[j], order[i]];
			pos[order[i]] = i;
			pos[order[j]] = j;
			const c = circleCrossings(pos, edges);
			if (c < best) {
				best = c;
				better = true;
			} else {
				[order[i], order[j]] = [order[j], order[i]];
				pos[order[i]] = i;
				pos[order[j]] = j;
			}
		}
		if (!better) break;
	}
	return order;
}

function hierarchical(s: State) {
	const { M, nb, out } = sub(s);
	if (!M.length) return;
	const k = M.length;
	const rootSet = new Set(s.req.roots ?? []);
	const indeg = new Array(k).fill(0);
	out.forEach((list) => list.forEach((b) => indeg[b]++));
	const layer = new Array(k).fill(-1);
	// breadth first from the roots: given ones, else those nothing points at, else the best-connected node of each component left
	const bfs = (starts: number[]) => {
		const q = starts.filter((r) => layer[r] < 0);
		for (const r of q) layer[r] = 0;
		for (let h = 0; h < q.length; h++) {
			const a = q[h];
			for (const b of nb[a])
				if (layer[b] < 0) {
					layer[b] = layer[a] + 1;
					q.push(b);
				}
		}
	};
	const given = M.map((i, j) => (rootSet.has(s.nodes[i].id) ? j : -1)).filter((j) => j >= 0);
	if (given.length) bfs(given);
	const comp = (pick: (j: number) => boolean) => {
		for (let j = 0; j < k; j++) if (layer[j] < 0 && pick(j)) bfs([j]);
	};
	if (!given.length) comp((j) => indeg[j] === 0 && out[j].length > 0);
	const rest = () => M.map((_, j) => j).filter((j) => layer[j] < 0).sort((a, b) => nb[b].length - nb[a].length || a - b);
	for (let r = rest(); r.length; r = rest()) bfs([r[0]]);
	const depth = Math.max(...layer) + 1;
	const rows: number[][] = Array.from({ length: depth }, () => []);
	for (let j = 0; j < k; j++) rows[layer[j]].push(j);
	// barycentre sweeps, down then up, to cut crossings between layers
	const at = new Array(k).fill(0);
	const index = () => rows.forEach((row) => row.forEach((j, p) => (at[j] = p)));
	index();
	for (let sweep = 0; sweep < 8; sweep++) {
		const down = sweep % 2 === 0;
		for (let d = down ? 1 : depth - 2; down ? d < depth : d >= 0; d += down ? 1 : -1) {
			const ref = d + (down ? -1 : 1);
			const bary = new Map<number, number>();
			for (const j of rows[d]) {
				const ns = nb[j].filter((o) => layer[o] === ref);
				bary.set(j, ns.length ? ns.reduce((t, o) => t + at[o], 0) / ns.length : at[j]);
			}
			rows[d].sort((a, b) => bary.get(a)! - bary.get(b)! || at[a] - at[b]);
			rows[d].forEach((j, p) => (at[j] = p));
		}
	}
	const dir = s.req.direction ?? 'down';
	const vertical = dir === 'down' || dir === 'up';
	// extent of each node along the layer (across) and between layers (along)
	const across = M.map((i) => (vertical ? s.R[i] - s.L[i] : s.B[i] - s.T[i]));
	const along = M.map((i) => (vertical ? s.B[i] - s.T[i] : s.R[i] - s.L[i]));
	const lx = new Array(k).fill(0);
	const ly = new Array(k).fill(0);
	// a labelled link between neighbours, in a row or between rows, needs room for its label and a stub of line on each side
	// (the gap is between outlines; the drawn line stops CLEAR short of each, plus a pixel for rounding)
	const jOf = new Map<number, number>();
	M.forEach((i, j) => jOf.set(i, j));
	const need = new Map<number, number>();
	// the widest labelled link from each layer to the next, found from the links rather than row by row
	const between = new Array<number>(depth).fill(s.spacing * 1.5);
	for (const e of s.edges) {
		const p = jOf.get(e.a);
		const q = jOf.get(e.b);
		if (!e.gap || p === undefined || q === undefined) continue;
		const g = e.gap + 2 * CLEAR + 1;
		const k2 = key(Math.min(p, q), Math.max(p, q));
		need.set(k2, Math.max(g, need.get(k2) ?? 0));
		const lo = Math.min(layer[p], layer[q]);
		if (Math.abs(layer[p] - layer[q]) === 1) between[lo] = Math.max(between[lo], g);
	}
	const gapOf = (p: number, q: number) => need.get(key(Math.min(p, q), Math.max(p, q))) ?? 0;
	let pos = 0;
	const sign = dir === 'up' || dir === 'left' ? -1 : 1;
	rows.forEach((row, d) => {
		const thick = Math.max(...row.map((j) => along[j]));
		const gaps = row.slice(1).map((j, p) => Math.max(s.spacing, gapOf(row[p], j)));
		const width = row.reduce((t, j) => t + across[j], 0) + gaps.reduce((t, g) => t + g, 0);
		let c = -width / 2;
		row.forEach((j, p) => {
			const u = c + across[j] / 2;
			c += across[j] + (gaps[p] ?? 0);
			const v = sign * (pos + thick / 2);
			if (vertical) [lx[j], ly[j]] = [u, v];
			else [lx[j], ly[j]] = [v, u];
		});
		pos += thick + between[d];
	});
	centre(lx, ly);
	place(s, M, lx, ly);
}

function centre(lx: number[], ly: number[]) {
	const [x0, x1] = [Math.min(...lx), Math.max(...lx)];
	const [y0, y1] = [Math.min(...ly), Math.max(...ly)];
	for (let j = 0; j < lx.length; j++) {
		lx[j] -= (x0 + x1) / 2;
		ly[j] -= (y0 + y1) / 2;
	}
}

function grouped(s: State) {
	const { M, nb } = sub(s);
	if (!M.length) return;
	const k = M.length;
	const keys = M.map((i) => s.nodes[i].group ?? `\u0000${s.nodes[i].id}`);
	const groups = new Map<string, number[]>();
	keys.forEach((g, j) => (groups.has(g) ? groups.get(g)!.push(j) : groups.set(g, [j])));
	const lx = new Array(k).fill(0);
	const ly = new Array(k).fill(0);
	type Cluster = { key: string; members: number[]; radius: number; x: number; y: number };
	const clusters: Cluster[] = [];
	for (const [key, members] of [...groups].sort((a, b) => b[1].length - a[1].length || (a[0] < b[0] ? -1 : 1))) {
		const inG = new Set(members);
		const deg = (j: number) => nb[j].filter((o) => inG.has(o)).length;
		const hub = [...members].sort((a, b) => deg(b) - deg(a) || a - b)[0];
		const rest = members.filter((j) => j !== hub).sort((a, b) => Number(nb[b].includes(hub)) - Number(nb[a].includes(hub)) || a - b);
		const size = Math.max(...members.map((j) => s.radius(M[j]) * 2)) + s.spacing / 2;
		let ring = 1;
		let slot = 0;
		let radius = s.radius(M[hub]);
		let R = radius + s.spacing + size / 2;
		let cap = Math.max(1, Math.floor((2 * Math.PI * R) / size));
		const local: [number, number][] = [];
		for (const j of rest) {
			if (slot >= cap) {
				ring++;
				slot = 0;
				R += size;
				cap = Math.max(1, Math.floor((2 * Math.PI * R) / size));
			}
			const count = Math.min(cap, rest.length - local.length + slot);
			const a = (slot / count) * Math.PI * 2 + ring * 0.5;
			local.push([Math.cos(a) * R, Math.sin(a) * R]);
			slot++;
		}
		if (rest.length) radius = R + size / 2;
		lx[hub] = 0;
		ly[hub] = 0;
		rest.forEach((j, p) => ([lx[j], ly[j]] = local[p]));
		clusters.push({ key, members, radius, x: 0, y: 0 });
	}
	// clusters: each next to the placed one it shares most links with, at the first angle where it overlaps none
	const clusterOf = new Array(k).fill(0);
	clusters.forEach((c, ci) => c.members.forEach((j) => (clusterOf[j] = ci)));
	const placed: number[] = [];
	for (let ci = 0; ci < clusters.length; ci++) {
		const c = clusters[ci];
		if (!placed.length) {
			placed.push(ci);
			continue;
		}
		const ties = new Map<number, number>();
		for (const j of c.members) for (const o of nb[j]) if (clusterOf[o] !== ci && placed.includes(clusterOf[o])) ties.set(clusterOf[o], (ties.get(clusterOf[o]) ?? 0) + 1);
		const near = [...ties].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? placed[0];
		const p = clusters[near];
		const free = (x: number, y: number) => placed.every((o) => Math.hypot(clusters[o].x - x, clusters[o].y - y) >= clusters[o].radius + c.radius + s.spacing);
		let done = false;
		for (let d = p.radius + c.radius + s.spacing; !done; d += s.spacing + c.radius / 2)
			for (let a = 0; a < 24 && !done; a++) {
				const ang = (a / 24) * Math.PI * 2;
				const x = p.x + Math.cos(ang) * d;
				const y = p.y + Math.sin(ang) * d;
				if (free(x, y)) [c.x, c.y, done] = [x, y, true];
			}
		placed.push(ci);
	}
	for (const c of clusters)
		for (const j of c.members) {
			lx[j] += c.x;
			ly[j] += c.y;
		}
	centre(lx, ly);
	place(s, M, lx, ly);
}

/* ───────────── minimize-crossings ───────────── */

/** Crossings between link `k` and every other link, found through a grid of the links. */
class Crossings {
	private g: Grid;
	private buf: number[] = [];
	constructor(private s: State) {
		this.g = s.edgeGrid();
	}
	/** Node `i` moved: its links are indexed again. */
	moved(i: number) {
		for (const k of this.s.inc[i]) this.s.indexEdge(this.g, k);
	}
	/** Crossings of the links of node `i` with every other link. */
	of(i: number): number {
		const s = this.s;
		let c = 0;
		for (const k of s.inc[i]) {
			const e = s.edges[k];
			s.seg(k);
			const { ax, ay, bx, by } = s;
			const n = this.g.query(Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by), this.buf);
			for (let q = 0; q < n; q++) {
				const o = this.buf[q];
				if (o === k || shares(e, s.edges[o])) continue;
				s.seg(o);
				if (segSeg(ax, ay, bx, by, s.ax, s.ay, s.bx, s.by)) c++;
			}
		}
		return c;
	}
}

/** Cuts link crossings: a force layout (which already untangles most of it), then local search (`untangle`). */
function minimizeCrossings(s: State) {
	const M = s.movable.filter((i) => !s.nodes[i].line);
	if (!M.length) return;
	force(s);
	separate(s, M.length > 1000 ? 4 : 12);
	untangle(s);
}

/**
 * The local search of minimize-crossings: each movable node tries swapping places with nearby movable nodes, and spots around its
 * neighbours' centre, keeping a move when it lowers the crossings on its links without adding overlaps or links behind entities. Passes
 * run until one gains nothing (at most four; one for more than a thousand nodes). Returns the crossings it cut.
 */
function untangle(s: State): number {
	const M = s.movable.filter((i) => !s.nodes[i].line);
	let total = 0;
	const cr = new Crossings(s);
	const tidy = new Tidy(s);
	const touch = (i: number) => {
		cr.moved(i);
		tidy.moved(i);
	};
	const grid = new Grid(Math.max(32, s.r0 * 4), s.n, s.world);
	for (const i of M) grid.add(i, s.X[i], s.Y[i], s.X[i], s.Y[i]);
	const passes = M.length > 1000 ? 1 : 4;
	for (let pass = 0; pass < passes; pass++) {
		let gained = 0;
		for (const i of M) {
			const before = cr.of(i);
			if (!before) continue;
			const bad = tidy.cost(i, s.X[i], s.Y[i]);
			const r = s.r0 * 4;
			// swaps with the nearest movable nodes within `r` (same kind of movement only), nearest first (what the grid finds, and in what
			// order, depends on the area it covers, which changes with the chart)
			const cands: number[] = [];
			const far = (j: number) => (s.X[j] - s.X[i]) ** 2 + (s.Y[j] - s.Y[i]) ** 2;
			grid.each(s.X[i] - r, s.Y[i] - r, s.X[i] + r, s.Y[i] + r, (j) => j !== i && s.nodes[j].move === s.nodes[i].move && far(j) <= r * r && cands.push(j));
			cands.sort((a, b) => far(a) - far(b) || a - b);
			let done = false;
			for (const j of cands.slice(0, 12)) {
				const [xi, yi, xj, yj] = [s.X[i], s.Y[i], s.X[j], s.Y[j]];
				const was = before + cr.of(j);
				const badJ = tidy.cost(j, xj, yj);
				s.set(i, xj, yj);
				s.set(j, xi, yi);
				touch(i);
				touch(j);
				const now = cr.of(i) + cr.of(j);
				const worse = tidy.cost(i, s.X[i], s.Y[i]) + tidy.cost(j, s.X[j], s.Y[j]) > bad + badJ;
				if (now < was && !worse) {
					gained += was - now;
					s.kept[i] = s.kept[j] = 0;
					done = true;
					break;
				}
				s.set(i, xi, yi);
				s.set(j, xj, yj);
				touch(i);
				touch(j);
			}
			if (done) continue;
			// or a spot around its neighbours' centre
			const nb = s.inc[i].map((k) => (s.edges[k].a === i ? s.edges[k].b : s.edges[k].a)).filter((j) => !s.nodes[j].line);
			if (!nb.length) continue;
			const mx = nb.reduce((t, j) => t + s.X[j], 0) / nb.length;
			const my = nb.reduce((t, j) => t + s.Y[j], 0) / nb.length;
			const [xi, yi] = [s.X[i], s.Y[i]];
			let best: [number, number] | null = null;
			let bestC = before;
			for (let a = 0; a < 8; a++)
				for (const rr of [0, s.r0 + s.spacing / 2]) {
					const x = mx + Math.cos(a * 0.785) * rr;
					const y = my + Math.sin(a * 0.785) * rr;
					s.set(i, x, y);
					touch(i);
					const c = cr.of(i);
					if (c < bestC && tidy.cost(i, s.X[i], s.Y[i]) <= bad) [best, bestC] = [[s.X[i], s.Y[i]], c];
					if (rr === 0) break;
				}
			s.set(i, ...(best ?? [xi, yi]));
			touch(i);
			if (best) {
				gained += before - bestC;
				s.kept[i] = 0;
			}
		}
		total += gained;
		if (!gained) break;
	}
	return total;
}

/* ───────────── themeline-order ───────────── */

/**
 * Orders the movable theme lines top to bottom so links cross as few theme lines as possible (a link "crosses" a movable line that lies
 * strictly between the heights of its ends and is not one of them). Each line first goes by the mean height of what it links to
 * (barycentre), or keeps the current order when that is better; then each line in turn moves to the slot where the count is lowest, while that lowers it.
 *
 * The lines keep the heights they had between them (a set of slots). Only lines that shared a height are spread, by `max(8, spacing / 2)`
 * (and a line the spread then reaches, so no two end up on one height); lines on distinct heights keep exactly those heights.
 *
 * The count is kept incrementally: links between two movable lines are counted per pair, links to anything else per line and height, so a
 * neighbour swap costs O(lines) and trying a line in every slot O(lines²); the passes stop after about `SWAP_BUDGET` swaps. Crossings between the links themselves are not counted (they
 * depend on where the far ends sit along x, which this kind does not change).
 */
function themelineOrder(s: State) {
	const L = s.movable.filter((i) => s.nodes[i].line);
	const n = L.length;
	if (n < 2) return;
	const gap = Math.max(8, s.spacing / 2);
	const slots = L.map((i) => s.Y[i]).sort((a, b) => a - b);
	for (let j = 1; j < n; j++) if (slots[j] <= slots[j - 1]) slots[j] = slots[j - 1] + gap;
	const local = new Map<number, number>();
	L.forEach((i, u) => local.set(i, u));
	// links between movable lines, per pair; links to a fixed height, per line and height
	const pair = new Float64Array(n * n);
	const fixed: Map<number, number>[] = L.map(() => new Map());
	for (const e of s.edges) {
		const ua = local.get(e.a);
		const ub = local.get(e.b);
		if (ua !== undefined && ub !== undefined) {
			pair[ua * n + ub]++;
			pair[ub * n + ua]++;
		} else if (ua !== undefined) fixed[ua].set(s.Y[e.b], (fixed[ua].get(s.Y[e.b]) ?? 0) + 1);
		else if (ub !== undefined) fixed[ub].set(s.Y[e.a], (fixed[ub].get(s.Y[e.a]) ?? 0) + 1);
	}
	// F[u * n + p]: the lines crossed by u's links to fixed heights when u sits in slot p
	const below = (y: number) => {
		let [lo, hi] = [0, n];
		while (lo < hi) {
			const m = (lo + hi) >> 1;
			if (slots[m] < y) lo = m + 1;
			else hi = m;
		}
		return lo;
	};
	const F = new Float64Array(n * n);
	fixed.forEach((m, u) => {
		for (const [y, w] of m) {
			const lt = below(y);
			const le = lt < n && slots[lt] === y ? lt + 1 : lt;
			for (let p = 0; p < n; p++) F[u * n + p] += w * (y > slots[p] ? Math.max(0, lt - p - 1) : y < slots[p] ? Math.max(0, p - le) : 0);
		}
	});
	const total = (order: number[]) => {
		const pos = new Int32Array(n);
		order.forEach((u, p) => (pos[u] = p));
		let c = 0;
		for (let u = 0; u < n; u++) {
			c += F[u * n + pos[u]];
			for (let v = u + 1; v < n; v++) if (pair[u * n + v]) c += pair[u * n + v] * (Math.abs(pos[u] - pos[v]) - 1);
		}
		return c;
	};
	// barycentres: the mean height of the far ends of each line's links
	const bary = L.map((i) => {
		const far = s.inc[i].map((k) => (s.edges[k].a === i ? s.edges[k].b : s.edges[k].a));
		return far.length ? far.reduce((t, j) => t + s.Y[j], 0) / far.length : s.Y[i];
	});
	const ids = L.map((_, u) => u);
	const current = [...ids].sort((u, v) => s.Y[L[u]] - s.Y[L[v]] || u - v);
	let order = [...ids].sort((u, v) => bary[u] - bary[v] || s.Y[L[u]] - s.Y[L[v]] || u - v);
	let best = total(order);
	const keep = total(current);
	if (keep <= best) [order, best] = [current, keep];
	const pos = new Int32Array(n);
	order.forEach((u, p) => (pos[u] = p));
	// what swapping the lines in slots j and j + 1 changes: their own fixed-height links, and their links to the other lines (links between
	// two other lines, and to fixed heights from other lines, do not change: the two slots keep the same two lines' worth of crossings)
	const delta = (j: number) => {
		const [a, b] = [order[j], order[j + 1]];
		let d = F[a * n + j + 1] + F[b * n + j] - F[a * n + j] - F[b * n + j + 1];
		for (let v = 0; v < n; v++) {
			if (v === a || v === b) continue;
			const pv = pos[v];
			const [wa, wb] = [pair[a * n + v], pair[b * n + v]];
			if (wa) d += wa * (Math.abs(j + 1 - pv) - Math.abs(j - pv));
			if (wb) d += wb * (Math.abs(j - pv) - Math.abs(j + 1 - pv));
		}
		return d;
	};
	let budget = SWAP_BUDGET;
	const swap = (j: number) => {
		const [a, b] = [order[j], order[j + 1]];
		[order[j], order[j + 1]] = [b, a];
		pos[a] = j + 1;
		pos[b] = j;
		budget--;
	};
	// each line in turn slides through every slot (a chain of neighbour swaps, O(lines) each) and stays in the best one
	for (let pass = 0; pass < n && best > 0 && budget > 0; pass++) {
		let better = false;
		for (let u = 0; u < n && budget > 0; u++) {
			const p = pos[u];
			let [acc, gain, to] = [0, 0, p];
			for (let j = p; j + 1 < n; j++) {
				acc += delta(j);
				swap(j);
				if (acc < gain) [gain, to] = [acc, j + 1];
			}
			for (let j = n - 2; j >= 0; j--) {
				acc += delta(j);
				swap(j);
				if (acc < gain) [gain, to] = [acc, j];
			}
			for (let j = 0; j < to; j++) swap(j);
			if (gain < 0) {
				best += gain;
				better = true;
			}
		}
		if (!better) break;
	}
	order.forEach((u, p) => (s.Y[L[u]] = slots[p]));
}

/** About this many neighbour swaps are weighed in `themeline-order` (each costs O(lines)); a slide started is finished. */
const SWAP_BUDGET = 20000;

/* ───────────── entry point ───────────── */

/**
 * A few movable nodes in a large chart: only what is near them can matter (every move is a local search), so the layout runs on the part of
 * the chart around them: the movable nodes, their neighbours, every node within `margin` of them and every link whose box meets that area
 * (with its ends). Returns the smaller request and, per node of it, the index in the original; null when the whole chart is needed.
 */
export function focus(req: LayoutRequest): { req: LayoutRequest; index: number[] } | null {
	const nodes = req.nodes;
	const moving = nodes.map((p, i) => (p.move ? i : -1)).filter((i) => i >= 0);
	if (!moving.length || moving.length * 8 > nodes.length || nodes.length < 400) return null;
	const keep = new Uint8Array(nodes.length);
	for (const i of moving) keep[i] = 1;
	const ok = (e: LayoutEdge) => e.a >= 0 && e.b >= 0 && e.a < nodes.length && e.b < nodes.length;
	for (const e of req.edges) if (ok(e) && (keep[e.a] || keep[e.b])) keep[e.a] = keep[e.b] = 1;
	// the area: cells of `margin` around each movable node and its neighbours (a selection spread over the chart keeps only its surroundings)
	let size = 0;
	for (const i of moving) size = Math.max(size, nodes[i].r - nodes[i].l, nodes[i].b - nodes[i].t);
	const margin = Math.max(1000, size * 10 + (req.spacing ?? 48) * 8);
	const cells = new Set<number>();
	const cell = (x: number, y: number) => key(Math.floor(x / margin), Math.floor(y / margin));
	nodes.forEach((p, i) => {
		if (!keep[i] || p.line) return;
		const [ci, cj] = [Math.floor(p.x / margin), Math.floor(p.y / margin)];
		for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) cells.add(key(ci + u, cj + v));
	});
	const inside = (x: number, y: number) => cells.has(cell(x, y));
	nodes.forEach((p, i) => {
		if (p.line || inside(p.x, p.y)) keep[i] = 1;
	});
	// a link passing through the area (sampled along its length at half a cell) keeps its ends
	for (const e of req.edges) {
		if (!ok(e) || (keep[e.a] && keep[e.b])) continue;
		const [A, B] = [nodes[e.a], nodes[e.b]];
		const steps = Math.max(1, Math.ceil(Math.hypot(B.x - A.x, B.y - A.y) / (margin / 2)));
		for (let t = 0; t <= steps; t++)
			if (inside(A.x + ((B.x - A.x) * t) / steps, A.y + ((B.y - A.y) * t) / steps)) {
				keep[e.a] = keep[e.b] = 1;
				break;
			}
	}
	const index: number[] = [];
	const at = new Int32Array(nodes.length).fill(-1);
	nodes.forEach((_, i) => {
		if (keep[i]) {
			at[i] = index.length;
			index.push(i);
		}
	});
	if (index.length > nodes.length * 0.7) return null;
	const edges = req.edges.filter((e) => ok(e) && at[e.a] >= 0 && at[e.b] >= 0).map((e) => ({ ...e, a: at[e.a], b: at[e.b] }));
	// the same seed as the whole request: the result does not depend on how much of the chart was cut away
	return { req: { ...req, nodes: index.map((i) => nodes[i]), edges, seed: seedOf(req) }, index };
}

/**
 * Computes a layout. Only movable nodes change; fixed ones are obstacles. Every kind but `themeline-order` ends with the readability
 * post-pass (overlaps, links behind unrelated entities); theme lines move only in `themeline-order`, and vertically only.
 *
 * The result does not depend on the order of `nodes` or `edges`: both are put in a canonical order (by id) first. A node with a
 * coordinate or extent that is not finite or beyond ±1e9 (`LIMIT`) is left where it is and out of the layout (neither moved nor an
 * obstacle), after a console warning: no grid can cover such a span. It never throws for odd input.
 */
export function computeLayout(req: LayoutRequest): LayoutResult {
	const t0 = performance.now();
	const x = req.nodes.map((p) => p.x);
	const y = req.nodes.map((p) => p.y);
	const sane = (v: number) => Number.isFinite(v) && Math.abs(v) <= LIMIT;
	const keep = req.nodes.map((p, i) => i).filter((i) => {
		const p = req.nodes[i];
		return [p.x, p.y, p.l, p.t, p.r, p.b].every((v) => v === undefined || sane(v));
	});
	if (keep.length < req.nodes.length) console.warn(`[truss-network] ${req.nodes.length - keep.length} entities with coordinates that are not finite or beyond ±${LIMIT} were left where they are, out of the layout.`);
	// canonical order: nodes by id (then by where they were, for equal ids), links by id, else by their ends
	keep.sort((a, b) => cmp(req.nodes[a].id, req.nodes[b].id) || a - b);
	const at = new Int32Array(req.nodes.length).fill(-1);
	keep.forEach((i, k) => (at[i] = k));
	const valid = (e: LayoutEdge) => Number.isInteger(e.a) && Number.isInteger(e.b) && e.a >= 0 && e.b >= 0 && e.a < at.length && e.b < at.length && at[e.a] >= 0 && at[e.b] >= 0;
	const edgeKey = (e: LayoutEdge) => `${e.id ?? ''}\u0000${req.nodes[e.a].id}\u0000${req.nodes[e.b].id}\u0000${e.ax ?? ''}\u0000${e.bx ?? ''}`;
	const edges = req.edges
		.filter(valid)
		.map((e) => ({ e, k: edgeKey(e) }))
		.sort((p, q) => cmp(p.k, q.k))
		.map(({ e }) => ({ ...e, a: at[e.a], b: at[e.b] }));
	const canon: LayoutRequest = { ...req, nodes: keep.map((i) => req.nodes[i]), edges };
	const part = canon.kind === 'themeline-order' ? null : focus(canon);
	const index = part ? part.index : canon.nodes.map((_, k) => k);
	const out = run(part ? part.req : canon);
	index.forEach((k, j) => {
		const i = keep[k];
		x[i] = out.x[j];
		y[i] = out.y[j];
	});
	return { x, y, ms: performance.now() - t0 };
}

/** Coordinates beyond this (or not finite) are left out of a layout. */
export const LIMIT = 1e9;
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function run(req: LayoutRequest): { x: number[]; y: number[] } {
	const s = new State(req);
	const solid = s.movable.filter((i) => !s.nodes[i].line).length;
	const large = solid > 1000;
	if (req.kind === 'themeline-order') themelineOrder(s);
	else {
		// theme lines stay put in every other kind
		for (const i of s.movable) if (s.nodes[i].line) s.nodes[i] = { ...s.nodes[i], move: 0 };
		s.movable = s.movable.filter((i) => s.nodes[i].move);
		if (req.kind === 'circular') circular(s);
		else if (req.kind === 'hierarchical') hierarchical(s);
		else if (req.kind === 'grouped') grouped(s);
		else if (req.kind === 'minimize-crossings') minimizeCrossings(s);
		else force(s);
		// hierarchical rows are already spaced for their labels; stretching along a link would break the rows
		if (req.kind !== 'hierarchical') stretch(s);
		if (req.kind === 'force') separate(s, large ? 4 : 12);
		new Tidy(s).run(large ? 3 : 10, large ? 3 : 8);
		// the readability pass can leave crossings that the local search cuts: it runs again (and the readability pass after it) until it
		// cuts none, so a second run finds nothing left to cut
		if (req.kind === 'minimize-crossings') for (let round = 0; round < 3 && untangle(s); round++) new Tidy(s).run(large ? 3 : 10, large ? 3 : 8);
	}
	return { x: Array.from(s.X), y: Array.from(s.Y) };
}

/** Messages between the component and its layout worker. */
export type LayoutMessage = { id: number; req: LayoutRequest };
export type LayoutReply = { id: number; res?: LayoutResult; error?: string };

/** What the worker does with a message (kept here so the page can run and test it too). */
export function handle(msg: LayoutMessage): LayoutReply {
	try {
		return { id: msg.id, res: computeLayout(msg.req) };
	} catch (e) {
		return { id: msg.id, error: e instanceof Error ? e.message : String(e) };
	}
}
