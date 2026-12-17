/**
 * The Map's feature look as OpenLayers styles, for layers your app builds itself (`@ruckc/truss-ol/ol-style`). This module imports `ol`, so it
 * is a separate entry: import it from client-only code (the Map loads it lazily, so OpenLayers never reaches the server render).
 */
import { Circle as CircleStyle, Fill, Icon, Stroke, Style, Text } from 'ol/style.js';
import type { FeatureLike } from 'ol/Feature.js';
import { readColorTokens } from '@ruckc/truss-ui';
import { drawPie, drawableSymbol, isLight, pieKey, pieStroke, propertyStyle, withAlpha, type FeatureStyle, type PieStroke, type Props } from './style.js';

export { propertyStyle, drawableSymbol, MARKER_SIZES, SIMPLESTYLE_KEYS, type FeatureStyle } from './style.js';

/** The theme colours a feature style uses, resolved to concrete colours (canvas styles cannot read CSS variables). */
export type MapTokens = { primary: string; surface: string; 'on-surface': string; 'on-primary': string; outline: string };

/** Classic light values, used for any token not given. */
export const DEFAULT_TOKENS: MapTokens = { primary: '#1f5f8b', surface: '#ffffff', 'on-surface': '#1b1c1f', 'on-primary': '#ffffff', outline: '#73777f' };

/** The map tokens as they resolve at `el` (so a `data-theme` / `data-truss-theme` subtree applies). Read again after a theme change (`onThemeChange`). */
export function readMapTokens(el: Element): MapTokens {
	const names = Object.keys(DEFAULT_TOKENS) as (keyof MapTokens)[];
	const C = readColorTokens(el, names.map((n) => `--tr-${n}`));
	return Object.fromEntries(names.map((n) => [n, C[`--tr-${n}`] ?? DEFAULT_TOKENS[n]])) as MapTokens;
}

export type OlStyleOptions = {
	/** Draw the selection look: a halo under a point, a heavier outline and fill on a shape. */
	selected?: boolean;
	/** The feature's geometry type (`Point`, `LineString`, ...): points get a marker, everything else the shape look. Default: a shape. */
	geometryType?: string;
	/** Theme colours (`readMapTokens(el)`); missing ones are the classic light values. */
	tokens?: Partial<MapTokens>;
	/** The colour for what the style leaves out (fill, stroke, marker). Default: the `primary` token. */
	color?: string;
	/** Draw `label`. Default true. */
	labels?: boolean;
};

const FONT = '600 12px Inter Variable, system-ui, sans-serif';
const pies = new Map<string, Icon>();
/** A pie marker as an icon, one canvas per distinct look however many features share it. */
function pieIcon(colors: string[], radius: number, stroke: PieStroke) {
	const key = pieKey(colors, radius, stroke);
	let ic = pies.get(key);
	if (!ic) {
		const ratio = Math.ceil(window.devicePixelRatio);
		pies.set(key, (ic = new Icon({ img: drawPie(colors, radius, stroke, ratio), scale: 1 / ratio })));
	}
	return ic;
}

/**
 * The OpenLayers styles for one feature look, the same the Map draws its own GeoJSON features and points with. A point is a dot of `radius`
 * (default 5) in `markerColor`, else `fill`, outlined in the surface colour, or a pie (`colors`), with an optional `symbol` inside and the
 * `label` below; a shape has a `stroke` of `strokeWidth` (default 2.5) and a translucent `fill` (default 0.14 opacity). Colours not given are
 * `color`, else the theme's primary. The selection look adds a halo (points) or a heavier outline and fill (shapes).
 */
export function createOlStyle(s: FeatureStyle, o: OlStyleOptions = {}): Style[] {
	const T = { ...DEFAULT_TOKENS, ...o.tokens };
	const base = o.color ?? T.primary;
	const on = !!o.selected;
	const strokeC = typeof s.stroke === 'object' ? s.stroke.color : s.stroke;
	const strokeW = typeof s.stroke === 'object' ? s.stroke.width : undefined;
	const sc = (c: string) => (s.strokeOpacity === undefined ? c : withAlpha(c, s.strokeOpacity));
	const label = o.labels === false || s.label === undefined || s.label === null ? undefined : String(s.label);
	const text = (offsetY: number) => label === undefined ? undefined
		: new Text({ text: label, offsetY, font: FONT, fill: new Fill({ color: T['on-surface'] }), stroke: new Stroke({ color: T.surface, width: 3 }) });
	const t = o.geometryType, zIndex = s.zIndex;
	if (t === 'Point' || t === 'MultiPoint') {
		const fillC = s.markerColor ?? s.fill ?? base;
		const r = s.radius ?? 5;
		if (s.colors?.length) {
			const pie = new Style({ zIndex, image: pieIcon(s.colors, r, pieStroke(s.stroke, s.strokeWidth)), text: text(r + 12) });
			return on ? [new Style({ zIndex, image: new CircleStyle({ radius: r + 6, fill: new Fill({ color: withAlpha(T.primary, 0.25) }), stroke: new Stroke({ color: T.primary, width: 2.5 }) }) }), pie] : [pie];
		}
		const sym = drawableSymbol(s.symbol);
		const rr = sym ? Math.max(r, 9) : r;
		const dot = new Style({
			zIndex,
			image: new CircleStyle({ radius: on ? rr + 2 : rr, fill: new Fill({ color: s.opacity === undefined ? fillC : withAlpha(fillC, s.opacity) }), stroke: new Stroke({ color: strokeC ? sc(strokeC) : T.surface, width: s.strokeWidth ?? strokeW ?? 1.5 }) }),
			text: sym
				? new Text({ text: sym, font: `700 ${Math.round(rr * 1.1)}px Inter Variable, system-ui, sans-serif`, fill: new Fill({ color: s.markerColor === undefined && s.fill === undefined && o.color === undefined ? T['on-primary'] : isLight(fillC) ? '#111111' : '#ffffff' }) })
				: text(rr + 12)
		});
		const out = on ? [new Style({ zIndex, image: new CircleStyle({ radius: rr + 8, fill: new Fill({ color: withAlpha(fillC, 0.25) }) }) }), dot] : [dot];
		return sym && label !== undefined ? [...out, new Style({ zIndex, text: text(rr + 12 + (on ? 2 : 0)) })] : out;
	}
	return [new Style({
		zIndex,
		stroke: new Stroke({ color: sc(strokeC ?? base), width: (s.strokeWidth ?? strokeW ?? 2.5) + (on ? 1.5 : 0), lineCap: 'round', lineJoin: 'round' }),
		fill: new Fill({ color: withAlpha(s.fill ?? base, Math.min(1, (s.opacity ?? 0.14) + (on ? 0.14 : 0))) }),
		text: text(0)
	})];
}

export type FeatureStyleSpec = {
	/** The look of every feature, or a function of a feature's properties (and id and geometry type) returning it. */
	style?: FeatureStyle | ((properties: Props, feature: { id: string | number | undefined; type: string }) => FeatureStyle | undefined);
	/** Read each feature's own `style` object and simplestyle properties, which win over `style`. Default true. */
	simplestyle?: boolean;
	/** Whether a feature is selected (it then gets the selection look). */
	selected?: (feature: FeatureLike) => boolean;
	/** Theme colours, or a function returning them (read whenever the cache is empty: call `reset()` after a theme change). */
	tokens?: Partial<MapTokens> | (() => Partial<MapTokens>);
	/** The colour for what the style leaves out. Default: the `primary` token. */
	color?: string;
	/** Draw labels: a boolean, or a function of the view resolution. Default true. */
	labels?: boolean | ((resolution: number) => boolean);
};

/** An OpenLayers style function from {@link createFeatureStyle}; `reset()` drops its cached styles (after a theme change, or a new `style`). */
export type FeatureStyleFunction = ((feature: FeatureLike, resolution: number) => Style[] | undefined) & { reset(): void };

/**
 * The Map's internal style builder as an OpenLayers style function, for vector layers your app creates: the same tokens, selection look,
 * labels and simplestyle reading as the Map's own layers. Styles are cached per distinct look (up to 2000), so large layers stay cheap.
 *
 * ```ts
 * const style = createFeatureStyle({ style: { markerColor: '#d33' }, tokens: () => readMapTokens(el), selected: (f) => f.getId() === sel });
 * new VectorLayer({ source, style });
 * onThemeChange(el, () => { style.reset(); layer.changed(); });
 * ```
 */
export function createFeatureStyle(spec: FeatureStyleSpec = {}): FeatureStyleFunction {
	const cache = new Map<string, Style[]>();
	let tokens: Partial<MapTokens> | undefined;
	const fn = ((f: FeatureLike, resolution: number) => {
		const g = f.getGeometry();
		if (!g) return undefined;
		const type = g.getType();
		const p: Props = f.getProperties();
		const st = spec.style;
		const own = typeof st === 'function' ? st(p, { id: f.getId(), type }) : st;
		const look: FeatureStyle = spec.simplestyle === false ? { ...own } : { ...own, ...propertyStyle(p) };
		const selected = !!spec.selected?.(f);
		const labels = typeof spec.labels === 'function' ? spec.labels(resolution) : spec.labels !== false;
		const key = JSON.stringify([type, selected, labels, look]);
		let out = cache.get(key);
		if (!out) {
			if (!cache.size) tokens = typeof spec.tokens === 'function' ? spec.tokens() : spec.tokens;
			if (cache.size >= 2000) cache.clear();
			cache.set(key, (out = createOlStyle(look, { selected, geometryType: type, tokens, color: spec.color, labels })));
		}
		return out;
	}) as FeatureStyleFunction;
	fn.reset = () => cache.clear();
	return fn;
}
