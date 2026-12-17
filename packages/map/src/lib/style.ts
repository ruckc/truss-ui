/** Pure helpers for data-driven map styling: colour maths, scales, domains and the compiled style a layer calls per feature. */

import { labelFor } from './labels.js';

/** English defaults for the texts this module builds; `configureLabels({ Map: { feature, count } })` translates them. */
const STYLE_DEFAULTS = { feature: 'Feature', count: 'Count' };

export type Props = Record<string, unknown>;
export type Rgb = [number, number, number];

/** Palettes for colour scales, resolved from the truss chart tokens (`--trc-seq-*`, `--trc-div-*`, `--trc-s*`). */
export type Palettes = { sequential: string[]; diverging: string[]; categorical: string[]; other: string };

/** Marker or point radius (px) from a numeric property. */
export type SizeSpec = {
	/** Property name. */
	by: string;
	/** Output radii `[min, max]` in px. Default `[3, 14]`. */
	range?: [number, number];
	/** Input values mapped to the ends of `range`. Default: the data's min and max. Values outside are clamped. */
	domain?: [number, number];
	/** `sqrt` makes the marker's area, not its radius, proportional to the value. Default `linear`. */
	scale?: 'linear' | 'sqrt' | 'log';
	/** Legend heading. Default: the property name. */
	title?: string;
	/** Legend value formatter, e.g. `(v) => v.toFixed(1)`. Default: a short plain number. */
	format?: (value: number) => string;
};

/** Colour from a property: a numeric ramp from the chart palette, or categories in the chart's series colours. */
export type ColorSpec = {
	/** Property name. */
	by: string;
	/** `sequential` (low to high), `diverging` (two poles around `midpoint`), or `categorical` (distinct values, series palette). Default: `sequential` for a numeric property, `categorical` otherwise. */
	scale?: 'sequential' | 'diverging' | 'categorical';
	/** Numeric scales: values mapped to the ends of the ramp. Default: the data's min and max. */
	domain?: [number, number];
	/** Diverging only: the value at the neutral centre. Default: the middle of `domain`. */
	midpoint?: number;
	/** Categorical only: the categories in palette order. Default: the distinct values in order of appearance. The ninth and later categories are neutral grey. */
	categories?: string[];
	/**
	 * Categorical only: the categories' names in the legend, when the property holds ids or codes (#379): a map from value to name
	 * (`{ lc: 'Land cover' }`; a value it leaves out shows as is) or a function of the value.
	 */
	labels?: Record<string, string> | ((value: string) => string);
	/** Your own colours, low to high (numeric scales) or one per category, replacing the chart palette. Any CSS hex colour. */
	stops?: string[];
	/** Legend heading. Default: the property name. */
	title?: string;
	/** Legend value formatter for numeric scales (the ends of the ramp). Default: a short plain number. */
	format?: (value: number) => string;
};

/** An aggregate over a cluster's members: their `count`, or the `sum`, `mean`, `min` or `max` of a numeric property. */
export type ClusterAgg = 'count' | 'sum' | 'mean' | 'min' | 'max';
/** What a cluster is sized or coloured by: `'count'` (or `{ agg: 'count' }`), or `{ agg, prop }` over a numeric property. */
export type ClusterBy = 'count' | { agg: ClusterAgg; prop?: string };

export type ClusterSizeSpec = {
	by: ClusterBy;
	/** Output radii `[min, max]` in px. Default `[10, 32]`. */
	range?: [number, number];
	/** Aggregate values mapped to the ends of `range`. Default: derived from the whole data set, so sizes stay put while panning. */
	domain?: [number, number];
	/** Default `log` for `count` and `sum` (they span orders of magnitude), `linear` otherwise. */
	scale?: 'linear' | 'sqrt' | 'log';
	title?: string;
	format?: (value: number) => string;
};

export type ClusterColorSpec = {
	by: ClusterBy;
	/** Colours low to high. Default: the sequential chart ramp. */
	stops?: string[];
	domain?: [number, number];
	/** Default `log` for `count` and `sum`, `linear` otherwise. */
	scale?: 'linear' | 'sqrt' | 'log';
	title?: string;
	format?: (value: number) => string;
};

/** Styling of clusters (`pointsMode: 'cluster'`) from aggregates of their members. Without it clusters grow with the log of their count in the primary colour. */
export type ClusterStyle = {
	size?: ClusterSizeSpec | number;
	color?: ClusterColorSpec | string;
	opacity?: number;
};

/** Sum, min, max and number of numeric values of one property over a cluster's members. */
export type ClusterStat = { sum: number; min: number; max: number; n: number };
/** What a cluster knows about its members: how many, and the stats of the properties the cluster style needs. */
export type ClusterInfo = { count: number; stats?: Record<string, ClusterStat> };

/** Data-driven styling for points and GeoJSON features. Each of `size` and `color` takes a spec, a constant, or a function of the feature's properties. */
export type MapStyle = {
	size?: SizeSpec | number | ((properties: Props) => number);
	color?: ColorSpec | string | ((properties: Props) => string);
	/** Fill opacity 0 to 1. Default 0.85 for points, 0.14 for shapes. */
	opacity?: number;
};

export type LegendSize = { by: string; title: string; domain: [number, number]; range: [number, number]; steps: { value: number; radius: number; label: string }[] };
export type LegendColor = { by: string; title: string; scale: 'sequential' | 'diverging' | 'categorical'; domain?: [number, number]; labels?: [string, string]; gradient?: string; categories?: { label: string; color: string }[] };
export type LegendInfo = {
	size?: LegendSize;
	color?: LegendColor;
	/** Legend for cluster size / colour (aggregates). */
	clusterSize?: LegendSize;
	clusterColor?: LegendColor;
	/** Heatmap ramp, low to high density. */
	heatmap?: LegendColor;
};

/** The ramps used when the chart tokens are not defined; they match `charts.css` in light mode. */
export const DEFAULT_PALETTES: Palettes = {
	sequential: ['#eaf3fe', '#c5ddfc', '#97c1f7', '#64a1ee', '#3a81d7', '#1d60ad', '#10427b'],
	diverging: ['#11458c', '#3c79d1', '#94b9f1', '#f0eeeb', '#ebaf86', '#d26c28', '#993e02'],
	categorical: ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948'],
	other: '#888888'
};

/** `#rgb`, `#rrggbb` or `rgb[a](r, g, b…)` to [r, g, b]; `undefined` for anything else (named colours, `var()`). */
export function parseColor(s: string): Rgb | undefined {
	const hex = /^#([0-9a-f]{6}|[0-9a-f]{3})(?![0-9a-f])/i.exec(s.trim());
	if (hex) {
		const h = hex[1].length === 3 ? hex[1].replace(/./g, '$&$&') : hex[1];
		const n = parseInt(h, 16);
		return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
	}
	const m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(s.trim());
	return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : undefined;
}

/** `color` with an alpha channel. A colour that can't be parsed is returned unchanged. */
export function withAlpha(color: string, a: number): string {
	const c = parseColor(color);
	return c ? `rgba(${c[0]},${c[1]},${c[2]},${a})` : color;
}

/** The colour at `t` (0 to 1, clamped) along evenly spaced `stops`, linearly interpolated in sRGB, as `#rrggbb`. */
export function rampColor(stops: string[], t: number): string {
	const rgb = stops.map((s): Rgb => parseColor(s) ?? [136, 136, 136]);
	if (rgb.length === 1) return toHex(rgb[0]);
	const pos = Math.min(Math.max(Number.isFinite(t) ? t : 0, 0), 1) * (rgb.length - 1);
	const i = Math.min(Math.floor(pos), rgb.length - 2), f = pos - i;
	return toHex(rgb[i].map((v, k) => v + (rgb[i + 1][k] - v) * f) as unknown as Rgb);
}

const toHex = (c: Rgb) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

/** A number for a legend: whole numbers and values from 100 up as is, others to 3 significant figures. */
export function formatNumber(v: number): string {
	return Number.isInteger(v) || Math.abs(v) >= 100 ? String(Math.round(v * 100) / 100) : String(Number(v.toPrecision(3)));
}

/** A CSS `linear-gradient` over `stops`, left to right. */
export function cssGradient(stops: string[]): string {
	return `linear-gradient(to right, ${stops.join(', ')})`;
}

/** `[min, max]` of the finite numbers among `values` (numeric strings count), or `undefined` when there are none. */
export function extentOf(values: Iterable<unknown>): [number, number] | undefined {
	let lo = Infinity, hi = -Infinity;
	for (const v of values) {
		const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
		if (!Number.isFinite(n)) continue;
		if (n < lo) lo = n;
		if (n > hi) hi = n;
	}
	return lo <= hi ? [lo, hi] : undefined;
}

/** A function from a value to `range`: linear, or `sqrt` for area-proportional symbols. Clamped to the domain; a flat domain maps to the middle of the range; `NaN` maps to the low end. */
export function scaleOf(domain: [number, number], range: [number, number], kind: 'linear' | 'sqrt' | 'log' = 'linear'): (v: number) => number {
	const [d0, d1] = domain, [r0, r1] = range;
	return (v) => {
		if (d1 === d0) return (r0 + r1) / 2;
		const t = Math.min(Math.max((v - d0) / (d1 - d0) || 0, 0), 1);
		return r0 + (r1 - r0) * (kind === 'sqrt' ? Math.sqrt(t) : kind === 'log' ? Math.log1p(t * (Math.E ** 4 - 1)) / 4 : t);
	};
}

/** Distinct values of `by` in order of appearance. */
export function categoriesOf(rows: Iterable<Props>, by: string): string[] {
	const seen = new Set<string>();
	for (const r of rows) { const v = r[by]; if (v !== undefined && v !== null) seen.add(String(v)); }
	return [...seen];
}

export type Compiled = {
	/** Radius in px for a feature's properties, or `undefined` when no size is configured. */
	size?: (p: Props) => number;
	/** Colour for a feature's properties, or `undefined` when no colour is configured. */
	color?: (p: Props) => string;
	opacity?: number;
	legend: LegendInfo;
};

/** Whether two specs say the same thing: equal values, lists and label maps, the same functions. */
export function sameSpec(a: unknown, b: unknown): boolean {
	if (Object.is(a, b)) return true;
	if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
	const ka = Object.keys(a).filter((k) => (a as Props)[k] !== undefined), kb = Object.keys(b).filter((k) => (b as Props)[k] !== undefined);
	return ka.length === kb.length && ka.every((k) => sameSpec((a as Props)[k], (b as Props)[k]));
}

/**
 * Turns a style into per-feature functions. `rows` are the features' property objects, read once to find each
 * spec's domain or categories (not when given, nor for function and constant forms).
 */
export function compileStyle(style: MapStyle | undefined, rows: Iterable<Props>, palettes: Palettes = DEFAULT_PALETTES): Compiled {
	return compileStyles([{ style, rows }], palettes)[0];
}

/**
 * #379: {@link compileStyle} for several sets of features at once (the map's own data and its layers). Sets with the same `size` or
 * `color` spec share one scale, found over all their rows, and one legend object, so a value looks the same in each of them.
 */
export function compileStyles(sets: { style: MapStyle | undefined; rows: Iterable<Props> }[], palettes: Palettes = DEFAULT_PALETTES): Compiled[] {
	const all = sets.map((s) => ({ style: s.style, rows: s.style ? [...s.rows] : [] }));
	const shared = <S extends object, R>(specOf: (s: MapStyle) => unknown, build: (spec: S, rows: Props[]) => R) => {
		const groups: { spec: S; rows: Props[][]; built?: R }[] = [];
		const of = all.map(({ style, rows }) => {
			const spec = style && specOf(style);
			if (!spec || typeof spec !== 'object') return undefined;
			let g = groups.find((x) => sameSpec(x.spec, spec));
			if (!g) groups.push(g = { spec: spec as S, rows: [] });
			g.rows.push(rows);
			return g;
		});
		return of.map((g) => g && (g.built ??= build(g.spec, g.rows.length === 1 ? g.rows[0] : g.rows.flat())));
	};
	const sizes = shared((s) => s.size, (spec: SizeSpec, rows) => compileSize(spec, rows));
	const colors = shared((s) => s.color, (spec: ColorSpec, rows) => compileColor(spec, rows, palettes));
	return all.map(({ style }, i) => {
		const sz = style?.size, co = style?.color, legend: LegendInfo = {};
		if (sizes[i]) legend.size = sizes[i].legend;
		if (colors[i]) legend.color = colors[i].legend;
		return {
			size: typeof sz === 'function' ? sz : typeof sz === 'number' ? () => sz : sizes[i]?.of,
			color: typeof co === 'function' ? co : typeof co === 'string' ? () => co : colors[i]?.of,
			opacity: style?.opacity, legend
		};
	});
}

function compileSize(sz: SizeSpec, list: Props[]): { of: (p: Props) => number; legend: LegendSize } {
	const range = sz.range ?? [3, 14];
	const domain = sz.domain ?? extentOf(list.map((r) => r[sz.by])) ?? [0, 1];
	const f = scaleOf(domain, range, sz.scale);
	const mid = (domain[0] + domain[1]) / 2;
	const values = domain[0] === domain[1] ? [domain[0]] : [domain[0], mid, domain[1]];
	const fmt = sz.format ?? formatNumber;
	return { of: (p) => f(Number(p[sz.by])), legend: { by: sz.by, title: sz.title ?? sz.by, domain, range, steps: values.map((value) => ({ value, radius: f(value), label: fmt(value) })) } };
}

function compileColor(co: ColorSpec, list: Props[], palettes: Palettes): { of: (p: Props) => string; legend: LegendColor } {
	const scale = co.scale ?? (extentOf(list.map((r) => r[co.by])) ? 'sequential' : 'categorical');
	if (scale === 'categorical') {
		const cats = co.categories ?? categoriesOf(list, co.by);
		const pal = co.stops ?? palettes.categorical;
		const colorOf = (c: string) => { const i = cats.indexOf(c); return i < 0 || i >= pal.length ? palettes.other : pal[i]; };
		const names = co.labels;
		const nameOf = (c: string) => (typeof names === 'function' ? names(c) : names && Object.hasOwn(names, c) ? names[c] : undefined) ?? c;
		return { of: (p) => colorOf(String(p[co.by])), legend: { by: co.by, title: co.title ?? co.by, scale, categories: cats.map((value) => ({ label: nameOf(value), color: colorOf(value) })) } };
	}
	const stops = co.stops && co.stops.length > 1 ? co.stops : scale === 'diverging' ? palettes.diverging : palettes.sequential;
	const domain = co.domain ?? extentOf(list.map((r) => r[co.by])) ?? [0, 1];
	const mid = co.midpoint ?? (domain[0] + domain[1]) / 2;
	// a diverging scale spends half the ramp on each side of the midpoint; a flat side collapses onto the centre
	const t = (v: number) => {
		if (isNaN(v)) return 0;
		if (scale === 'sequential') return domain[1] === domain[0] ? 0.5 : (v - domain[0]) / (domain[1] - domain[0]);
		return v < mid ? (0.5 * (v - domain[0])) / (mid - domain[0]) : domain[1] === mid ? 0.5 : 0.5 + (0.5 * (v - mid)) / (domain[1] - mid);
	};
	const fmt = co.format ?? formatNumber;
	return { of: (p) => rampColor(stops, t(Number(p[co.by]))), legend: { by: co.by, title: co.title ?? co.by, scale, domain, labels: [fmt(domain[0]), fmt(domain[1])], gradient: cssGradient(stops) } };
}

/** The outline of a pie marker. Default: black, 1px. */
export type PieStroke = { color: string; width: number };

export const PIE_MAX = 6;

/** The pie outline `stroke` describes (a colour string, an object, or nothing for the default), width falling back to `width` then 1. */
export function pieStroke(stroke: string | Partial<PieStroke> | undefined, width?: number): PieStroke {
	if (stroke && typeof stroke === 'object') return { color: stroke.color ?? '#000000', width: stroke.width ?? width ?? 1 };
	return { color: stroke || '#000000', width: width ?? 1 };
}

/** The cache key of a pie icon: its (at most six) colours, radius and outline. */
export function pieKey(colors: string[], radius: number, stroke: PieStroke): string {
	return `${colors.slice(0, PIE_MAX).join(',')}|${radius}|${stroke.color}|${stroke.width}`;
}

/**
 * Draw a pie marker to a canvas: `colors` (1 to 6) as equal slices from 12 o'clock, clockwise, outlined by `stroke`.
 * The canvas is `ratio` times larger than the marker's CSS size (`2 * radius + stroke width + 2` px square); the marker is centred.
 */
export function drawPie(colors: string[], radius: number, stroke: PieStroke, ratio = 1, doc: Document = document): HTMLCanvasElement {
	const cols = colors.slice(0, PIE_MAX);
	const size = Math.ceil(2 * radius + stroke.width + 2);
	const cv = doc.createElement('canvas');
	cv.width = cv.height = Math.ceil(size * ratio);
	const g = cv.getContext('2d')!;
	g.scale(ratio, ratio);
	const c = size / 2;
	g.lineJoin = 'round';
	g.strokeStyle = stroke.color;
	g.lineWidth = stroke.width;
	if (cols.length === 1) {
		g.beginPath(); g.arc(c, c, radius, 0, Math.PI * 2);
		g.fillStyle = cols[0]; g.fill();
		if (stroke.width > 0) g.stroke();
		return cv;
	}
	const step = (Math.PI * 2) / cols.length;
	cols.forEach((col, i) => {
		const a0 = -Math.PI / 2 + i * step;
		g.beginPath(); g.moveTo(c, c); g.arc(c, c, radius, a0, a0 + step); g.closePath();
		g.fillStyle = col; g.fill();
		if (stroke.width > 0) g.stroke();
	});
	return cv;
}

/** Per-feature drawing overrides. Any field left out keeps the feature's default (or data-driven) look. */
export type FeatureStyle = {
	/** Fill colour of polygons, and of points that have no `markerColor`. */
	fill?: string;
	/** Fill opacity 0 to 1 (polygons, and points). */
	opacity?: number;
	/** Outline / line colour. For a pie (`colors`) the outline as `{ color, width }`; a plain colour string works there too. */
	stroke?: string | PieStroke;
	/** Outline / line width in px. */
	strokeWidth?: number;
	/** Outline / line opacity 0 to 1. Default: the colour as given. */
	strokeOpacity?: number;
	/** Point radius in px. */
	radius?: number;
	/** Points only: the marker's colour (simplestyle `marker-color`). Wins over `fill` for points; polygons and lines ignore it. */
	markerColor?: string;
	/**
	 * Points only: a symbol drawn inside the marker (simplestyle `marker-symbol`). One or two characters (a letter, a digit, an emoji) or a
	 * number up to 999 are drawn in black or white, whichever reads on the marker, and the marker grows to at least a 9px radius to hold it.
	 * Anything longer (a Maki icon name such as `rail`) is not drawn: no icon set is bundled.
	 */
	symbol?: string;
	/**
	 * Points only: draw a pie marker instead of a dot. One colour is a filled circle; two to six (extra ones are ignored) are equal slices
	 * starting at 12 o'clock and running clockwise. Any CSS colour, e.g. hex strings straight from your data. Wins over `fill`.
	 */
	colors?: string[];
	/** Text drawn next to the feature. */
	label?: string;
	/**
	 * Stacking order among the features of the same layer (#379): higher is drawn above and is hit first by clicks, hover and the tooltip.
	 * Default 0. Features with the same value keep the layer's `renderOrder`; layers stack by their own `zIndex`.
	 */
	zIndex?: number;
};

/**
 * In which order a layer draws its features, first to last, so the last is on top (#379): `'area'` puts the largest polygons at the bottom
 * (equal areas, lines and points keep their data order), a function compares two features' properties as `Array.prototype.sort` does.
 * Clicks and hover follow it. Within one `FeatureStyle.zIndex`, polygons are always below lines, and lines below points.
 */
export type MapRenderOrder = 'area' | ((a: Props, b: Props) => number);

/** simplestyle-spec `marker-size` names as marker radii in px (`marker-size` may also be a radius in px). */
export const MARKER_SIZES = { small: 5, medium: 7, large: 10 } as const;

/** The simplestyle-spec 1.1 keys, and `title` (the label). A default popup leaves them out. */
export const SIMPLESTYLE_KEYS = ['marker-size', 'marker-symbol', 'marker-color', 'stroke', 'stroke-opacity', 'stroke-width', 'fill', 'fill-opacity', 'title'] as const;

const num = (v: unknown): number | undefined => {
	const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
	return Number.isFinite(n) ? n : undefined;
};
const unit = (v: unknown) => { const n = num(v); return n === undefined ? undefined : Math.min(Math.max(n, 0), 1); };
const str = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? String(v) : col(v));
const col = (v: unknown) => (typeof v === 'string' && v.trim() !== '' ? v.trim() : undefined);
const size = (v: unknown) => { const k = typeof v === 'string' ? v.trim().toLowerCase() : ''; return k in MARKER_SIZES ? MARKER_SIZES[k as keyof typeof MARKER_SIZES] : num(v); };

/** How each simplestyle key (and `title`) reads into a {@link FeatureStyle} field. */
const SIMPLE: [string, keyof FeatureStyle, (v: unknown) => unknown][] = [
	['fill', 'fill', col], ['fill-opacity', 'opacity', unit], ['stroke', 'stroke', col], ['stroke-width', 'strokeWidth', num], ['stroke-opacity', 'strokeOpacity', unit],
	['marker-size', 'radius', size], ['marker-color', 'markerColor', col], ['marker-symbol', 'symbol', str], ['title', 'label', (v) => v]
];

/**
 * The style a GeoJSON feature carries in its own properties: a `style` object ({@link FeatureStyle}) and/or the simplestyle-spec 1.1 keys
 * `marker-color`, `marker-size` (`small`, `medium`, `large`, or a radius in px), `marker-symbol`, `stroke`, `stroke-width`, `stroke-opacity`,
 * `fill` and `fill-opacity`, plus `title` (the label). Numbers may be numeric strings, opacities are clamped to 0..1, and values that do not
 * parse are ignored. A `style` object wins over the simplestyle keys. The spec's own defaults (grey markers) are not applied: what a feature
 * leaves out takes the layer's style, then the theme.
 */
export function propertyStyle(p: Props): FeatureStyle {
	const out: FeatureStyle = {};
	for (const [k, to, read] of SIMPLE) {
		const v = p[k] === undefined || p[k] === null ? undefined : read(p[k]);
		if (v !== undefined) (out as Record<string, unknown>)[to] = v;
	}
	const s = p.style;
	return s && typeof s === 'object' ? { ...out, ...(s as FeatureStyle) } : out;
}

/** The part of a marker symbol ({@link FeatureStyle.symbol}) that can be drawn as text: at most two characters (an emoji counts as one), or a number up to 999; else `undefined`. */
export function drawableSymbol(s: string | undefined): string | undefined {
	if (!s) return undefined;
	if (/^\d{1,3}$/.test(s)) return s;
	return [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)].length <= 2 ? s : undefined;
}

/** A feature's heading for a popup: its `name`, `title`, `label`, or `id` property, else `Feature`. */
export function featureTitle(p: Props): string {
	for (const k of ['name', 'title', 'label', 'id']) if (p[k] !== undefined && p[k] !== null && p[k] !== '') return String(p[k]);
	return labelFor('Map', 'feature', STYLE_DEFAULTS.feature);
}

/** The properties a default popup lists: at most `max` entries, without styling keys, empty values and internals; objects as JSON. */
export function popupEntries(p: Props, max = 8): [string, string][] {
	const skip = new Set(['geometry', 'style', 'kind', ...SIMPLESTYLE_KEYS, '_cluster']);
	const out: [string, string][] = [];
	for (const [k, v] of Object.entries(p)) {
		if (skip.has(k) || v === undefined || v === null || v === '') continue;
		out.push([k, typeof v === 'object' ? JSON.stringify(v) : String(v)]);
		if (out.length === max) break;
	}
	return out;
}

/** The value of a cluster aggregate: its member count, or the sum/mean/min/max of `prop` over its numeric members (`NaN` when it has none). */
export function clusterValue(by: ClusterBy, c: ClusterInfo): number {
	const agg = by === 'count' ? 'count' : by.agg;
	if (agg === 'count') return c.count;
	const st = c.stats?.[(by as { prop?: string }).prop ?? ''];
	if (!st || !st.n) return NaN;
	return agg === 'sum' ? st.sum : agg === 'mean' ? st.sum / st.n : agg === 'min' ? st.min : st.max;
}

const byProp = (by: ClusterBy) => (by === 'count' ? undefined : by.agg === 'count' ? undefined : by.prop);
const byLabel = (by: ClusterBy) => (by === 'count' || by.agg === 'count' ? labelFor('Map', 'count', STYLE_DEFAULTS.count) : `${by.agg[0].toUpperCase()}${by.agg.slice(1)} ${by.prop}`);

/** Properties whose stats a cluster style needs (so clusters collect only those). */
export function clusterProps(cs: ClusterStyle | undefined): string[] {
	const out = new Set<string>();
	for (const s of [cs?.size, cs?.color]) if (s && typeof s === 'object') { const p = byProp(s.by); if (p) out.add(p); }
	return [...out];
}

export type CompiledCluster = {
	/** Radius in px for a cluster, or `undefined` for the default (grows with the log of the count). */
	size?: (c: ClusterInfo) => number;
	/** Fill colour for a cluster, or `undefined` for the primary colour. */
	color?: (c: ClusterInfo) => string;
	opacity?: number;
	legend: Pick<LegendInfo, 'clusterSize' | 'clusterColor'>;
};

/**
 * Compiles a cluster style. `rows` are the point set's property objects, read once to find the default domains
 * (the data's own extent of the aggregated property, `[2, n]` for count, `[min, total]` for sum), so a cluster keeps its
 * size and colour while you pan and zoom.
 */
export function compileCluster(cs: ClusterStyle | undefined, rows: Props[], palettes: Palettes = DEFAULT_PALETTES): CompiledCluster {
	const out: CompiledCluster = { opacity: cs?.opacity, legend: {} };
	if (!cs) return out;
	const domainOf = (by: ClusterBy, given?: [number, number]): [number, number] => {
		if (given) return given;
		const prop = byProp(by);
		if (!prop) return [2, Math.max(rows.length, 3)];
		const e = extentOf(rows.map((r) => r[prop])) ?? [0, 1];
		if (by !== 'count' && by.agg === 'sum') { let t = 0; for (const r of rows) { const v = Number(r[prop]); if (Number.isFinite(v)) t += v; } return [Math.min(e[0], t), t]; }
		return e;
	};
	const kindOf = (by: ClusterBy, k?: 'linear' | 'sqrt' | 'log') => k ?? (by === 'count' || by.agg === 'count' || by.agg === 'sum' ? 'log' : 'linear');

	const sz = cs.size;
	if (typeof sz === 'number') out.size = () => sz;
	else if (sz) {
		const range = sz.range ?? [10, 32], domain = domainOf(sz.by, sz.domain), kind = kindOf(sz.by, sz.scale), f = scaleOf(domain, range, kind);
		out.size = (c) => f(clusterValue(sz.by, c));
		const mid = kind === 'log' ? domain[0] + (domain[1] - domain[0]) * 0.1 : (domain[0] + domain[1]) / 2;
		const fmt = sz.format ?? formatNumber;
		const values = domain[0] === domain[1] ? [domain[0]] : [domain[0], mid, domain[1]];
		out.legend.clusterSize = { by: byLabel(sz.by), title: sz.title ?? byLabel(sz.by), domain, range, steps: values.map((value) => ({ value, radius: f(value), label: fmt(value) })) };
	}

	const co = cs.color;
	if (typeof co === 'string') out.color = () => co;
	else if (co) {
		const stops = co.stops && co.stops.length > 1 ? co.stops : palettes.sequential;
		const domain = domainOf(co.by, co.domain), f = scaleOf(domain, [0, 1], kindOf(co.by, co.scale));
		out.color = (c) => { const v = clusterValue(co.by, c); return rampColor(stops, Number.isFinite(v) ? f(v) : 0); };
		const fmt = co.format ?? formatNumber;
		out.legend.clusterColor = { by: byLabel(co.by), title: co.title ?? byLabel(co.by), scale: 'sequential', domain, labels: [fmt(domain[0]), fmt(domain[1])], gradient: cssGradient(stops) };
	}
	return out;
}

/** Whether `color` is light enough that dark text reads on it. Colours that can't be parsed count as dark. */
export function isLight(color: string): boolean {
	const c = parseColor(color);
	return !!c && 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2] > 160;
}
