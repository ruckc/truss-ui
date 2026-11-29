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

/**
 * Basemap: OpenStreetMap tiles (`'osm'`), none (themed graticule, works offline), any XYZ tile source, or
 * `{ osm: true }` for OSM tiles with your own `attribution` and/or `maxZoom`.
 */
export type Basemap = 'osm' | 'none' | { url: string; attribution?: string; maxZoom?: number } | { osm: true; attribution?: string; maxZoom?: number };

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
};

/** OpenLayers' attribution control of the Map (`attribution`). */
export type MapAttribution = {
	/** `false` (expanded, the default), `true` (collapsed behind its button), or `'auto'`: collapsed while the map is narrower than 640px. */
	collapsed?: boolean | 'auto';
};
