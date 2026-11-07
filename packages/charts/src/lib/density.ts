/** Pure helpers for DensityChart: data preparation, single-pass binning, hit testing, view maths and the colour ramp. */
import { MAX_SERIES } from './util.js';

export type DensityPoint = { x: number; y: number; group?: string };
export type View = { x0: number; x1: number; y0: number; y1: number };

export type Prepared = {
	xs: ArrayLike<number>;
	ys: ArrayLike<number>;
	/** Palette slot per point, or `null` when nothing is grouped (fast path). */
	g: Uint8Array | null;
	names: string[];
	n: number;
	/** Finite data extent, or `null` when there is nothing finite to plot. */
	extent: View | null;
};

/**
 * Normalises either input style into parallel arrays. Typed arrays are used as-is (no copy).
 * Groups beyond the 8 palette slots, and points without a group in a grouped set, take slot 0.
 */
export function prepare(
	points: DensityPoint[] | undefined,
	xs: ArrayLike<number> | undefined,
	ys: ArrayLike<number> | undefined,
	groupIds?: Uint8Array,
	groupNames?: string[]
): Prepared {
	let px: ArrayLike<number>, py: ArrayLike<number>, g: Uint8Array | null = null, names: string[] = [];
	if (xs && ys) {
		px = xs;
		py = ys;
		if (groupIds && groupNames?.length) {
			g = groupIds;
			names = groupNames.slice(0, MAX_SERIES);
		}
	} else {
		const pts = points ?? [];
		const n = pts.length;
		const fx = new Float64Array(n), fy = new Float64Array(n);
		const ids = new Map<string, number>();
		let fg: Uint8Array | null = null;
		for (let i = 0; i < n; i++) {
			const p = pts[i];
			fx[i] = p.x;
			fy[i] = p.y;
			if (p.group != null) {
				let id = ids.get(p.group);
				if (id === undefined) {
					if (ids.size >= MAX_SERIES) id = 0;
					else { id = ids.size; ids.set(p.group, id); }
				}
				if (!fg) fg = new Uint8Array(n);
				fg[i] = id;
			}
		}
		px = fx;
		py = fy;
		g = fg;
		names = [...ids.keys()];
	}
	const n = Math.min(px.length, py.length);
	return { xs: px, ys: py, g, names, n, extent: extentOf(px, py, n) };
}

/** Finite extent of the first `n` pairs, or `null` when none is finite. */
export function extentOf(px: ArrayLike<number>, py: ArrayLike<number>, n: number): View | null {
	let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
	for (let i = 0; i < n; i++) {
		const x = px[i], y = py[i];
		if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
		if (x < x0) x0 = x;
		if (x > x1) x1 = x;
		if (y < y0) y0 = y;
		if (y > y1) y1 = y;
	}
	return x0 <= x1 ? { x0, x1, y0, y1 } : null;
}

/** Smallest extent holding both (either may be `null`). */
export function mergeExtent(a: View | null, b: View | null): View | null {
	if (!a || !b) return a ?? b;
	return { x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1), y0: Math.min(a.y0, b.y0), y1: Math.max(a.y1, b.y1) };
}

/** What a custom `tooltip` snippet receives. */
export type DensityHover =
	| {
			kind: 'point';
			/** Index into the `points` / `xs` array, or into `highlight.xs` when `highlight` is true. */
			index: number;
			x: number;
			y: number;
			/** Group name (or the highlight name for a highlight). */
			group?: string;
			/** True for a point from the `highlight` set. */
			highlight: boolean;
			/** Per-point label of a highlight, when supplied. */
			label?: string;
	  }
	| { kind: 'bin'; count: number; x0: number; x1: number; y0: number; y1: number };

/** A small set of notable points drawn as markers on top of the heatmap at every zoom. */
export type DensityHighlight = {
	xs: ArrayLike<number>;
	ys: ArrayLike<number>;
	/** Legend entry, default "Highlighted". */
	name?: string;
	/** Optional text per point, shown in the tooltip and the highlights table. */
	labels?: ArrayLike<string>;
};

/**
 * Counts the points inside `v` into `out` (cols x rows, row 0 at the bottom, y up) in one pass, skipping hidden
 * groups and non-finite values. Returns how many points fell inside the view. No allocation.
 */
export function bin(p: Prepared, hid: Uint8Array, v: View, cols: number, rows: number, out: Uint32Array): number {
	out.fill(0, 0, cols * rows);
	const { xs, ys, g, n } = p;
	const sx = cols / (v.x1 - v.x0), sy = rows / (v.y1 - v.y0);
	const lastC = cols - 1, lastR = rows - 1;
	let inside = 0;
	for (let i = 0; i < n; i++) {
		const x = xs[i], y = ys[i];
		// written so NaN fails every comparison
		if (!(x >= v.x0 && x <= v.x1 && y >= v.y0 && y <= v.y1)) continue;
		if (g !== null && hid[g[i]] === 1) continue;
		let c = ((x - v.x0) * sx) | 0, r = ((y - v.y0) * sy) | 0;
		if (c > lastC) c = lastC;
		if (r > lastR) r = lastR;
		out[r * cols + c]++;
		inside++;
	}
	return inside;
}

/** Index of the visible point nearest to the domain position (qx, qy) within `rx`/`ry` domain units, or -1. */
export function nearest(p: Prepared, hid: Uint8Array, qx: number, qy: number, rx: number, ry: number): number {
	const { xs, ys, g, n } = p;
	let best = -1, bd = 1;
	for (let i = 0; i < n; i++) {
		const dx = (xs[i] - qx) / rx;
		if (!(dx >= -1 && dx <= 1)) continue;
		const dy = (ys[i] - qy) / ry;
		if (!(dy >= -1 && dy <= 1)) continue;
		if (g !== null && hid[g[i]] === 1) continue;
		const d = dx * dx + dy * dy;
		if (d <= bd) { bd = d; best = i; }
	}
	return best;
}

const MIN_SPAN = 1e-7;

export const isHome = (v: View, h: View) => v.x1 - v.x0 >= h.x1 - h.x0 && v.y1 - v.y0 >= h.y1 - h.y0;

/** Keeps a window of the given span inside [h0, h1]. */
function fit(lo: number, span: number, h0: number, h1: number) {
	if (span >= h1 - h0) return h0;
	return Math.min(Math.max(lo, h0), h1 - span);
}

/** Zooms by factor `k` (>1 zooms in) keeping the point at fractions (fx, fy from the top) of the plot fixed. */
export function zoomView(v: View, h: View, fx: number, fy: number, k: number): View {
	const sx = Math.min(h.x1 - h.x0, Math.max((h.x1 - h.x0) * MIN_SPAN, (v.x1 - v.x0) / k));
	const sy = Math.min(h.y1 - h.y0, Math.max((h.y1 - h.y0) * MIN_SPAN, (v.y1 - v.y0) / k));
	const ax = v.x0 + fx * (v.x1 - v.x0), ay = v.y1 - fy * (v.y1 - v.y0);
	const x0 = fit(ax - fx * sx, sx, h.x0, h.x1), y1 = fit(ay - (1 - fy) * sy, sy, h.y0, h.y1);
	return { x0, x1: x0 + sx, y0: y1, y1: y1 + sy };
}

/** Shifts the window by fractions of its own span (positive fx moves right, positive fy moves up). */
export function panView(v: View, h: View, fx: number, fy: number): View {
	const sx = v.x1 - v.x0, sy = v.y1 - v.y0;
	const x0 = fit(v.x0 + fx * sx, sx, h.x0, h.x1), y0 = fit(v.y0 + fy * sy, sy, h.y0, h.y1);
	return { x0, x1: x0 + sx, y0, y1: y0 + sy };
}

/** Fallback sequential ramp (colour-blind safe, readable on light and dark surfaces); overridden by `--trc-seq-1..9`. */
export const DEFAULT_RAMP = ['#3b528b', '#21918c', '#5ec962', '#fde725'];

/** `#rrggbb` or `rgb[a](r, g, b…)` (the forms a canvas returns for fillStyle) to [r, g, b]. */
export function parseColor(s: string): [number, number, number] {
	if (s[0] === '#') return [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
	const m = s.match(/[\d.]+/g)!.map(Number);
	return [m[0], m[1], m[2]];
}

/** Interpolates the ramp at t in [0, 1]. */
export function rampColor(stops: [number, number, number][], t: number): string {
	const pos = Math.min(Math.max(t, 0), 1) * (stops.length - 1);
	const i = Math.min(Math.floor(pos), stops.length - 2), f = pos - i;
	const a = stops[i], b = stops[i + 1];
	return `rgb(${Math.round(a[0] + (b[0] - a[0]) * f)},${Math.round(a[1] + (b[1] - a[1]) * f)},${Math.round(a[2] + (b[2] - a[2]) * f)})`;
}
