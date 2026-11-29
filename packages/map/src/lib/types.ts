import type OLMap from 'ol/Map.js';

export type MarkerKind = 'neutral' | 'primary' | 'success' | 'warning' | 'danger';

export type MapMarker = {
	id: string;
	lon: number;
	lat: number;
	label?: string;
	description?: string;
	kind?: MarkerKind;
	/** Draw a pie instead of the dot: one colour is a filled circle, two to six are equal slices from 12 o'clock, clockwise. Any CSS colour. */
	colors?: string[];
	/** Pie radius in px. Default 7. */
	radius?: number;
	/** Pie outline. Default black, 1px. */
	stroke?: { color: string; width: number };
};

export type { Basemap, BasemapTiles, BasemapOsm, BasemapLayer, BasemapStack, BasemapOption } from './basemaps.js';

// ---- #302: managed data layers (`layers` prop)

/** What a layer's `loader` is asked for: the view's lon/lat box, padded by a quarter on each side and clamped to the world. */
export type MapLayerRequest = {
	/** `[west, south, east, north]` */
	bbox: [number, number, number, number];
	zoom: number;
	/** Aborted when the view moves on before the request finished, or the layer goes away. */
	signal: AbortSignal;
};
/** What a `loader` resolves to: GeoJSON (a FeatureCollection, a Feature, or an array of Features), or that with `truncated: true` when the box held more than you sent (the next move loads again even inside the same box). */
export type MapLayerData = object | { geojson: object; truncated?: boolean };
/** A layer's loading state, reported to its `onload`. */
export type MapLayerLoadState = { loading: boolean; count: number; truncated: boolean; error?: string };

/**
 * One data layer of the `layers` prop: an OpenLayers vector layer the Map creates, styles and keeps in step with this object (matched by `id`;
 * only what changed is applied, so an unchanged layer is never rebuilt). Features come from `geojson`, your own `source`, or a bbox `loader`.
 */
export type MapLayer = {
	/** Unique and stable: selection reports it as `layer`, `select(id, featureId)` and `layer(id)` take it. */
	id: string;
	/** GeoJSON in lon/lat (FeatureCollection or Feature). Replaced when a new object is passed. Feature ids: the GeoJSON `id`, else `properties.id`, else the index. */
	geojson?: object;
	/** Your own OpenLayers vector source (EPSG:3857 features) instead of `geojson`; the Map draws, hit-tests and fits it but never clears it (unless the layer also has a `loader`, whose answers replace its features). */
	source?: import('ol/source/Vector.js').default;
	/**
	 * Load features for the view: called (debounced 250ms) after the map moves while the layer is visible, unless the last answer covered the
	 * view and was not `truncated`. Each answer replaces the layer's features; a request the view outran is aborted and its answer ignored.
	 */
	loader?: (request: MapLayerRequest) => Promise<MapLayerData | null | undefined>;
	/** Loading state for a `loader` layer: `loading` while a request runs, then the feature `count`, `truncated`, or the `error` message. */
	onload?: (state: MapLayerLoadState) => void;
	/**
	 * The layer's look: a {@link import('./style.js').FeatureStyle} for every feature, or a function of a feature's properties returning one.
	 * A feature's own `style` object and simplestyle properties win over it (unless `simplestyle: false`); what neither sets takes the theme.
	 */
	style?: import('./style.js').FeatureStyle | ((properties: Record<string, unknown>, feature: { id: string | number | undefined; type: string }) => import('./style.js').FeatureStyle | undefined);
	/** Read each feature's own `style` and simplestyle properties. Default true. */
	simplestyle?: boolean;
	/** Default true. */
	visible?: boolean;
	/** Stacking order among all layers. Default `30 + index` (above the built-in GeoJSON, points and markers, later entries on top). */
	zIndex?: number;
	/** Take part in click, hover, keyboard selection and the default fit. Default true. */
	interactive?: boolean;
	/** A human-readable name, kept as the OpenLayers layer's `label` property (for a layer list you build). */
	label?: string;
	/** 0 to 1. Default 1. */
	opacity?: number;
	/** Hide overlapping labels and symbols (OpenLayers' `declutter`). Read when the layer is created. Default false. */
	declutter?: boolean;
};

/** What `onviewchange` receives, and what `bind:extent` holds: the view after the map moved. */
export type MapViewChange = { center: [number, number]; zoom: number; extent: [number, number, number, number] };

export type MapSelection =
	| { type: 'marker'; marker: MapMarker }
	| {
			type: 'feature';
			id?: string | number;
			properties: Record<string, unknown>;
			/** `Point`, `LineString`, `Polygon`, `MultiPolygon`, ... */
			geometryType: string;
			/** The `id` property of the app layer the feature belongs to (a layer added with `trussInteractive: true`); absent for the map's own features. */
			layer?: string;
	  };

/** A GeoJSON or point feature as the popup and selection report it. */
export type MapFeatureInfo = {
	/** The feature's `id` (GeoJSON `id`, `properties.id`, or what `idBy` returns, or a generated `geo:<n>` / `pt:<n>`). Selecting by it works through `selected`. */
	id: string;
	properties: Record<string, unknown>;
	/** The GeoJSON geometry type: `Point` (all `points`), `MultiPoint`, `LineString`, `Polygon`, ... */
	geometryType: string;
	/** Where the popup is anchored. */
	lonLat: [number, number];
	/** The `id` property of the app layer the feature belongs to (see `trussInteractive`); absent for the map's own features. */
	layer?: string;
};

/** The view as `getView()` reports it and `setView()` accepts. */
export type MapViewState = {
	/** `[lon, lat]` */
	center: [number, number];
	zoom: number;
	/** Visible lon/lat extent `[west, south, east, north]`. Read-only. */
	extent?: [number, number, number, number];
};

export type FitOptions = {
	/** Pixels kept free around the fitted extent. A number applies to all four sides. Default 56. */
	padding?: number | [number, number, number, number];
	/** Animation duration in ms; 0 jumps. Default 300. */
	duration?: number;
	/** Do not zoom closer than this. Default 12. */
	maxZoom?: number;
};

/** What `fit()` accepts: a lon/lat extent `[west, south, east, north]`, an array of `{ lon, lat }` points (e.g. markers), or GeoJSON. Without an argument, everything on the map is fitted. */
export type FitTarget = [number, number, number, number] | { lon: number; lat: number }[] | object;

/** Imperative handle, passed to `onready` and available as methods on the component instance (`bind:this`). */
export type MapApi = {
	/** The underlying OpenLayers map. */
	map: OLMap;
	fit(target?: FitTarget, options?: FitOptions): void;
	setView(view: Partial<Pick<MapViewState, 'center' | 'zoom'>> & { duration?: number }): void;
	getView(): MapViewState;
	/** Re-measure the container (call after resizing it yourself; the map already does this when its container resizes). */
	updateSize(): void;
	/**
	 * Select a feature as a click would, without firing `onselect` (like setting `selected`): `layer` is `null` for the map's own markers,
	 * GeoJSON features and points, or the `id` property of a vector layer your app added (`new VectorLayer({ properties: { id: 'roads' } })`).
	 * `id` `null`/`undefined` clears the selection. Returns false (and changes nothing) when the layer or the feature is not found.
	 */
	select(layer: string | null, id: string | number | null | undefined): boolean;
	/** The OpenLayers vector layer the `layers` entry `id` made (its source holds the features), or `undefined`. */
	layer(id: string): import('ol/layer/Vector.js').default | undefined;
	/** Load a `loader` layer again now, even when the last answer covered the view (after your data changed). */
	reloadLayer(id: string): void;
};

/** Where the Map starts (`initialView`): a centre and zoom, or a lon/lat extent fitted once the container has a size. */
export type MapInitialView = {
	/** `[lon, lat]` */
	center?: [number, number];
	zoom?: number;
	/** `[west, south, east, north]`: fitted instead of `center`/`zoom` once the map has a size. */
	extent?: [number, number, number, number];
	/** Pixels kept free around `extent` (a number for all four sides). Default 0. */
	padding?: number | [number, number, number, number];
	/** Do not zoom closer than this when fitting `extent`. Default: the map's `maxZoom`. */
	maxZoom?: number;
};

/** The built-in toolbar buttons of the Map (`controls`): each shows unless set to `false`. */
export type MapControls = {
	/** Zoom in and zoom out. */
	zoom?: boolean;
	/** Fit to data (see `fitTarget` and `onfit`). */
	fit?: boolean;
	/** The basemap switcher, shown when `basemaps` lists two or more. */
	basemap?: boolean;
};

/** OpenLayers' attribution control of the Map (`attribution`). */
export type MapAttribution = {
	/** `false` (expanded, the default), `true` (collapsed behind its button), or `'auto'`: collapsed while the map is narrower than 640px. */
	collapsed?: boolean | 'auto';
};
