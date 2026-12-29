import type OLMap from 'ol/Map.js';
import type { Snippet } from 'svelte';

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

/** #379: the look of a `layers` entry as an object: a {@link import('./style.js').FeatureStyle} for every feature, plus data-driven `size` and `color` as in the Map's `style` prop. */
export type MapLayerStyle = import('./style.js').FeatureStyle & Pick<import('./style.js').MapStyle, 'size' | 'color'>;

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
	 *
	 * The object also takes the Map `style` prop's data-driven `size` and `color` (#379): `{ color: { by: 'kind' }, strokeWidth: 1 }`. Layers
	 * with the same spec share one scale and one legend entry (as does the Map's own `style`), so data split over several layers stays
	 * comparable. Give a `loader` layer a `domain` or `categories`, or its scale follows what is loaded.
	 */
	style?: MapLayerStyle | ((properties: Record<string, unknown>, feature: { id: string | number | undefined; type: string }) => import('./style.js').FeatureStyle | undefined);
	/** Show the keys of this layer's data-driven `size` and `color` in the Map's legend while it is visible (#379). Default: the Map's `legend`. */
	legend?: boolean;
	/** Read each feature's own `style` and simplestyle properties. Default true. */
	simplestyle?: boolean;
	/** Default true. */
	visible?: boolean;
	/** Stacking order among all layers. Default `30 + index` (above the built-in GeoJSON, points and markers, later entries on top). */
	zIndex?: number;
	/** The order this layer's features are drawn (and hit) in: `'area'` puts large polygons below small ones, or compare two features' properties (#379). Default: data order. */
	renderOrder?: import('./style.js').MapRenderOrder;
	/** Take part in click, hover, keyboard selection and the default fit. Default true. */
	interactive?: boolean;
	/** Show the Map's selection popup for this layer's features. `false` keeps the selection, its halo and `onselect`: open your own popup there (#305). Default true. */
	popup?: boolean;
	/** A human-readable name, kept as the OpenLayers layer's `label` property (for a layer list you build). */
	label?: string;
	/** 0 to 1. Default 1. */
	opacity?: number;
	/** Hide overlapping labels and symbols (OpenLayers' `declutter`). Read when the layer is created. Default false. */
	declutter?: boolean;
	/**
	 * #316: the selected feature of this layer can be edited in place (see the Map's `editSelected`): `true` on this layer alone, `false` to
	 * keep this layer read-only under `editSelected`. Default: the Map's `editSelected`.
	 */
	editable?: boolean;
};

/** What `onviewchange` receives, and what `bind:extent` holds: the view after the map moved. */
export type MapViewChange = { center: [number, number]; zoom: number; extent: [number, number, number, number] };

export type MapSelection =
	| {
			type: 'marker';
			marker: MapMarker;
			/** `[lon, lat]` where the click landed; from the keyboard, the marker's own position (#305). */
			lonLat: [number, number];
	  }
	| {
			type: 'feature';
			/**
			 * `[lon, lat]` where the click or tap landed; from the keyboard, the feature's popup anchor (a point's own position, the centre of a
			 * line's or polygon's extent). Open your own popup there: `api.openPopup(s.lonLat, { content })` with `featurePopup={false}` (#305).
			 */
			lonLat: [number, number];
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
	/** Pixels kept free around the fitted extent. A number applies to all four sides. Default 56. The map adds `--trm-inset-top` to the top value: do not also pad for a floating bar. */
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
	/**
	 * Re-measure the container (call after resizing it yourself; the map already does this when its container resizes). During a press,
	 * an edit drag or a draw, the coordinate under the pointer stays under it; otherwise the centre stays.
	 */
	updateSize(): void;
	/**
	 * Select a feature as a click would, without firing `onselect` (like setting `selected`): `layer` is `null` for the map's own markers,
	 * GeoJSON features and points, or the `id` property of a vector layer your app added (`new VectorLayer({ properties: { id: 'roads' } })`).
	 * `id` `null`/`undefined` clears the selection. Returns false (and changes nothing) when the layer or the feature is not found.
	 */
	select(layer: string | null, id: string | number | null | undefined): boolean;
	/** Open the map's popup at `[lon, lat]` with your content (#303). It replaces the selection popup: one popup shows at a time. */
	openPopup(lonLat: [number, number], options: MapPopupOptions): void;
	/** Close the popup `openPopup` opened (its `onclose` runs). Does nothing when none is open. */
	closePopup(): void;
	/** Finish the line or polygon being drawn (`drawMode`), as Enter does. */
	finishDrawing(): void;
	/** Drop the sketch being drawn, as Escape does. */
	abortDrawing(): void;
	/** Remove the last vertex of the sketch being drawn, as Backspace does. */
	undoLastPoint(): void;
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
	/** Pixels kept free around `extent` (a number for all four sides). Default 0. The map adds `--trm-inset-top` to the top value: do not also pad for a floating bar. */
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
	/** "Show my location" (off by default): `true`, or options. See `onlocate` / `onlocateerror`. */
	locate?: boolean | MapLocateOptions;
	/** The basemap switcher, shown when `basemaps` lists two or more. */
	basemap?: boolean;
};

/**
 * #430: the units of the Map's scale line (`scaleUnits`), as OpenLayers' `ScaleLine` takes them: `'metric'` (mm, m, km), `'imperial'`
 * (in, ft, mi), `'us'` (US survey in, ft, mi) or `'nautical'` (nautical miles). `ScaleBar` keeps its own `ScaleUnit` (`'metric' | 'imperial'`).
 */
export type ScaleLineUnits = 'metric' | 'imperial' | 'us' | 'nautical';

/** OpenLayers' attribution control of the Map (`attribution`). */
export type MapAttribution = {
	/** `false` (expanded, the default), `true` (collapsed behind its button), or `'auto'`: collapsed while the map is narrower than 640px. */
	collapsed?: boolean | 'auto';
	/**
	 * `'compact'`: while expanded, the credits are one line (no wrapping, smaller text, at most min(420px, 55%) wide). The first item
	 * always shows in full and the rest end in an ellipsis. The whole list shows on hover, on focus inside the strip, or after a tap on its
	 * toggle button (a second tap, or Escape, folds it again). Default: the full, wrapping list. `collapsed` still decides whether the
	 * credits are behind OpenLayers' button at all: compact only changes how the expanded state looks, so `collapsed: true` (or `'auto'` on a
	 * narrow map) shows the button, and opening it shows the strip.
	 */
	mode?: 'compact';
	/**
	 * With `mode: 'compact'`, milliseconds to show the whole list at first and again whenever the credits change (a basemap switch), before
	 * folding to the strip. It stays open while the pointer or focus is on it and folds when they leave. Unset or 0: the strip at once.
	 */
	expandFor?: number;
};

// ---- #303: popup, draw and edit, locate, context menu

/** What `openPopup` takes. */
export type MapPopupOptions = {
	/** The popup body: a snippet, or an element you rendered (it is moved into the popup, and detached again when the popup closes). */
	content: Snippet | HTMLElement;
	/** Pan the map so the whole popup shows. Default true. */
	autoPan?: boolean;
	/**
	 * The card's widest size: px, or any CSS length (`'min(360px, 80vw)'`). Default: the `--trm-popup-max-width` custom property
	 * (set it on the Map or an ancestor for every popup, the selection popup included), else 260px (#306).
	 */
	maxWidth?: number | string;
	/** Show the × button. Default true; Escape closes the popup either way. */
	closeButton?: boolean;
	/** The popup's accessible name (it is a `role="dialog"`). Default: the `details` label. */
	label?: string;
	/** Move focus into the popup (the first control, else the card). Default true; `false` opens and announces the popup but leaves focus where it is (#325). */
	focus?: boolean;
	/** Runs once when the popup closes: × button, Escape, a click on the map, a new selection, another `openPopup`, or `closePopup()`. */
	onclose?: () => void;
};

/** What the map draws or edits (`drawMode`): a new point, line or polygon, the vertices of existing features (`modify`), or whole features (`move`). */
export type MapDrawMode = 'Point' | 'LineString' | 'Polygon' | 'modify' | 'move';

/** A GeoJSON Feature in lon/lat (EPSG:4326). */
export type GeoJSONFeature = { type: 'Feature'; id?: string | number; geometry: { type: string; coordinates: unknown } | null; properties: Record<string, unknown> | null };

/** What `ondrawend` receives. */
export type MapDrawEnd = {
	/** The new feature as GeoJSON (lon/lat). */
	feature: GeoJSONFeature;
	/**
	 * The OpenLayers feature. With `editLayer` it is added to that layer's source right after this call: give it an id (`olFeature.setId(saved.id)`)
	 * once you have saved it, or remove it again (`source.removeFeature(olFeature)`). Without `editLayer` it is not added anywhere; add `feature` to your `geojson`.
	 */
	olFeature: any;
	/** The `editLayer` it was drawn into; absent for the map's own GeoJSON. */
	layer?: string;
};

/** What `onmodifyend` and `onmoveend` receive: every feature the gesture changed, with its new geometry. */
export type MapEditEnd = {
	features: {
		id?: string | number;
		/** The feature after the change, as GeoJSON (lon/lat). */
		feature: GeoJSONFeature;
		olFeature: any;
		/** #316: the geometry before the change, as GeoJSON (lon/lat): put it back (`olFeature.setGeometry(...)`, or your data) to undo. */
		previous?: GeoJSONFeature['geometry'];
	}[];
	/** The `editLayer` (with `drawMode`), or the layer of the edited feature (with `editSelected`); absent for the map's own GeoJSON. */
	layer?: string;
};

/** #316: what `ondeleterequest` receives: Delete or Backspace on the focused map, with an editable feature selected and no vertex active. */
export type MapDeleteRequest = {
	/** The feature's layer; absent for the map's own GeoJSON. */
	layer?: string;
	id?: string | number;
	/** The feature as GeoJSON (lon/lat). */
	feature: GeoJSONFeature;
	olFeature: any;
};

/** The `locate` control's options (`controls={{ locate: { ... } }}`). */
export type MapLocateOptions = {
	/** Keep the view centred on each new position until the reader pans the map; pressing the button again re-centres and resumes. Default false. */
	follow?: boolean;
	/** Zoom in to at least this level on the first fix. Default 15. */
	zoom?: number;
	/** `PositionOptions.enableHighAccuracy`. Default true. */
	enableHighAccuracy?: boolean;
	/** `PositionOptions.timeout` in ms. Default 15000. */
	timeout?: number;
	/** `PositionOptions.maximumAge` in ms. Default 30000. */
	maximumAge?: number;
};

/** What `onlocate` receives, on every position update while the locate control is on. */
export type MapLocation = {
	/** `[lon, lat]` */
	lonLat: [number, number];
	/** Radius of the accuracy circle, in metres. */
	accuracy: number;
	heading: number | null;
	speed: number | null;
	timestamp: number;
};

/** What `onlocateerror` receives: `denied` (permission refused), `unavailable`, `timeout` or `unsupported` (no Geolocation API). `message` is the text the map shows. */
export type MapLocateError = { code: 'denied' | 'unavailable' | 'timeout' | 'unsupported'; message: string };

/** What `oncontextmenu` receives: a right-click, a touch long-press, or the ContextMenu key / Shift+F10 on the focused map. */
export type MapContextMenuEvent = {
	/** `[lon, lat]` of the point (the map centre, or the selected feature, from the keyboard). */
	lonLat: [number, number];
	/** The point in map pixels, from the map's top-left corner. */
	pixel: [number, number];
	/** The point in viewport (client) pixels: where to open a menu (`ContextMenu.open(x, y)`). */
	x: number;
	y: number;
	/** The feature under the point (the selected one, from the keyboard): the map's own or a `trussInteractive` layer's. */
	feature?: MapFeatureInfo;
	/** What opened it. */
	source: 'mouse' | 'touch' | 'keyboard';
};
