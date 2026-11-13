/**
 * Pure helpers for large point sets: input normalisation, validation, projection, and the grid aggregation behind
 * clusters and the heatmap. Points live in typed arrays (no per-point OpenLayers objects), so a million points cost
 * a few tens of MB and one pass over the arrays per view change.
 */
import type { ClusterStat, Props } from './style.js';

export type PointInput = { lon: number; lat: number; [property: string]: unknown };
export type PointsGeoJSON = { type: 'FeatureCollection'; features: { type?: 'Feature'; properties?: Props | null; geometry?: { type: string; coordinates?: unknown } | null }[] };
/** A point set: an array of `{ lon, lat, ...properties }` or a GeoJSON FeatureCollection (`Point` and `MultiPoint` features are used). */
export type PointsInput = PointInput[] | PointsGeoJSON;
/** How a point set is drawn: individual points, clusters with counts, or a density heatmap. `auto` picks `points` up to {@link AUTO_CLUSTER_ABOVE} points and `cluster` beyond. */
export type PointsMode = 'auto' | 'points' | 'cluster' | 'heatmap';
export type HeatmapOptions = {
	/** Blob radius in px. Default 8. */
	radius?: number;
	/** Blur in px. Default 12. */
	blur?: number;
	/** Property whose (non-negative) numeric value weights each point; every point weighs 1 when unset. */
	weightBy?: string;
	/** Colours low to high. Default: the sequential chart ramp. */
	gradient?: string[];
	/** Legend heading. Default: `weightBy`, else `Density`. */
	title?: string;
};

/** Extent in EPSG:3857 metres, `[minX, minY, maxX, maxY]`. */
export type Extent = [number, number, number, number];

/** Point sets up to this size are drawn as individual points in `auto` mode. */
export const AUTO_CLUSTER_ABOVE = 2000;
/** `pointsMode="points"` draws at most this many points individually; larger sets cluster instead. */
export const POINTS_MAX = 100_000;
/** Point sets up to this size are clustered by OpenLayers' own `Cluster` source; larger ones by the typed-array grid. */
export const NATIVE_CLUSTER_MAX = 20000;
/** Ceiling on the number of cells in a grid (memory bound for the aggregation). */
export const MAX_CELLS = 4_000_000;

const R = 6378137;
const MAX_LAT = 85.0511287798;

export function validLonLat(lon: unknown, lat: unknown): boolean {
	return typeof lon === 'number' && typeof lat === 'number' && lon >= -180 && lon <= 180 && lat >= -90 && lat <= 90;
}

/** Web Mercator (EPSG:3857) metres for a lon/lat; latitude is clamped to the projection's limit. */
export function project(lon: number, lat: number): [number, number] {
	const la = Math.min(Math.max(lat, -MAX_LAT), MAX_LAT) * (Math.PI / 180);
	return [(lon * Math.PI * R) / 180, R * Math.log(Math.tan(Math.PI / 4 + la / 2))];
}

export function unproject(x: number, y: number): [number, number] {
	return [(x / R) * (180 / Math.PI), (2 * Math.atan(Math.exp(y / R)) - Math.PI / 2) * (180 / Math.PI)];
}

export type PointStore = {
	n: number;
	/** Projected coordinates. */
	x: Float64Array;
	y: Float64Array;
	/** Property object per point (for plain arrays, the input objects themselves). */
	props: Props[];
	/** Input points dropped for having a coordinate outside lon -180..180 / lat -90..90 or not a number. */
	skipped: number;
};

export const EMPTY_STORE: PointStore = { n: 0, x: new Float64Array(0), y: new Float64Array(0), props: [], skipped: 0 };

/** Reads a point set into typed arrays, dropping invalid coordinates. */
export function toStore(input: PointsInput | undefined | null): PointStore {
	if (!input) return EMPTY_STORE;
	const x: number[] = [], y: number[] = [], props: Props[] = [];
	let skipped = 0;
	const add = (lon: unknown, lat: unknown, p: Props) => {
		if (!validLonLat(lon, lat)) { skipped++; return; }
		const [px, py] = project(lon as number, lat as number);
		x.push(px); y.push(py); props.push(p);
	};
	if (Array.isArray(input)) for (const p of input) add(p.lon, p.lat, p);
	else for (const f of input.features ?? []) {
		const g = f.geometry, p = f.properties ?? {};
		if (g?.type === 'Point') add((g.coordinates as number[])[0], (g.coordinates as number[])[1], p);
		else if (g?.type === 'MultiPoint') for (const c of g.coordinates as number[][]) add(c[0], c[1], p);
	}
	return { n: x.length, x: Float64Array.from(x), y: Float64Array.from(y), props, skipped };
}

/** Extent of all points (EPSG:3857), or `undefined` for an empty set. */
export function storeExtent(store: PointStore): Extent | undefined {
	if (!store.n) return undefined;
	const e: Extent = [Infinity, Infinity, -Infinity, -Infinity];
	for (let i = 0; i < store.n; i++) {
		const x = store.x[i], y = store.y[i];
		if (x < e[0]) e[0] = x;
		if (x > e[2]) e[2] = x;
		if (y < e[1]) e[1] = y;
		if (y > e[3]) e[3] = y;
	}
	return e;
}

/** The mode to draw `n` points in: `auto` resolves by size, and `points` falls back to `cluster` above {@link POINTS_MAX}. */
export function autoMode(n: number, mode: PointsMode = 'auto'): Exclude<PointsMode, 'auto'> {
	if (mode === 'auto') return n > AUTO_CLUSTER_ABOVE ? 'cluster' : 'points';
	return mode === 'points' && n > POINTS_MAX ? 'cluster' : mode;
}

/** Non-negative numeric weight per point from a property (non-numbers weigh 0). Without `by`, `undefined`: every point weighs 1. */
export function weightsOf(store: PointStore, by?: string): Float64Array | undefined {
	if (!by) return undefined;
	const w = new Float64Array(store.n);
	for (let i = 0; i < store.n; i++) { const v = Number(store.props[i][by]); w[i] = v > 0 && isFinite(v) ? v : 0; }
	return w;
}

export type Cell = {
	/** Mean position of the members (EPSG:3857). */
	x: number;
	y: number;
	count: number;
	/** Sum of the members' weights. */
	weight: number;
	/** Index of the first member (the only one when `count` is 1). */
	index: number;
	/** Extent of the members. */
	bbox: Extent;
	/** Stats of the requested numeric properties over the members (see `aggregate`'s `values`). */
	stats?: Record<string, ClusterStat>;
};

/** A property's numeric value per point (`NaN` where it isn't a number), for cluster aggregates. */
export function numbersOf(store: PointStore, by: string): Float64Array {
	const w = new Float64Array(store.n);
	for (let i = 0; i < store.n; i++) { const v = store.props[i][by]; w[i] = typeof v === 'number' || (typeof v === 'string' && v.trim() !== '') ? Number(v) : NaN; }
	return w;
}

export const newStat = (): ClusterStat => ({ sum: 0, min: Infinity, max: -Infinity, n: 0 });
/** Folds a value into running stats; non-finite values are ignored. */
export function addStat(s: ClusterStat, v: number): void {
	if (!Number.isFinite(v)) return;
	s.sum += v; s.n++;
	if (v < s.min) s.min = v;
	if (v > s.max) s.max = v;
}

/**
 * Bins the points inside `extent` into square cells of `cell` metres, aligned to a global grid so cells stay put while
 * panning. Returns one {@link Cell} per occupied bin. If the extent would need more than {@link MAX_CELLS} cells the cell size doubles until it fits.
 */
export function aggregate(store: PointStore, extent: Extent, cell: number, weights?: Float64Array, values?: Record<string, Float64Array>): Cell[] {
	let size = cell;
	const dims = () => {
		const x0 = Math.floor(extent[0] / size), y0 = Math.floor(extent[1] / size);
		return { x0, y0, w: Math.floor(extent[2] / size) - x0 + 1, h: Math.floor(extent[3] / size) - y0 + 1 };
	};
	let d = dims();
	while (d.w * d.h > MAX_CELLS) { size *= 2; d = dims(); }
	const grid = new Int32Array(d.w * d.h);
	const cells: Cell[] = [];
	const keys = values ? Object.keys(values) : [];
	const { x, y } = store;
	for (let i = 0; i < store.n; i++) {
		const px = x[i], py = y[i];
		if (px < extent[0] || px > extent[2] || py < extent[1] || py > extent[3]) continue;
		const g = (Math.floor(py / size) - d.y0) * d.w + Math.floor(px / size) - d.x0;
		const k = grid[g], wt = weights ? weights[i] : 1;
		if (k === 0) {
			const cell: Cell = { x: px, y: py, count: 1, weight: wt, index: i, bbox: [px, py, px, py] };
			if (keys.length) { cell.stats = {}; for (const k of keys) addStat(cell.stats[k] = newStat(), values![k][i]); }
			cells.push(cell);
			grid[g] = cells.length;
		} else {
			const c = cells[k - 1], b = c.bbox;
			c.x += px; c.y += py; c.count++; c.weight += wt;
			if (c.stats) for (const k of keys) addStat(c.stats[k], values![k][i]);
			if (px < b[0]) b[0] = px; else if (px > b[2]) b[2] = px;
			if (py < b[1]) b[1] = py; else if (py > b[3]) b[3] = py;
		}
	}
	for (const c of cells) if (c.count > 1) { c.x /= c.count; c.y /= c.count; }
	return cells;
}

/** Radius (px) of a cluster circle for `count` members: grows with the logarithm of the count, capped. */
export function clusterRadius(count: number): number {
	return Math.min(10 + 7 * Math.log10(Math.max(count, 1)), 32);
}

/** `count` as a short label: `42`, `1.2k`, `35k`, `1.2M`. */
export function compactCount(count: number): string {
	if (count < 1000) return String(count);
	const [v, u] = count < 1e6 ? [count / 1e3, 'k'] : [count / 1e6, 'M'];
	return `${v < 10 ? Math.round(v * 10) / 10 : Math.round(v)}${u}`;
}

/** Lon/lat extent `[west, south, east, north]` of what `fit` accepts: an extent, `{ lon, lat }` points, or GeoJSON. `undefined` when it holds no valid position. */
export function lonLatExtent(target: unknown): [number, number, number, number] | undefined {
	const out: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
	const add = (lon: unknown, lat: unknown) => {
		if (!validLonLat(lon, lat)) return;
		out[0] = Math.min(out[0], lon as number); out[1] = Math.min(out[1], lat as number);
		out[2] = Math.max(out[2], lon as number); out[3] = Math.max(out[3], lat as number);
	};
	const walk = (c: unknown) => { if (Array.isArray(c) && typeof c[0] === 'number') add(c[0], c[1]); else if (Array.isArray(c)) c.forEach(walk); };
	const geo = (g: any): void => {
		if (!g) return;
		if (g.type === 'FeatureCollection') g.features?.forEach(geo);
		else if (g.type === 'Feature') geo(g.geometry);
		else if (g.type === 'GeometryCollection') g.geometries?.forEach(geo);
		else walk(g.coordinates);
	};
	if (Array.isArray(target) && target.length === 4 && target.every((v) => typeof v === 'number')) { add(target[0], target[1]); add(target[2], target[3]); }
	else if (Array.isArray(target)) for (const p of target) { if (p && 'lon' in p) add(p.lon, p.lat); else geo(p); }
	else geo(target);
	return out[0] <= out[2] ? out : undefined;
}
