<script module lang="ts">
	export type MapLabels = {
		/** Accessible name of the map (keyboard hint included). */
		map: string;
		/** Accessible name of the zoom and fit toolbar. */
		controls: string;
		/** Accessible name of the zoom-in button. */
		zoomIn: string;
		/** Accessible name of the zoom-out button. */
		zoomOut: string;
		/** Accessible name of the fit button. */
		fitToData: string;
		/** Accessible name of the popup's close button. */
		close: string;
		/** Title and accessible name of a marker's popup when the marker has no `label`. */
		location: string;
		/** Accessible name of the legend. */
		legend: string;
		/** Title of the heatmap legend when `heatmap.title` and `heatmap.weightBy` are not set. */
		density: string;
		/** A popup heading for a feature with no name, title, label or id. */
		feature: string;
		/** The cluster legend's title when clusters are sized or coloured by their point count. */
		count: string;
		/** Low end of the heatmap legend. */
		low: string;
		/** High end of the heatmap legend. */
		high: string;
		/** Accessible name of a continuous colour bar in the legend: its title and the two ends. */
		legendRange: (title: string, from: string, to: string) => string;
		/** Shown when the map could not be created; `reason` is the error message. */
		loadFailed: (reason: string) => string;
		/** Tooltip of the attribution's show/hide button. The provider credits themselves come from the tile sources and are not translated here. */
		attributions: string;
		/** Accessible name and tooltip of the basemap switcher. */
		basemap: string;
		/** The switcher's name for a `basemaps` entry without a `label`, by its `id` (the `esriBasemaps` presets, `osm`, `none`; any other id as itself). */
		basemapName: (id: string) => string;
	};
	const DEFAULTS: MapLabels = {
		map: 'Map. Arrow keys pan, plus and minus zoom.',
		controls: 'Map controls',
		zoomIn: 'Zoom in',
		zoomOut: 'Zoom out',
		fitToData: 'Fit to data',
		close: 'Close',
		location: 'Location',
		legend: 'Legend',
		density: 'Density',
		feature: 'Feature',
		count: 'Count',
		low: 'Low',
		high: 'High',
		legendRange: (title, from, to) => `${title}: ${from} to ${to}`,
		loadFailed: (reason) => `Map failed to load: ${reason}`,
		attributions: 'Attributions',
		basemap: 'Basemap',
		basemapName: (id) => ({ 'esri-imagery': 'Imagery', 'esri-streets': 'Streets', 'esri-topo': 'Topographic', 'esri-hybrid': 'Imagery with labels', osm: 'OpenStreetMap', none: 'None' })[id] ?? id
	};
</script>

<script lang="ts">
	import { useLabels } from './labels.js';
	import { cssvars } from './cssvars.js';
	import SsrStyle from './SsrStyle.svelte';
	import { onMount, untrack, type Snippet } from 'svelte';
	import { Button, MenuButton, readColorTokens, onThemeChange } from '@ruckc/truss-ui';
	import 'ol/ol.css';
	import type OLMap from 'ol/Map.js';
	// #302: layers, basemap stacks and the switcher
	import type { LayerManager } from './layers-ol.js';
	import type { MapLayer, BasemapOption } from './types.js';
	import { basemapTiles, pickBasemap } from './basemaps.js';
	import type { Basemap, FitOptions, FitTarget, MapApi, MapAttribution, MapControls, MapFeatureInfo, MapInitialView, MapMarker, MapSelection, MapViewChange, MapViewState } from './types.js';
	import {
		DEFAULT_PALETTES, EMPTY_STORE, NATIVE_CLUSTER_MAX, aggregate, drawPie, pieKey, pieStroke, addStat, autoMode, clusterProps, clusterRadius, compactCount, compileCluster, compileStyle, cssGradient, featureTitle,
		isLight, lonLatExtent, moveMs, newStat, numbersOf, popupEntries, propertyStyle, drawableSymbol, storeExtent, toStore, validLonLat, weightsOf, withAlpha,
		type ClusterInfo, type ClusterStyle, type Compiled, type CompiledCluster, type FeatureStyle, type HeatmapOptions, type LegendInfo, type MapStyle, type Palettes, type PointStore, type PointsInput, type PointsMode, type Props
	} from './util.js';

	let {
		center = $bindable([0, 20]),
		zoom = $bindable(2),
		basemap = 'osm',
		markers = [],
		geojson,
		featureStyle,
		featurePopup,
		fitOnDataChange = false,
		refitOnResize = false,
		minZoom = 1,
		maxZoom = 19,
		points,
		pointsMode = 'auto',
		clusterDistance = 40,
		heatmap,
		style,
		clusterStyle,
		idBy,
		declutter = false,
		labelMinZoom,
		tooltip = false,
		featureTooltip,
		legend = false,
		selected = $bindable(),
		extent = $bindable(),
		height,
		variant = 'default',
		fitOnLoad = true,
		initialView,
		controls,
		fitTarget,
		onfit,
		attribution,
		popup,
		toolbar,
		onselect,
		onviewchange,
		onready,
		labels,
		// #302
		layers,
		basemaps,
		basemapId = $bindable(),
		onbasemapchange
	}: {
		/** [lon, lat] */
		center?: [number, number];
		zoom?: number;
		/**
		 * `'osm'` (default), `'none'` (a themed graticule), `{ url, attribution?, maxZoom?, opacity?, themed? }` (XYZ tiles), `{ osm: true, ... }`, or a stack
		 * `{ layers: [...], themed? }` drawn bottom to top (imagery, then label overlays). Only OSM tiles are `themed` (inverted in dark mode) by default.
		 */
		basemap?: Basemap;
		markers?: MapMarker[];
		/** GeoJSON FeatureCollection/Feature. Optional `properties.kind` picks the intent color. */
		geojson?: object;
		/**
		 * A (large) point set: an array of `{ lon, lat, ...properties }` or a GeoJSON FeatureCollection of `Point`/`MultiPoint` features.
		 * Points with an invalid coordinate are skipped. Held in typed arrays, so 10^6 points are fine; pass a plain array
		 * (or `$state.raw`), not a deeply reactive `$state` proxy.
		 */
		points?: PointsInput;
		/**
		 * How `points` are drawn: `points` (every point, up to 100,000), `cluster` (circles with counts that split as you zoom in),
		 * `heatmap` (density), or `auto` (`points` up to 2,000, `cluster` beyond). Clusters of up to 20,000 points use OpenLayers'
		 * `Cluster` source; larger sets use an equivalent grid pass over typed arrays that stays fast at 10^6+ points.
		 */
		pointsMode?: PointsMode;
		/** Cluster cell size in px: points closer than this merge. Default 40. */
		clusterDistance?: number;
		/** Heatmap options: `radius`, `blur`, `weightBy` (a numeric property, summed per area) and `gradient`. */
		heatmap?: HeatmapOptions;
		/**
		 * Data-driven styling for `points` and `geojson` features. `size` maps a numeric property to a radius
		 * (`{ by, range, domain, scale }`) and `color` maps a property to the chart palette (`{ by, scale: 'sequential' | 'diverging' | 'categorical', domain, midpoint, categories, stops }`);
		 * either may be a constant or a function of the feature's properties. Ramps come from `--trc-seq-*`, `--trc-div-*` and `--trc-s*` (import the charts stylesheet for the exact palettes).
		 */
		style?: MapStyle;
		/**
		 * Style the clusters of `pointsMode: 'cluster'` from aggregates of their members: `size` and `color` each take `{ by, range, domain, scale, stops, title, format }`
		 * where `by` is `'count'` or `{ agg: 'count' | 'sum' | 'mean' | 'min' | 'max', prop }` (a numeric property). Domains default to the whole data set, so a cluster keeps its look while you pan.
		 * Without it clusters grow with the log of their count in the primary colour.
		 */
		clusterStyle?: ClusterStyle;
		/**
		 * Stable ids for points and GeoJSON features: a property name, or a function of the feature's properties and its index returning a string or number.
		 * Wins over `properties.id`. Ids must be unique. Without it ids are `id`/`properties.id`, else `pt:<n>` / `geo:<n>`.
		 */
		idBy?: string | ((properties: Props, index: number) => string | number | undefined);
		/**
		 * Draw labels (`featureStyle`'s `label`, `title`) with OpenLayers' decluttering: where labels would overlap only the first is drawn, while the points themselves always show.
		 * Default false.
		 */
		declutter?: boolean;
		/** Draw labels only from this zoom level up. */
		labelMinZoom?: number;
		/**
		 * A hover tooltip for points and GeoJSON features: `true` shows the feature's name, a function returns the text (`undefined` for none). Use `featureTooltip` for custom content.
		 * The tooltip is a `role="tooltip"` element the map points `aria-describedby` at while it shows; Escape hides it, and keyboard selection (Enter) opens the popup instead.
		 */
		tooltip?: boolean | ((feature: MapFeatureInfo) => string | undefined);
		/** Custom tooltip content (implies `tooltip`). */
		featureTooltip?: Snippet<[feature: MapFeatureInfo]>;
		/** Show a legend for the `size` and `color` scales of `style` and `clusterStyle`, and for a heatmap. Titles and value formats come from each spec's `title` and `format`. */
		legend?: boolean;
		/**
		 * Per-feature GeoJSON styling by function: receives the feature's properties and returns any of `fill`, `opacity`, `stroke`,
		 * `strokeWidth`, `radius`, `label` (all optional). It wins over what the feature carries itself (a `style` property object or the
		 * simplestyle keys `fill`, `fill-opacity`, `stroke`, `stroke-width`, `marker-size`, `title`), which wins over `style` and `kind`.
		 */
		featureStyle?: (properties: Props, feature: { id: string | number | undefined; type: string }) => FeatureStyle | undefined;
		/** Id of the selected marker, GeoJSON feature (its `id`, `properties.id`, or `geo:<n>`) or point. Bindable; set it to select, `undefined` to clear. */
		selected?: string;
		/** The visible lon/lat extent `[west, south, east, north]`, updated whenever the map moves. Bindable, read-only output: setting it does nothing. */
		extent?: [number, number, number, number];
		/** Map height: px, or any CSS length (`'100%'`, `'60vh'`, `'calc(100dvh - 56px)'`). Default 420, or `'100%'` with `variant="bare"`. */
		height?: number | string;
		/** `bare`: no border and no corner radius, and (unless `height` says otherwise) the full height of its container, for an edge-to-edge map. */
		variant?: 'default' | 'bare';
		/** Fit the view to the data (`fitTarget`, else markers/features/points) on first load, once the container has a size. It wins over `initialView` when there is data. */
		fitOnLoad?: boolean;
		/**
		 * Where the map starts, applied before anything is reported: `{ center: [lon, lat], zoom }`, or `{ extent: [west, south, east, north], padding?, maxZoom? }`
		 * (fitted as soon as the container has a size). Wins over `center` and `zoom`; read once, on mount. A saved view restored here never makes `onviewchange` fire.
		 */
		initialView?: MapInitialView;
		/** Which built-in toolbar buttons show: `{ zoom: false }` hides zoom in/out, `{ fit: false }` the fit button. Both show by default; the `toolbar` snippet always does. */
		controls?: MapControls;
		/**
		 * What "the data" is for the fit button, `fitOnLoad`, `fitOnDataChange`, `refitOnResize` and `fit()` without an argument: anything `fit()` accepts,
		 * or a function returning it (called at each fit; `undefined` means nothing to fit). Default: the markers, GeoJSON, points and `trussInteractive` layers.
		 */
		fitTarget?: FitTarget | (() => FitTarget | undefined);
		/** Replaces what the fit button does (for example a fit with your own options). `fitOnLoad` and `fit()` are unaffected. */
		onfit?: () => void;
		/** OpenLayers' attribution: `collapsed` `false` (default: expanded), `true`, or `'auto'` (collapsed while the map is narrower than 640px, measured on the map, not the viewport). */
		attribution?: MapAttribution;
		/** Fit the view again whenever `markers`, `geojson` or `points` change. Default false. */
		fitOnDataChange?: boolean;
		/** Re-measure the map when its container resizes (always), and also refit to the data. Default false. */
		refitOnResize?: boolean;
		/** Lowest zoom level the view allows. Default 1. */
		minZoom?: number;
		/** Highest zoom level the view allows (zoom buttons, wheel, clusters and `fit` all respect it). Default 19. */
		maxZoom?: number;
		/** Custom popup body for the selected marker. */
		popup?: Snippet<[marker: MapMarker]>;
		/** Custom popup body for a selected GeoJSON feature or point; without it the popup lists the feature's properties. */
		featurePopup?: Snippet<[feature: MapFeatureInfo]>;
		/** Extra controls appended to the toolbar. */
		toolbar?: Snippet;
		/**
		 * A click or the keyboard selected a marker, GeoJSON feature or point (or cleared the selection: `null`). Layers your app adds to `api.map`
		 * take no part unless they carry the `trussInteractive: true` property; their features then report the layer's `id` property as `layer`.
		 */
		onselect?: (s: MapSelection | null) => void;
		/**
		 * Fired when the map has moved (`moveend`), including the load-time fit of `fitOnLoad` when it moved the view: the centre `[lon, lat]`, zoom and
		 * visible extent `[west, south, east, north]`. Not fired for the starting view (`center`/`zoom` or `initialView`) nor for a move that changed nothing.
		 */
		onviewchange?: (v: MapViewChange) => void;
		/** Called once the map exists, with the imperative API (`map`, `fit`, `setView`, `getView`, `updateSize`, `select`). */
		onready?: (api: MapApi) => void;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<MapLabels>;
		/**
		 * Data layers, each an OpenLayers vector layer the Map manages: `{ id, geojson | source | loader, style?, visible?, zIndex?, interactive?, label?, opacity? }`.
		 * Matched by `id`; only what changed is applied. Interactive layers (the default) take part in selection, which reports their `id` as `layer`.
		 * Pass a plain array (or `$state.raw`), as for `geojson`.
		 */
		layers?: MapLayer[];
		/** Basemaps to choose from (`{ id, label?, ...basemap }`, e.g. `Object.values(esriBasemaps)`). With two or more, the toolbar shows a switcher (`controls.basemap`). Wins over `basemap`. */
		basemaps?: BasemapOption[];
		/** The `id` of the `basemaps` entry shown; bindable. Unset or unknown, the first entry shows. */
		basemapId?: string;
		/** The switcher picked a basemap (to remember it, say). */
		onbasemapchange?: (id: string) => void;
	} = $props();

	const L = useLabels('Map', DEFAULTS, () => labels);

	let el: HTMLDivElement;
	let popupEl: HTMLDivElement;
	let ready = $state(false);
	let ctl: { zoomBy(d: number): void; fit(target?: FitTarget, o?: FitOptions): void; setView(v: Partial<Pick<MapViewState, 'center' | 'zoom'>> & { duration?: number }): void; getView(): MapViewState; updateSize(): void; select: MapApi['select'] } | undefined;
	// the app layer (`trussInteractive`, or picked by `select(layerId, …)`) the selected feature belongs to; undefined for the map's own features
	let selLayer = $state.raw<any>(undefined);
	let fsel = $state.raw<MapFeatureInfo | null>(null);
	let tip = $state.raw<MapFeatureInfo | null>(null);
	let tipEl: HTMLDivElement;
	const uid = $props.id();
	const tipId = `trm-tip-${uid}`;
	const tipText = $derived(tip && !featureTooltip ? (typeof tooltip === 'function' ? tooltip(tip) : featureTitle(tip.properties)) : undefined);
	// the view the consumer last saw or set: center/zoom are applied only when they differ from it, never over a fit
	let seenC: [number, number] | undefined;
	let seenZ: number | undefined;
	let announce = $state('');
	/** The `selected` value the map itself set last (click, keyboard, `select()`), to tell it from one the consumer set. */
	let mine: string | undefined;

	/** Fit the view to a lon/lat extent, `{ lon, lat }` points, GeoJSON, or (no argument) everything on the map. */
	export function fit(target?: FitTarget, options?: FitOptions) { ctl?.fit(target, options); }
	/** Move the view: `center` is `[lon, lat]`; with `duration` (ms) it animates. */
	export function setView(v: Partial<Pick<MapViewState, 'center' | 'zoom'>> & { duration?: number }) { ctl?.setView(v); }
	/** The current centre `[lon, lat]`, zoom and visible lon/lat extent. */
	export function getView(): MapViewState | undefined { return ctl?.getView(); }
	/** Re-measure the container (the map does this by itself when its container resizes). */
	export function updateSize() { ctl?.updateSize(); }
	/** Select a feature without firing `onselect`: `layer` `null` for the map's own features, else the `id` property of an app layer; `id` `null` clears. False when not found. */
	export function select(layer: string | null, id: string | number | null | undefined): boolean { return ctl?.select(layer, id) ?? false; }
	/** The OpenLayers vector layer of the `layers` entry `id`. */
	export function layer(id: string) { return layerMgr?.layer(id); }
	/** Load a `loader` layer again now. */
	export function reloadLayer(id: string) { layerMgr?.reload(id); }
	let sync: { limits(): void; markers(): void; geo(): void; points(): void; base(): void; layers(): void; style(): void; select(): void; view(): void; attribution(): void } | undefined;
	let failed = $state<string>();
	let legendInfo = $state.raw<LegendInfo>({});

	const sel = $derived(selLayer ? undefined : markers.find((m) => m.id === selected));
	const cssHeight = $derived.by(() => { const v = height ?? (variant === 'bare' ? '100%' : 420); return typeof v === 'number' ? `${v}px` : v; });
	const showZoom = $derived(controls?.zoom !== false);
	const showFit = $derived(controls?.fit !== false);
	// #302: the basemap shown (a `basemaps` entry wins over `basemap`) and the switcher
	const activeBasemap = $derived(pickBasemap(basemaps, basemapId));
	const showBasemap = $derived(controls?.basemap !== false && (basemaps?.length ?? 0) > 1);
	const basemapItems = $derived((basemaps ?? []).map((b) => ({ label: b.label ?? L.basemapName(b.id), checked: b.id === activeBasemap?.id, onselect: () => { basemapId = b.id; onbasemapchange?.(b.id); } })));
	let layerMgr: LayerManager | undefined;
	/** Narrower than this (map width, px), `attribution={{ collapsed: 'auto' }}` collapses the credits. */
	const NARROW = 640;
	let root: HTMLDivElement;

	onMount(() => {
		let dispose = () => {};
		let dead = false;

		(async () => {
			const [
				{ default: OLMap }, { default: View }, { default: TileLayer }, { default: VectorLayer }, { default: VectorSource },
				{ default: OSM }, { default: XYZ }, { default: Overlay }, { default: Feature }, { default: Point }, { default: GeoJSON },
				{ Style, Circle: CircleStyle, Fill, Stroke, Text, Icon }, { fromLonLat, toLonLat, transformExtent }, { default: Attribution }, { default: ScaleLine },
				{ default: Graticule }, { createEmpty, extend, isEmpty, boundingExtent, getCenter, intersects }, { default: Cluster }, { default: Heatmap },
				{ createOlStyle }, { LayerManager }
			] = await Promise.all([
				import('ol/Map.js'), import('ol/View.js'), import('ol/layer/Tile.js'), import('ol/layer/Vector.js'), import('ol/source/Vector.js'),
				import('ol/source/OSM.js'), import('ol/source/XYZ.js'), import('ol/Overlay.js'), import('ol/Feature.js'), import('ol/geom/Point.js'), import('ol/format/GeoJSON.js'),
				import('ol/style.js'), import('ol/proj.js'), import('ol/control/Attribution.js'), import('ol/control/ScaleLine.js'),
				import('ol/layer/Graticule.js'), import('ol/extent.js'), import('ol/source/Cluster.js'), import('ol/layer/Heatmap.js'),
				import('./ol-style.js'), import('./layers-ol.js')
			]);
			if (dead) return;

			// ---- design tokens → concrete colors for canvas styles
			let T: Record<string, string> = {};
			const P: Palettes = { ...DEFAULT_PALETTES };
			// read at the map, so a data-truss-theme / data-theme subtree reaches it; any CSS colour syntax resolves to sRGB for the canvas
			const TOKENS = [
				...['primary', 'success', 'warning', 'danger', 'outline', 'surface', 'on-surface', 'surface-container-high', 'outline-variant', 'on-primary'].map((n) => `--tr-${n}`),
				...DEFAULT_PALETTES.sequential.map((_, i) => `--trc-seq-${i + 1}`), ...DEFAULT_PALETTES.diverging.map((_, i) => `--trc-div-${i + 1}`),
				...DEFAULT_PALETTES.categorical.map((_, i) => `--trc-s${i + 1}`)
			];
			const read = () => {
				const C = readColorTokens(el, TOKENS);
				const tok = (name: string, fallback: string) => C[name] ?? fallback;
				for (const n of ['primary', 'success', 'warning', 'danger', 'outline', 'surface', 'on-surface', 'surface-container-high', 'outline-variant'])
					T[n] = tok(`--tr-${n}`, '#888888');
				T['on-primary'] = tok('--tr-on-primary', '#ffffff');
				// palettes: the chart tokens (charts.css), else the built-in light values
				P.sequential = DEFAULT_PALETTES.sequential.map((d, i) => tok(`--trc-seq-${i + 1}`, d));
				P.diverging = DEFAULT_PALETTES.diverging.map((d, i) => tok(`--trc-div-${i + 1}`, d));
				P.categorical = DEFAULT_PALETTES.categorical.map((d, i) => tok(`--trc-s${i + 1}`, d));
				P.other = T.outline;
			};
			const rgba = withAlpha;
			const tone = (kind?: string) => (kind && kind !== 'neutral' ? T[kind] ?? T.primary : kind === 'neutral' ? T.outline : T.primary);
			read();

			const markerSrc = new VectorSource();
			const geoSrc = new VectorSource();
			const ptSrc = new VectorSource(); // individual points (and the input of the native cluster source)
			const aggSrc = new VectorSource(); // viewport-aggregated clusters / singles for large sets
			const heatSrc = new VectorSource(); // viewport-aggregated density bins
			let store: PointStore = EMPTY_STORE;
			let mode: Exclude<PointsMode, 'auto'> = 'points';
			let compiled: Compiled = compileStyle(undefined, []);
			let ccompiled: CompiledCluster = compileCluster(undefined, []);
			let cprops: string[] = []; // properties the cluster style aggregates
			let colValues: Record<string, Float64Array> = {};
			const heatLegend = () => {
				const g = heatGradient().slice(1);
				return { by: heatmap?.weightBy ?? L.density, title: heatmap?.title ?? heatmap?.weightBy ?? L.density, scale: 'sequential' as const, labels: [L.low, L.high] as [string, string], gradient: cssGradient(g) };
			};
			const recompile = () => {
				compiled = compileStyle(style, [...geoSrc.getFeatures().map((f: any) => f.getProperties()), ...store.props], P);
				ccompiled = mode === 'cluster' ? compileCluster(clusterStyle, store.props, P) : compileCluster(undefined, []);
				legendInfo = { ...compiled.legend, ...ccompiled.legend, ...(mode === 'heatmap' && store.n ? { heatmap: heatLegend() } : {}) };
			};
			const clusterStyles = new Map<string, any>();
			const clusterLook = (cl: ClusterInfo) => {
				const r = Math.round((ccompiled.size?.(cl) ?? clusterRadius(cl.count)) * 2) / 2;
				const c = ccompiled.color?.(cl) ?? T.primary;
				const key = `${cl.count}|${r}|${c}`;
				let st = clusterStyles.get(key);
				if (!st) clusterStyles.set(key, st = new Style({
					image: new CircleStyle({ radius: r, fill: new Fill({ color: rgba(c, ccompiled.opacity ?? 0.88) }), stroke: new Stroke({ color: T.surface, width: 2 }) }),
					text: new Text({ text: compactCount(cl.count), font: '700 12px Inter Variable, system-ui, sans-serif', fill: new Fill({ color: ccompiled.color ? (isLight(c) ? '#111111' : '#ffffff') : T['on-primary'] }) })
				}));
				return st;
			};
			const statsOf = (members: any[]) => {
				if (!cprops.length) return undefined;
				const out: Record<string, ReturnType<typeof newStat>> = {};
				for (const k of cprops) { const st = out[k] = newStat(); for (const m of members) { const v = m.get(k); addStat(st, typeof v === 'number' || (typeof v === 'string' && v.trim() !== '') ? Number(v) : NaN); } }
				return out;
			};
			/** An app layer's name for `onselect`, `select()` and `MapFeatureInfo.layer`: its `id` property. */
			const layerIdOf = (l: any): string | undefined => { const v = l.get('id'); return v === undefined || v === null ? undefined : String(v); };
			const idOf = (p: Props, i: number): string | undefined => {
				const v = typeof idBy === 'function' ? idBy(p, i) : idBy ? p[idBy] : undefined;
				return v === undefined || v === null || v === '' ? undefined : String(v);
			};

			/** Pie icons by colours, radius and outline: one canvas per distinct look, however many features share it. */
			const pies = new Map<string, any>();
			const pieIcon = (colors: string[], radius: number, stroke: ReturnType<typeof pieStroke>) => {
				const key = pieKey(colors, radius, stroke);
				let ic = pies.get(key);
				if (!ic) {
					const ratio = Math.ceil(window.devicePixelRatio);
					const cv = drawPie(colors, radius, stroke, ratio);
					pies.set(key, ic = new Icon({ img: cv, scale: 1 / ratio }));
				}
				return ic;
			};
			/** The selected pie: a primary ring and halo around it, beneath the pie. */
			const pieRing = (r: number) => new Style({ image: new CircleStyle({ radius: r + 6, fill: new Fill({ color: rgba(T.primary, 0.25) }), stroke: new Stroke({ color: T.primary, width: 2.5 }) }) });

			const markerStyle = (f: any) => {
				const on = !selLayer && f.getId() === selected;
				const c = tone(f.get('kind'));
				const colors: string[] | undefined = f.get('colors');
				if (colors?.length) {
					const r = f.get('radius') ?? 7;
					return [
						...(on ? [pieRing(r)] : []),
						new Style({
							image: pieIcon(colors, r, pieStroke(f.get('stroke'))),
							text: f.get('label') ? new Text({ text: f.get('label'), offsetY: r + 11, font: '600 12px Inter Variable, system-ui, sans-serif', fill: new Fill({ color: T['on-surface'] }), stroke: new Stroke({ color: T.surface, width: 3 }) }) : undefined
						})
					];
				}
				return [
					...(on ? [new Style({ image: new CircleStyle({ radius: 14, fill: new Fill({ color: rgba(c, 0.25) }) }) })] : []),
					new Style({
						image: new CircleStyle({ radius: on ? 8 : 7, fill: new Fill({ color: c }), stroke: new Stroke({ color: T.surface, width: 2.5 }) }),
						text: f.get('label')
							? new Text({ text: f.get('label'), offsetY: 18, font: '600 12px Inter Variable, system-ui, sans-serif', fill: new Fill({ color: T['on-surface'] }), stroke: new Stroke({ color: T.surface, width: 3 }) })
							: undefined
					})
				];
			};
			const isSel = (f: any) => !selLayer && selected !== undefined && String(f.getId()) === selected;
			const zoomOk = () => labelMinZoom === undefined || (view.getZoom() ?? 0) >= labelMinZoom;
			/**
			 * GeoJSON features and individual points. Precedence: `featureStyle` function, the feature's own `style`/simplestyle
			 * properties, the data-driven `style`, then the `kind` tone. A selected feature gets a heavier outline (shapes) or a halo (points).
			 */
			const geoStyle = (f: any) => {
				const p: Props = f.getProperties();
				const t = f.getGeometry()?.getType();
				const o: FeatureStyle = { ...propertyStyle(p), ...featureStyle?.(p, { id: f.getId(), type: t }) };
				const pt = t === 'Point' || t === 'MultiPoint';
				// the shared builder (createOlStyle, exported for app layers) draws it; data-driven size and opacity fill what the feature leaves out
				const look: FeatureStyle = { ...o, opacity: o.opacity ?? compiled.opacity, ...(pt && { radius: o.radius ?? compiled.size?.(p) ?? 5 }) };
				const out = createOlStyle(look, { selected: isSel(f), geometryType: t, tokens: T as any, color: compiled.color?.(p) ?? tone(f.get('kind')), labels: !declutter && zoomOk() });
				return out.length === 1 ? out[0] : out;
			};
			const pointStyle = (f: any) => {
				const cl = f.get('_cluster');
				return cl ? clusterLook(cl) : geoStyle(f);
			};
			/** Labels alone, on their own decluttered layer (the dots stay on the data layers, so they never disappear). */
			const labelStyle = (f: any) => {
				if (!declutter || !zoomOk() || f.get('_cluster')) return undefined;
				const p: Props = f.getProperties();
				const t = f.getGeometry()?.getType();
				const o: FeatureStyle = { ...propertyStyle(p), ...featureStyle?.(p, { id: f.getId(), type: t }) };
				if (o.label === undefined) return undefined;
				const pt = t === 'Point' || t === 'MultiPoint';
				const r0 = o.radius ?? compiled.size?.(p) ?? 5, r = drawableSymbol(o.symbol) ? Math.max(r0, 9) : r0;
				return new Style({ text: new Text({ text: String(o.label), offsetY: pt ? r + 12 : 0, font: '600 12px Inter Variable, system-ui, sans-serif', fill: new Fill({ color: T['on-surface'] }), stroke: new Stroke({ color: T.surface, width: 3 }) }) });
			};

			const markerLayer = new VectorLayer({ source: markerSrc, style: markerStyle, zIndex: 20 });
			const geoLayer = new VectorLayer({ source: geoSrc, style: geoStyle, zIndex: 10 });
			const clusterSrc = new Cluster({
				source: ptSrc,
				distance: clusterDistance,
				// a lone point stays the original feature; a group becomes a cluster feature carrying its count, extent and aggregates
				createCluster: (point: any, members: any[]) => members.length === 1 ? members[0] : new Feature({
					geometry: point,
					_cluster: { count: members.length, bbox: boundingExtent(members.map((m) => m.getGeometry().getCoordinates())), stats: statsOf(members) }
				})
			});
			const ptLayer = new VectorLayer({ source: ptSrc, style: pointStyle, zIndex: 15 });
			const heatLayer = new Heatmap({ source: heatSrc, weight: 'w', visible: false, zIndex: 8 });
			const labelGeoLayer = new VectorLayer({ source: geoSrc, style: labelStyle, declutter: true, visible: false, zIndex: 25 });
			const labelPtLayer = new VectorLayer({ source: ptSrc, style: labelStyle, declutter: true, visible: false, zIndex: 26 });

			let baseLayers: any[] = [];
			let baseKey = '';
			/** `attribution.collapsed`, with `'auto'` resolved against the map's own width (unknown while it has none). */
			const narrow = () => el.clientWidth > 0 && el.clientWidth < NARROW;
			const wantCollapsed = () => { const c = attribution?.collapsed ?? false; return c === 'auto' ? narrow() : c; };
			const attrCtl = new Attribution({ collapsible: true, collapsed: wantCollapsed(), tipLabel: L.attributions });
			const attrEl: HTMLElement = (attrCtl as any).element; // protected in the typings, public in practice (every control has one)
			let wasNarrow = narrow();
			// the starting view: initialView over center/zoom; written back to the bindings so their defaults never move it
			const iv = initialView;
			if (iv?.center) center = [iv.center[0], iv.center[1]];
			if (iv?.zoom !== undefined) zoom = iv.zoom;
			seenC = [...center]; seenZ = zoom;
			const view = new View({ center: fromLonLat(center), zoom, minZoom, maxZoom });
			let startExtent = iv?.extent;
			const map = new OLMap({
				target: el,
				view,
				layers: [heatLayer, geoLayer, ptLayer, markerLayer, labelGeoLayer, labelPtLayer],
				controls: [attrCtl, new ScaleLine({ units: 'metric', minWidth: 64 })],
				keyboardEventTarget: el
			});
			// #302: the `layers` prop's vector layers (styled by the same builder; selection, tokens and label zoom come from the Map)
			layerMgr = new LayerManager({
				map, tokens: () => T as any, labels: () => zoomOk(),
				selected: (l, f) => selLayer === l && selected !== undefined && String(f.getId()) === selected,
				// a layer went (or its features were replaced): a selection in a layer that left is cleared, anything else rechecked
				changed: () => { if (selLayer && !map.getAllLayers().includes(selLayer)) clear(); else sync!.select(); }
			});

			const overlay = new Overlay({ element: popupEl, positioning: 'bottom-center', offset: [0, -16], stopEvent: true });
			map.addOverlay(overlay);
			const tipOverlay = new Overlay({ element: tipEl, positioning: 'bottom-center', offset: [0, -14], stopEvent: false });
			map.addOverlay(tipOverlay);
			let tipFeature: any;
			const hideTip = () => {
				if (!tipFeature) return;
				tipFeature = undefined; tip = null;
				tipOverlay.setPosition(undefined);
				el.removeAttribute('aria-describedby');
			};

			// ---- point sets: typed arrays + viewport aggregation
			const viewExtent = (grow = 0.25) => {
				const e = view.calculateExtent(map.getSize());
				const w = (e[2] - e[0]) * grow, h = (e[3] - e[1]) * grow;
				return [e[0] - w, e[1] - h, e[2] + w, e[3] + h] as [number, number, number, number];
			};
			const pointFeature = (i: number) => {
				const f = new Feature({ ...store.props[i], geometry: new Point([store.x[i], store.y[i]]) });
				f.setId(idOf(store.props[i], i) ?? String(store.props[i].id ?? `pt:${i}`));
				return f;
			};
			const refreshAgg = () => {
				const res = view.getResolution()!;
				const cells = aggregate(store, viewExtent(), clusterDistance * res, undefined, cprops.length ? colValues : undefined);
				aggSrc.clear(true);
				aggSrc.addFeatures(cells.map((c) => c.count === 1 ? pointFeature(c.index) : new Feature({ geometry: new Point([c.x, c.y]), _cluster: { count: c.count, bbox: c.bbox, stats: c.stats } })));
			};
			const refreshHeat = () => {
				const cells = aggregate(store, viewExtent(), 4 * view.getResolution()!, weightsOf(store, heatmap?.weightBy));
				const peak = Math.max(...cells.map((c) => c.weight), 1e-9);
				heatSrc.clear(true);
				heatSrc.addFeatures(cells.map((c) => new Feature({ geometry: new Point([c.x, c.y]), w: c.weight / peak })));
			};
			let lastView = '';
			/** Tell the consumer where the map is now, unless it is where we last said. */
			const emitView = (quiet = false) => {
				const v = ctl!.getView() as MapViewChange;
				const key = `${v.center}|${v.zoom}|${v.extent}`;
				if (key === lastView) return;
				lastView = key;
				extent = v.extent;
				if (!quiet) onviewchange?.(v);
			};
			/** The `initialView` extent, once the container has a size: the app's own starting view, so it is recorded without an `onviewchange`. */
			const applyStart = () => {
				if (!startExtent || !el.clientWidth || !el.clientHeight) return;
				const pad = typeof iv!.padding === 'number' ? [iv!.padding, iv!.padding, iv!.padding, iv!.padding] : iv!.padding ?? [0, 0, 0, 0];
				view.fit(transformExtent(startExtent, 'EPSG:4326', 'EPSG:3857'), { padding: pad, maxZoom: iv!.maxZoom ?? view.getMaxZoom(), duration: 0 });
				startExtent = undefined;
				emitView(true);
			};
			const refreshView = () => { if (mode === 'heatmap') refreshHeat(); else if (mode === 'cluster' && store.n > NATIVE_CLUSTER_MAX) refreshAgg(); };
			const heatGradient = () => {
				const s = heatmap?.gradient ?? P.sequential.slice(1);
				return [withAlpha(s[0], 0), ...s];
			};

			let clicked: { id: string; at: number[] } | undefined; // where a click landed, to anchor the popup of a shape

			// ---- sync functions (called from effects)
			sync = {
				// #302: a basemap is a stack of tile layers (a `basemaps` entry wins over `basemap`); only `themed` layers carry the dark-mode filter.
				// Unchanged tiles are kept (a theme change only redraws the graticule).
				base() {
					const tiles = basemapTiles(activeBasemap ?? basemap);
					const key = JSON.stringify(tiles);
					if (key === baseKey && tiles !== 'none') return;
					baseKey = key;
					for (const l of baseLayers) map.removeLayer(l);
					baseLayers = [];
					if (tiles === 'none') {
						baseLayers = [new Graticule({ strokeStyle: new Stroke({ color: rgba(T.outline, 0.45), width: 1 }), showLabels: true, wrapX: true, zIndex: 0,
							latLabelStyle: new Text({ font: '11px Inter Variable, system-ui', fill: new Fill({ color: T.outline }) }),
							lonLabelStyle: new Text({ font: '11px Inter Variable, system-ui', fill: new Fill({ color: T.outline }) }) })];
					} else baseLayers = tiles.map((t) => new TileLayer({
						source: t.osm ? new OSM({ attributions: t.attribution, maxZoom: t.maxZoom }) : new XYZ({ url: t.url, attributions: t.attribution, maxZoom: t.maxZoom, ...(t.minZoom !== undefined && { minZoom: t.minZoom }) }),
						className: t.themed ? 'tr-basemap' : 'tr-basemap tr-basemap-plain', zIndex: 0, ...(t.opacity !== undefined && { opacity: t.opacity })
					}));
					for (const l of baseLayers) map.addLayer(l);
				},
				// #302: the `layers` prop
				layers() { layerMgr!.sync(layers ?? []); },
				markers() {
					markerSrc.clear();
					markerSrc.addFeatures(markers.filter((m) => validLonLat(m.lon, m.lat)).map((m) => {
						const f = new Feature({ geometry: new Point(fromLonLat([m.lon, m.lat])), label: m.label, kind: m.kind, colors: m.colors, radius: m.radius, stroke: m.stroke });
						f.setId(m.id);
						return f;
					}));
				},
				geo() {
					geoSrc.clear();
					if (geojson) geoSrc.addFeatures(new GeoJSON().readFeatures(geojson, { featureProjection: 'EPSG:3857' }));
					// every feature gets a stable id so it can be selected: its GeoJSON id, properties.id, or its position
					geoSrc.getFeatures().forEach((f: any, i: number) => { const v = idOf(f.getProperties(), i); if (v !== undefined) f.setId(v); else if (f.getId() === undefined) f.setId(String(f.get('id') ?? `geo:${i}`)); });
					recompile();
					geoLayer.changed();
				},
				points() {
					store = toStore(points);
					mode = autoMode(store.n, pointsMode);
					cprops = clusterProps(clusterStyle);
					colValues = Object.fromEntries(cprops.map((k) => [k, numbersOf(store, k)]));
					ptSrc.clear(true); aggSrc.clear(true); heatSrc.clear(true);
					const native = mode === 'points' || (mode === 'cluster' && store.n <= NATIVE_CLUSTER_MAX);
					if (native) { const fs = []; for (let i = 0; i < store.n; i++) fs.push(pointFeature(i)); ptSrc.addFeatures(fs); }
					clusterSrc.setDistance(clusterDistance);
					ptLayer.setSource(mode === 'cluster' ? (native ? clusterSrc : aggSrc) : ptSrc);
					labelPtLayer.setSource(ptLayer.getSource()!);
					ptLayer.setVisible(mode !== 'heatmap');
					heatLayer.setVisible(mode === 'heatmap');
					heatLayer.setRadius(heatmap?.radius ?? 8);
					heatLayer.setBlur(heatmap?.blur ?? 12);
					heatLayer.setGradient(heatGradient());
					clusterStyles.clear();
					refreshView();
					recompile();
					ptLayer.changed();
				},
				style() {
						read(); clusterStyles.clear(); recompile(); heatLayer.setGradient(heatGradient());
						labelGeoLayer.setVisible(declutter); labelPtLayer.setVisible(declutter);
						markerLayer.changed(); geoLayer.changed(); ptLayer.changed(); labelGeoLayer.changed(); labelPtLayer.changed(); this.base(); layerMgr?.restyle();
					},
				limits() { view.setMinZoom(minZoom); view.setMaxZoom(maxZoom); },
				attribution() {
					attrCtl.setCollapsed(wantCollapsed());
					(attrEl.querySelector('button') as HTMLButtonElement).title = L.attributions;
				},
				select() {
					markerLayer.changed(); geoLayer.changed(); ptLayer.changed(); layerMgr?.redraw();
					const m = selLayer ? undefined : markers.find((x) => x.id === selected);
					const f: any = m || selected === undefined ? undefined : selLayer ? selLayer.getSource()?.getFeatureById(selected) : geoSrc.getFeatureById(selected) ?? ptSrc.getFeatureById(selected) ?? aggSrc.getFeatureById(selected);
					const g = f?.getGeometry();
					if (g) {
						const pos = clicked && clicked.id === selected ? clicked.at : g.getType() === 'Point' ? g.getCoordinates() : getCenter(g.getExtent());
						const { geometry, ...properties } = f.getProperties();
						const layer = selLayer ? layerIdOf(selLayer) : undefined;
						fsel = { id: selected!, properties, geometryType: g.getType(), lonLat: toLonLat(pos) as [number, number], ...(layer !== undefined && { layer }) };
						announce = featureTitle(properties);
						overlay.setPosition(pos);
					} else {
						fsel = null;
						announce = m?.label ?? '';
						overlay.setPosition(m ? fromLonLat([m.lon, m.lat]) : undefined);
					}
				},
				view() {
					// apply only what the consumer changed since the last value we saw: the defaults never undo a fit, a pan or a zoom
					const c = toLonLat(view.getCenter()!);
					if ((center[0] !== seenC![0] || center[1] !== seenC![1]) && (Math.abs(c[0] - center[0]) > 1e-5 || Math.abs(c[1] - center[1]) > 1e-5)) view.animate({ center: fromLonLat(center), duration: moveMs(250) });
					if (zoom !== seenZ && Math.abs((view.getZoom() ?? 0) - zoom) > 0.01) view.animate({ zoom, duration: moveMs(250) });
					seenC = [center[0], center[1]]; seenZ = zoom;
				}
			};
			ctl = {
				zoomBy: (d) => view.animate({ zoom: Math.min(Math.max((view.getZoom() ?? 0) + d, view.getMinZoom()), view.getMaxZoom()), duration: moveMs(200) }),
				fit: (target, o = {}) => {
					let ext = createEmpty();
					if (target === undefined && fitTarget !== undefined) {
						target = typeof fitTarget === 'function' ? fitTarget() : fitTarget;
						if (target === undefined) return;
					}
					if (target === undefined) {
						for (const src of [markerSrc, geoSrc, ...map.getAllLayers().filter((l: any) => !own(l) && (interactive(l) || (layerMgr!.owns(l) && l.getVisible()))).map((l: any) => l.getSource())]) extend(ext, src.getExtent()!);
						const pe = storeExtent(store);
						if (pe) extend(ext, pe);
					} else {
						const ll = lonLatExtent(target);
						if (ll) ext = transformExtent(ll, 'EPSG:4326', 'EPSG:3857');
					}
					if (isEmpty(ext)) return;
					const pad = typeof o.padding === 'number' ? [o.padding, o.padding, o.padding, o.padding] : o.padding ?? [56, 56, 56, 56];
					view.fit(ext, { padding: pad, maxZoom: o.maxZoom ?? 12, duration: moveMs(o.duration ?? 300) });
				},
				setView: (v) => {
					const to = { ...(v.center && { center: fromLonLat(v.center) }), ...(v.zoom !== undefined && { zoom: v.zoom }) };
					if (v.duration) view.animate({ ...to, duration: moveMs(v.duration) });
					else { if (to.center) view.setCenter(to.center); if (to.zoom !== undefined) view.setZoom(to.zoom); }
				},
				getView: () => ({
					center: toLonLat(view.getCenter()!) as [number, number],
					zoom: view.getZoom() ?? 0,
					extent: transformExtent(view.calculateExtent(map.getSize()), 'EPSG:3857', 'EPSG:4326') as [number, number, number, number]
				}),
				updateSize: () => map.updateSize(),
				select: (layer, id) => {
					if (id === null || id === undefined) { clicked = undefined; selLayer = undefined; selected = mine = undefined; sync!.select(); return true; }
					const l: any = layer === null ? undefined : map.getAllLayers().find((x: any) => layerIdOf(x) === layer && typeof x.getSource()?.getFeatureById === 'function');
					if (layer !== null && !l) return false;
					const k = String(id);
					if (!(l ? l.getSource().getFeatureById(k) : markerSrc.getFeatureById(k) ?? geoSrc.getFeatureById(k) ?? ptSrc.getFeatureById(k) ?? aggSrc.getFeatureById(k))) return false;
					clicked = undefined; selLayer = l; selected = mine = k; sync!.select();
					return true;
				}
			};

			// ---- user interaction
			/**
			 * Only the map's own data layers take part in hit tests (not the basemap, the heatmap nor the label layers), plus the layers your
			 * app added with the `trussInteractive: true` property: clicks, hover, the tooltip and keyboard selection never touch any other layer.
			 */
			const own = (l: any) => l === markerLayer || l === geoLayer || l === ptLayer;
			const interactive = (l: any) => l.get('trussInteractive') === true && l.getVisible() && typeof l.getSource?.()?.getFeatures === 'function';
			const hittable = (l: any) => own(l) || interactive(l);
			map.on('moveend', () => {
				const c = toLonLat(view.getCenter()!);
				center = [Number(c[0].toFixed(5)), Number(c[1].toFixed(5))];
				zoom = Number((view.getZoom() ?? 0).toFixed(2));
				seenC = [center[0], center[1]]; seenZ = zoom;
				refreshView();
				emitView();
			});
			const clear = () => { selLayer = undefined; selected = mine = undefined; sync!.select(); onselect?.(null); };
			/**
			 * Select a feature (marker, GeoJSON feature, point, or a feature of a `trussInteractive` layer `l`) as a click or the keyboard would;
			 * `at` anchors the popup for shapes. A feature without an id, or one that cannot be found again, clears the selection instead.
			 */
			const choose = (f: any, l: any, at?: number[]) => {
				const raw = f.getId();
				if (raw === undefined) { clear(); return; }
				selLayer = own(l) ? undefined : l;
				const id = String(raw);
				clicked = at ? { id, at } : undefined;
				selected = mine = id;
				sync!.select();
				if (l === markerLayer && sel) onselect?.({ type: 'marker', marker: sel });
				else if (fsel) onselect?.({ type: 'feature', id: raw, properties: fsel.properties, geometryType: fsel.geometryType, ...(fsel.layer !== undefined && { layer: fsel.layer }) });
				else clear();
			};
			/** Features shown inside the current view, in a stable order, for keyboard selection: the map's own, then the `trussInteractive` layers'. */
			const visible = () => {
				const ext = view.calculateExtent(map.getSize());
				const out: { f: any; l: any }[] = [];
				const layers = [[markerLayer, markerSrc], [geoLayer, geoSrc], [ptLayer, ptLayer.getSource()!], ...map.getAllLayers().filter((l: any) => !own(l) && interactive(l)).map((l: any) => [l, l.getSource()])];
				for (const [l, src] of layers) for (const f of src.getFeatures() as any[]) if (!f.get('_cluster') && f.getId() !== undefined && f.getGeometry() && intersects(f.getGeometry().getExtent(), ext)) out.push({ f, l });
				return out;
			};
			const cycle = (dir: number) => {
				const list = visible();
				if (!list.length) return;
				const at = list.findIndex((x) => String(x.f.getId()) === selected && (own(x.l) ? !selLayer : x.l === selLayer));
				const next = list[at < 0 ? (dir > 0 ? 0 : list.length - 1) : (at + dir + list.length) % list.length];
				choose(next.f, next.l);
			};
			const onkey = (e: KeyboardEvent) => {
				if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); cycle(e.shiftKey ? -1 : 1); }
				else if (e.key === 'Escape') { hideTip(); if (selected !== undefined) clear(); }
			};
			el.addEventListener('keydown', onkey);
			map.on('singleclick', (e) => {
				const hit = map.forEachFeatureAtPixel(e.pixel, (f, l) => ({ f, l }), { hitTolerance: 6, layerFilter: hittable });
				const cl = hit?.f.get('_cluster');
				if (cl) {
					// a cluster zooms in on its members (or two levels when they all sit on one spot)
					const [x0, y0, x1, y1] = cl.bbox;
					if (x1 - x0 < 1 && y1 - y0 < 1) view.animate({ center: [x0, y0], zoom: Math.min((view.getZoom() ?? 0) + 2, view.getMaxZoom()), duration: moveMs(300) });
					else view.fit(cl.bbox, { padding: [60, 60, 60, 60], duration: moveMs(300), maxZoom: view.getMaxZoom() });
				} else if (hit) choose(hit.f, hit.l, e.coordinate);
				else clear();
			});
			map.on('pointermove', (e) => {
				if (e.dragging) { hideTip(); return; }
				const hit = map.forEachFeatureAtPixel(e.pixel, (f, l) => ({ f, l }), { hitTolerance: 6, layerFilter: hittable });
				el.style.cursor = hit ? 'pointer' : '';
				const f: any = hit && hit.l !== markerLayer && !hit.f.get('_cluster') ? hit.f : undefined;
				if (!f || !(tooltip || featureTooltip)) { hideTip(); return; }
				if (f === tipFeature) return;
				const g = f.getGeometry(), { geometry, ...properties } = f.getProperties();
				const pos = g.getType() === 'Point' ? g.getCoordinates() : e.coordinate;
				tipFeature = f;
				tip = { id: String(f.getId()), properties, geometryType: g.getType(), lonLat: toLonLat(pos) as [number, number] };
				tipOverlay.setPosition(pos);
				if (tipText === '' || (tipText === undefined && !featureTooltip)) { tipFeature = undefined; tip = null; tipOverlay.setPosition(undefined); return; }
				el.setAttribute('aria-describedby', tipId);
			});
			el.addEventListener('pointerleave', hideTip);
			map.on('movestart', hideTip);

			// ---- follow theme (data-theme or data-truss-theme on the map or any ancestor, or the OS preference)
			const restyle = () => sync?.style();
			const unwatch = onThemeChange(el, restyle);

			// the container may not be laid out yet (a pane that is still sizing): fit once it has a size, and keep the map measured
			let fitPending = fitOnLoad;
			const ro = new ResizeObserver(() => {
				map.updateSize();
				if (!el.clientWidth || !el.clientHeight) return;
				// 'auto' follows the map's width, but only when it crosses the breakpoint: a reader who opened the credits keeps them open
				const n = narrow();
				if (n !== wasNarrow) { wasNarrow = n; if (attribution?.collapsed === 'auto') attrCtl.setCollapsed(n); }
				applyStart();
				if (fitPending || refitOnResize) { fitPending = false; ctl!.fit(undefined, { duration: 0 }); }
			});
			ro.observe(el);
			// the scale line stacks above the attribution, however many lines the credits wrap to (or none, when the source has none)
			const attrRo = new ResizeObserver(() => root.style.setProperty('--trm-attribution-h', `${attrEl.offsetHeight}px`));
			attrRo.observe(attrEl);

			sync.base(); sync.markers(); sync.geo(); sync.points(); sync.layers();
			applyStart();
			emitView(true); // the starting view: `bind:extent` gets it, `onviewchange` only hears of a move
			if (fitPending && el.clientWidth && el.clientHeight) { fitPending = false; ctl.fit(undefined, { duration: 0 }); }
			ready = true;
			emitView();
			onready?.({ map, fit: ctl.fit, setView: ctl.setView, getView: ctl.getView, updateSize: ctl.updateSize, select: ctl.select, layer: (id) => layerMgr?.layer(id), reloadLayer: (id) => layerMgr?.reload(id) });

			dispose = () => {
				unwatch(); layerMgr?.destroy(); el.removeEventListener('keydown', onkey); ro.disconnect(); attrRo.disconnect();
				map.setTarget(undefined);
			};
		})().catch((e) => (failed = e instanceof Error ? e.message : String(e)));

		return () => { dead = true; dispose(); };
	});

	// data changes: resync, then (opt-in) refit once per batch of changes
	let refitQueued = false;
	const refit = () => {
		if (!fitOnDataChange || refitQueued) return;
		refitQueued = true;
		queueMicrotask(() => { refitQueued = false; ctl?.fit(); });
	};
	$effect(() => { markers; if (ready) { sync?.markers(); sync?.select(); refit(); } });
	$effect(() => { geojson; idBy; if (ready) { sync?.geo(); sync?.select(); refit(); } });
	$effect(() => { points; pointsMode; clusterDistance; heatmap; clusterStyle; idBy; if (ready) { sync?.points(); refit(); } });
	$effect(() => { featureStyle; declutter; labelMinZoom; if (ready) sync?.style(); });
	$effect(() => { minZoom; maxZoom; if (ready) sync?.limits(); });
	$effect(() => { style; if (ready) sync?.style(); });
	$effect(() => { basemap; activeBasemap; if (ready) sync?.base(); });
	// #302: each layer's own fields are read here, so a change to one (even inside a `$state` list) resyncs; the sync itself is untracked
	$effect(() => {
		for (const l of layers ?? []) { l.id; l.geojson; l.source; l.loader; l.onload; l.style; l.simplestyle; l.visible; l.zIndex; l.interactive; l.label; l.opacity; l.declutter; }
		if (ready) untrack(() => { sync?.layers(); refit(); });
	});
	// a `selected` the consumer set (not one a click, the keyboard or `select()` set) names one of the map's own features
	$effect(() => { if (selected !== mine) selLayer = undefined; if (ready) sync?.select(); });
	$effect(() => { center; zoom; if (ready) sync?.view(); });
	$effect(() => { attribution; L.attributions; if (ready) sync?.attribution(); });
</script>

<SsrStyle {uid} rules={{ '': `height:${cssHeight}` }} />
<div class="trm" class:bare={variant === 'bare'} data-sv={uid} bind:this={root} {@attach cssvars(() => ({ 'height': cssHeight }))}>
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div class="map" bind:this={el} tabindex="0" role="application" aria-label={L.map}></div>

	<div class="popup" bind:this={popupEl} hidden={!sel && !fsel}>
		{#if sel}
			<div class="card" role="dialog" aria-label={sel.label ?? L.location}>
				<button type="button" class="x" aria-label={L.close} onclick={() => { selected = undefined; onselect?.(null); }}>×</button>
				{#if popup}{@render popup(sel)}{:else}
					<div class="t">{sel.label ?? L.location}</div>
					{#if sel.description}<div class="d">{sel.description}</div>{/if}
					<div class="c">{sel.lat.toFixed(4)}, {sel.lon.toFixed(4)}</div>
				{/if}
			</div>
		{:else if fsel}
			<div class="card" role="dialog" aria-label={featureTitle(fsel.properties)}>
				<button type="button" class="x" aria-label={L.close} onclick={() => { selected = undefined; onselect?.(null); }}>×</button>
				{#if featurePopup}{@render featurePopup(fsel)}{:else}
					<div class="t">{featureTitle(fsel.properties)}</div>
					<dl class="kv">
						{#each popupEntries(fsel.properties) as [k, v] (k)}<dt>{k}</dt><dd>{v}</dd>{/each}
					</dl>
				{/if}
			</div>
		{/if}
	</div>
	<div class="tip" bind:this={tipEl} id={tipId} role="tooltip" hidden={!tip || (!featureTooltip && !tipText)}>
		{#if tip}{#if featureTooltip}{@render featureTooltip(tip)}{:else}{tipText}{/if}{/if}
	</div>
	<div class="sr" aria-live="polite">{announce}</div>

	{#if showZoom || showFit || showBasemap || toolbar}
		<div class="controls" role="toolbar" aria-label={L.controls}>
			{#if showZoom}
				<Button variant="minimal" intent="neutral" size="sm" icon="plus" aria-label={L.zoomIn} onclick={() => ctl?.zoomBy(1)} />
				<Button variant="minimal" intent="neutral" size="sm" icon="minus" aria-label={L.zoomOut} onclick={() => ctl?.zoomBy(-1)} />
			{/if}
			{#if showFit}<Button variant="minimal" intent="neutral" size="sm" icon="expand" aria-label={L.fitToData} onclick={() => (onfit ? onfit() : ctl?.fit())} />{/if}
			<!-- #302: the basemap switcher (a menu of checkable entries: Menu's keyboard, focus return and Escape) -->
			{#if showBasemap}<MenuButton label={L.basemap} icon="layers" iconOnly variant="minimal" intent="neutral" size="sm" items={basemapItems} />{/if}
			{#if toolbar}{@render toolbar()}{/if}
		</div>
	{/if}
	{#if legend && (legendInfo.size || legendInfo.color || legendInfo.clusterSize || legendInfo.clusterColor || legendInfo.heatmap)}
		<div class="legend" role="group" aria-label={L.legend}>
			{#each [legendInfo.size, legendInfo.clusterSize] as lg, i (i)}
				{#if lg}
					<div class="lt">{lg.title}</div>
					<div class="lsz">
						{#each lg.steps as st (st.value)}
							<span class="ls"><i {@attach cssvars(() => ({ 'width': `${st.radius * 2}px` }))} {@attach cssvars(() => ({ 'height': `${st.radius * 2}px` }))}></i>{st.label}</span>
						{/each}
					</div>
				{/if}
			{/each}
			{#each [legendInfo.color, legendInfo.clusterColor, legendInfo.heatmap] as lg, i (i)}
				{#if lg}
					<div class="lt">{lg.title}</div>
					{#if lg.gradient}
						<div class="lbar" {@attach cssvars(() => ({ 'background': lg.gradient! }))} role="img" aria-label={L.legendRange(lg.title, lg.labels![0], lg.labels![1])}></div>
						<div class="lends"><span>{lg.labels![0]}</span><span>{lg.labels![1]}</span></div>
					{:else}
						<ul class="lcat">{#each lg.categories! as c (c.label)}<li><i {@attach cssvars(() => ({ 'background': c.color }))}></i>{c.label}</li>{/each}</ul>
					{/if}
				{/if}
			{/each}
		</div>
	{/if}
	{#if failed}<div class="err" role="alert">{L.loadFailed(failed)}</div>{/if}
</div>

<style>
	.trm { position: relative; overflow: hidden; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); background: var(--tr-surface-container); }
	.trm.bare { border: 0; border-radius: 0; }
	.map { position: absolute; inset: 0; outline: none; }
	.map:focus-visible { box-shadow: inset 0 0 0 2px var(--tr-primary); }
	/* the buttons sit at least 24px apart centre to centre (WCAG 2.5.8 spacing): 2px apart, 4px once compact makes them 20px (#292) */
	.controls { position: absolute; z-index: 3; left: 8px; top: 8px; display: flex; flex-direction: column; gap: max(2px, calc(24px - var(--tr-control-h-sm))); padding: 2px; background: var(--tr-surface-container-highest); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); box-shadow: var(--tr-elevation-2); }
	.popup[hidden] { display: none; }
	.card { position: relative; min-width: 160px; max-width: 260px; padding: 10px 28px 10px 12px; background: var(--tr-surface-container-low); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); box-shadow: var(--tr-elevation-3); color: var(--tr-on-surface); font: var(--tr-text-md) var(--tr-font-sans); cursor: default; }
	.card::after { content: ''; position: absolute; left: 50%; bottom: -6px; width: 10px; height: 10px; transform: translateX(-50%) rotate(45deg); background: var(--tr-surface-container-low); border-right: 1px solid var(--tr-outline-variant); border-bottom: 1px solid var(--tr-outline-variant); }
	.t { font-weight: 700; }
	.d { color: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); margin-top: 2px; }
	.c { margin-top: 6px; color: var(--tr-on-surface-variant); font: var(--tr-text-xs) var(--tr-font-mono); }
	.kv { display: grid; grid-template-columns: auto 1fr; gap: 2px 10px; margin: 6px 0 0; font-size: var(--tr-text-sm); }
	.kv dt { color: var(--tr-on-surface-variant); }
	.kv dd { margin: 0; overflow-wrap: anywhere; }
	.tip { position: absolute; z-index: 4; max-width: 240px; padding: 4px 8px; background: var(--tr-surface-container-highest); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-sm); box-shadow: var(--tr-elevation-2); color: var(--tr-on-surface); font: var(--tr-text-sm) var(--tr-font-sans); pointer-events: none; white-space: nowrap; }
	.tip[hidden] { display: none; }
	.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
	.x { position: absolute; top: 4px; right: 4px; width: 22px; height: 22px; border: 0; border-radius: var(--tr-radius-sm); background: none; color: var(--tr-on-surface-variant); font-size: 16px; line-height: 1; cursor: pointer; }
	.x:hover { background: var(--tr-surface-container-highest); }
	.legend { position: absolute; z-index: 3; left: 8px; bottom: 8px; max-width: 220px; padding: 8px 10px; background: var(--tr-surface-container-highest); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); color: var(--tr-on-surface-variant); font: var(--tr-text-xs) var(--tr-font-sans); }
	.lt { color: var(--tr-on-surface); font-weight: 600; margin-top: 2px; }
	.lt:not(:first-child) { margin-top: 8px; }
	.lsz { display: flex; align-items: flex-end; gap: 10px; margin-top: 4px; }
	.ls { display: flex; flex-direction: column; align-items: center; gap: 2px; }
	.ls i { display: block; border-radius: 50%; border: 1.5px solid var(--tr-on-surface-variant); }
	.lbar { height: 8px; margin-top: 4px; border-radius: var(--tr-radius-pill); width: 160px; }
	.lends { display: flex; justify-content: space-between; width: 160px; margin-top: 2px; }
	.lcat { list-style: none; margin: 4px 0 0; padding: 0; display: grid; gap: 2px; }
	.lcat li { display: flex; align-items: center; gap: 6px; }
	.lcat i { display: block; width: 10px; height: 10px; border-radius: 50%; }
	.err { position: absolute; inset: auto 8px 8px; padding: 8px 12px; border-radius: var(--tr-radius-md); background: var(--tr-danger-container); color: var(--tr-on-danger-container); }

	/* Dark mode: tint themed raster tiles to the theme (OSM by default); `themed: false` layers (`tr-basemap-plain`: imagery, topo, overlays) keep their colours (#302) */
	:global(:root[data-theme='dark'] .tr-basemap:not(.tr-basemap-plain)) { filter: invert(1) hue-rotate(180deg) brightness(0.92) contrast(0.9) saturate(0.7); }
	@media (prefers-color-scheme: dark) {
		:global(:root:not([data-theme='light']) .tr-basemap:not(.tr-basemap-plain)) { filter: invert(1) hue-rotate(180deg) brightness(0.92) contrast(0.9) saturate(0.7); }
	}
	/*
	 * Restyle OpenLayers' built-in controls with design tokens. ol.css loads after these rules, and some of its selectors weigh as much as
	 * `.trm .ol-attribution` (0,2,0): `.ol-attribution:not(.ol-collapsed)` (a translucent white background, unreadable under the dark text
	 * tokens, #300), `.ol-attribution.ol-uncollapsible` (position, radius) and `.ol-control button:hover/:focus` (0,2,1: colour, outline).
	 * So every attribution rule names `.ol-control` too, (0,3,0) and up, and wins whatever the load order. The scale line's own rules
	 * (`.ol-scale-line`, `.ol-scale-line-inner`, 0,1,0) never tie with `.trm .ol-scale-line` (0,2,0).
	 */
	:global(.trm .ol-attribution.ol-control) { right: 8px; bottom: 8px; max-width: 70%; background: var(--tr-surface-container-highest); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-pill); font: var(--tr-text-xs) var(--tr-font-sans); color: var(--tr-on-surface-variant); }
	:global(.trm .ol-attribution.ol-control ul) { margin: 0; padding: 2px 10px; color: var(--tr-on-surface-variant); text-shadow: none; }
	:global(.trm .ol-attribution.ol-control a) { color: var(--tr-primary-text, var(--tr-primary)); }
	:global(.trm .ol-attribution.ol-control button) { background: none; color: var(--tr-on-surface-variant); }
	:global(.trm .ol-attribution.ol-control button:hover) { background: var(--tr-surface-container-high); color: var(--tr-on-surface); outline: none; }
	:global(.trm .ol-attribution.ol-control button:focus) { outline: none; }
	:global(.trm .ol-attribution.ol-control button:focus-visible) { box-shadow: var(--tr-focus-ring); }
	/* above the attribution's measured height (--trm-attribution-h, set from a ResizeObserver), never lower than the classic 36px */
	:global(.trm .ol-scale-line) { left: auto; right: 8px; bottom: max(36px, calc(var(--trm-attribution-h, 0px) + 14px)); background: var(--tr-surface-container-highest); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-pill); padding: 2px 8px; }
	:global(.trm .ol-scale-line-inner) { border-color: var(--tr-on-surface-variant); color: var(--tr-on-surface-variant); font: var(--tr-text-xs) var(--tr-font-sans); }
</style>
