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
		/** Accessible name of the compact attribution's button, which shows or folds the whole list (`attribution.mode: 'compact'`). */
		attributionsToggle: string;
		// #303
		/** Accessible name of a popup opened with `openPopup` when it passes no `label`. */
		details: string;
		/** Accessible name of the locate button (`controls={{ locate: true }}`). */
		locate: string;
		/** Announced when the locate control first finds the reader; `accuracy` in metres. */
		located: (accuracy: number) => string;
		/** Shown when the reader refused location access. */
		locateDenied: string;
		/** Shown when the position could not be found (no fix, or it took too long). */
		locateUnavailable: string;
		/** Shown when the browser has no Geolocation API. */
		locateUnsupported: string;
		/** Announced when `drawMode` changes: how to draw or edit with the pointer and the keyboard. */
		drawing: (mode: 'Point' | 'LineString' | 'Polygon' | 'modify' | 'move') => string;
		// #302
		/** Accessible name and tooltip of the basemap switcher. */
		basemap: string;
		/** The switcher's name for a `basemaps` entry without a `label`, by its `id` (the `esriBasemaps` presets, `osm`, `none`; any other id as itself). */
		basemapName: (id: string) => string;
		// #313
		/** The hint shown over a `wheelZoom="modifier"` map when the wheel is used without the modifier; `key` is `Ctrl` (`⌘` on a Mac). */
		wheelHint: (key: string) => string;
		// #316
		/** Announced when an editable feature is selected (`editSelected`, or `editable` on its layer): how to edit it. `type` is its geometry type (`Point`, `LineString`, ...). */
		editing: (type: string) => string;
		/** Announced when `[` or `]` picks a vertex of the selected feature: its number, and how many there are. */
		vertex: (n: number, total: number) => string;
		/** Announced when a vertex was removed; `left` is how many remain. */
		vertexRemoved: (left: number) => string;
		/** Announced when a vertex cannot be removed: a line keeps 2, a polygon ring 3 (`min`). */
		vertexMinimum: (min: number) => string;
		/** Announced when the selected feature, or its active vertex, was moved. */
		moved: string;
		/** Announced when a vertex was dragged, or one was added. */
		changed: string;
		/** Announced when Escape lets go of the active vertex. */
		noVertex: string;
		/** Announced when Delete asked the app to delete the selected feature (`ondeleterequest`). */
		deleteRequested: string;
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
		attributionsToggle: 'Show all attributions',
		details: 'Details',
		locate: 'Show my location',
		located: (accuracy) => `Showing your location, accurate to about ${Math.round(accuracy)} metres`,
		locateDenied: 'Location access was denied. Allow it in the browser to show where you are.',
		locateUnavailable: 'Your location could not be found.',
		locateUnsupported: 'This browser cannot share its location.',
		drawing: (mode) => ({
			Point: 'Drawing a point: click the map, or press Enter to place it at the centre. Arrow keys pan.',
			LineString: 'Drawing a line: click to add points and double-click to finish. Keyboard: Space adds a point at the centre, Enter finishes, Backspace removes the last point, Escape cancels.',
			Polygon: 'Drawing an area: click to add corners and double-click to finish. Keyboard: Space adds a corner at the centre, Enter finishes, Backspace removes the last corner, Escape cancels.',
			modify: 'Editing shapes: drag a vertex to move it, or drag an edge to add one.',
			move: 'Moving features: drag a feature to move it.'
		})[mode],
		basemap: 'Basemap',
		wheelHint: (key) => `Use ${key} + scroll to zoom`,
		editing: (type) => /LineString|Polygon/.test(type)
			? 'Editable: drag a vertex to move it, a plus handle to add one, or the shape to move it; click a vertex to remove it. Keyboard: [ and ] pick a vertex, Alt and the arrow keys move it, Delete removes it.'
			: 'Editable: drag it to move it, or press Alt and the arrow keys. Delete removes it.',
		vertex: (n, total) => `Vertex ${n} of ${total}`,
		vertexRemoved: (left) => `Vertex removed, ${left} left`,
		vertexMinimum: (min) => `Cannot remove this vertex: the shape needs at least ${min}`,
		moved: 'Moved',
		changed: 'Shape changed',
		noVertex: 'No vertex selected',
		deleteRequested: 'Delete requested',
		basemapName: (id) => ({ 'esri-imagery': 'Imagery', 'esri-streets': 'Streets', 'esri-topo': 'Topographic', 'esri-hybrid': 'Imagery with labels', osm: 'OpenStreetMap', none: 'None' })[id] ?? id
	};
</script>

<script lang="ts">
	import { useLabels } from './labels.js';
	import { cssvars } from './cssvars.js';
	import SsrStyle from './SsrStyle.svelte';
	import { onMount, tick, untrack, type Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { Button, MenuButton, readColorTokens, onThemeChange } from '@ruckc/truss-ui';
	import 'ol/ol.css';
	import type OLMap from 'ol/Map.js';
	// #302: layers, basemap stacks and the switcher
	import type { LayerManager } from './layers-ol.js';
	import type { MapLayer, BasemapOption } from './types.js';
	import { basemapTiles, pickBasemap } from './basemaps.js';
	import type { Basemap, FitOptions, FitTarget, MapApi, MapAttribution, MapControls, MapFeatureInfo, MapInitialView, MapMarker, MapSelection, MapViewChange, MapViewState, ScaleLineUnits } from './types.js';
	import type { MapContextMenuEvent, MapDeleteRequest, MapDrawEnd, MapDrawMode, MapEditEnd, MapLocateError, MapLocation, MapPopupOptions } from './types.js';
	import { createEditor, interactionsNow, isDrawMode, loadInteractions } from './edit.js';
	import { createSelectEditor } from './select-edit.js';
	import { locateOptions, watchLocation } from './locate.js';
	import { wireContextMenu } from './contextmenu.js';
	import {
		DEFAULT_PALETTES, EMPTY_STORE, NATIVE_CLUSTER_MAX, aggregate, drawPie, pieKey, pieStroke, addStat, autoMode, clusterProps, clusterRadius, compactCount, compileCluster, compileStyle, compileStyles, cssGradient, featureTitle,
		isLight, lonLatExtent, markerReach, moveMs, newStat, numbersOf, popupEntries, propertyStyle, drawableSymbol, storeExtent, toStore, validLonLat, weightsOf, withAlpha,
		type ClusterInfo, type ClusterStyle, type Compiled, type CompiledCluster, type FeatureStyle, type HeatmapOptions, type LegendColor, type LegendInfo, type LegendSize, type MapRenderOrder, type MapStyle, type Palettes, type PointStore, type PointsInput, type PointsMode, type Props
	} from './util.js';

	let {
		center = $bindable([0, 20]),
		zoom = $bindable(2),
		basemap = 'osm',
		markers = [],
		geojson,
		featureStyle,
		renderOrder,
		featurePopup,
		popupAutoPan = true,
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
		// #303: draw and edit, locate, context menu
		drawMode = null,
		editLayer,
		snap = true,
		wheelZoom = 'always',
		scaleUnits = 'metric',
		ondrawend,
		selectDrawn = false,
		onmodifyend,
		onmoveend,
		// #316
		editSelected = false,
		ondeleterequest,
		onlocate,
		onlocateerror,
		oncontextmenu,
		labels,
		// #302
		layers,
		basemaps,
		basemapId = $bindable(),
		onbasemapchange,
		class: klass,
		'aria-label': ariaLabel,
		'aria-labelledby': ariaLabelledby,
		'aria-describedby': ariaDescribedby,
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'class' | 'style' | 'onselect' | 'oncontextmenu'> & {
		/**
		 * #413: other attributes (`data-testid`, `id`, `aria-*`, `hidden`, `title`, event handlers, ...) go to the root `.trm` `<div>`, as on the core components.
		 * `aria-label`, `aria-labelledby` and `aria-describedby` name and describe the map itself, the focusable `role="application"` element inside
		 * (`aria-label` replaces the built-in name and its keyboard hint). `style`, `onselect` and `oncontextmenu` are the map's own props, so they cannot be
		 * set on the root; style it through `class`, which is added to `trm`.
		 */
		class?: HTMLAttributes<HTMLDivElement>['class'];
		/** [lon, lat] */
		center?: [number, number];
		zoom?: number;
		/**
		 * `'osm'` (default), `'none'` (a themed graticule), `{ url, attribution?, maxZoom?, crossOrigin?, referrerPolicy?, opacity?, themed? }` (XYZ tiles), `{ osm: true, ... }`, or a stack
		 * `{ layers: [...], themed? }` drawn bottom to top (imagery, then label overlays). Only OSM tiles are `themed` (inverted in dark mode) by default.
		 * A layer's `referrerPolicy` is the tile images' own referrer policy, which wins over the page's: unset for tile URLs (the page's policy applies),
		 * `'strict-origin-when-cross-origin'` by default for OpenStreetMap's tiles (`'osm'`, `{ osm: true }`), whose usage policy refuses requests
		 * without a `Referer`, so they load on a `no-referrer` page too, sending only the origin. `referrerPolicy` needs OpenLayers 10.8 or later
		 * (older 10.x versions ignore it; OpenLayers 10.7 sends OSM tiles with `'origin-when-cross-origin'` itself).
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
		 * (`{ by, range, domain, scale }`) and `color` maps a property to the chart palette (`{ by, scale: 'sequential' | 'diverging' | 'categorical', domain, midpoint, categories, labels, stops }`);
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
		/** Show a legend for the `size` and `color` scales of `style`, of the visible `layers` (each can opt in or out with its own `legend`) and of `clusterStyle`, and for a heatmap. Titles and value formats come from each spec's `title` and `format`. */
		legend?: boolean;
		/**
		 * Per-feature GeoJSON styling by function: receives the feature's properties and returns any of `fill`, `opacity`, `stroke`,
		 * `strokeWidth`, `radius`, `label`, `zIndex` (all optional). It wins over what the feature carries itself (a `style` property object or the
		 * simplestyle keys `fill`, `fill-opacity`, `stroke`, `stroke-width`, `marker-size`, `title`), which wins over `style` and `kind`.
		 */
		featureStyle?: (properties: Props, feature: { id: string | number | undefined; type: string }) => FeatureStyle | undefined;
		/**
		 * The order the `geojson` features are drawn in, and hit in by clicks and hover (#379): `'area'` puts large polygons below small ones, a
		 * function compares two features' properties. Default: data order. `FeatureStyle.zIndex` wins over it; a `layers` entry has its own.
		 */
		renderOrder?: MapRenderOrder;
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
		/**
		 * Custom popup body for a selected GeoJSON feature, point or layer feature; without it the popup lists the feature's properties.
		 * `false` shows no popup for features (selection, its halo, `onselect` and the keyboard still work): open your own with
		 * `onselect={(s) => s && api.openPopup(s.lonLat, { content })}`. One layer can opt out alone with `popup: false` on its `layers` entry
		 * (or the `trussPopup: false` property on a `trussInteractive` layer of your own).
		 */
		featurePopup?: Snippet<[feature: MapFeatureInfo]> | false;
		/**
		 * Pan the map so the whole selection popup shows when a marker or feature is selected, as `openPopup`'s `autoPan` does. Default true.
		 * For an editable selection it waits for the pointer's release (never between a press and a drag); a drag skips it (#331).
		 */
		popupAutoPan?: boolean;
		/** Extra controls appended to the toolbar. The built-in buttons keep their size next to a wider one (#378). */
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
		/** Called once the map exists, with the imperative API (`map`, `fit`, `setView`, `getView`, `updateSize`, `select`, `openPopup`, `closePopup`, `finishDrawing`, `abortDrawing`, `undoLastPoint`). */
		onready?: (api: MapApi) => void;
		// ---- #303
		/**
		 * Draw or edit (`null`, the default, does neither): `'Point'`, `'LineString'` or `'Polygon'` draws a new feature (`ondrawend`), `'modify'` drags
		 * vertices of existing ones (`onmodifyend`), `'move'` drags whole features (`onmoveend`). The target is `editLayer`, else the map's own `geojson`.
		 * While drawing, clicks do not select, and the focused map takes Space (add a vertex at the centre), Enter (finish), Backspace and Escape.
		 */
		drawMode?: MapDrawMode | null;
		/**
		 * The vector layer `drawMode` works on, by its `id` property: a layer your app added to `api.map` (`properties: { id: 'places' }`).
		 * Drawn features are added to its source. Without it, `modify` and `move` edit the map's own GeoJSON features and a drawn feature is only
		 * reported (add it to `geojson`). A layer that is not on the map yet is waited for.
		 */
		editLayer?: string;
		/**
		 * When the mouse wheel zooms (#313). `'always'` (the default): on hover, no click first. `'focus'`: only once the map has focus (OpenLayers' own default).
		 * `'modifier'`: only with Ctrl (⌘ on a Mac); a plain wheel scrolls the page and shows a brief hint (`labels.wheelHint`). Dragging pans in every mode.
		 */
		wheelZoom?: 'always' | 'focus' | 'modifier';
		/**
		 * #430: the units of the scale line at the bottom right: `'metric'` (the default), `'imperial'` (ft, mi), `'us'` (US survey ft, mi) or `'nautical'`
		 * (NM); `false` hides it. Applied live: a change switches the units, and `false` removes the control (setting units again brings it back).
		 */
		scaleUnits?: ScaleLineUnits | false;
		/** Snap the pointer to the vertices and edges of the features being edited. Default true. */
		snap?: boolean;
		/**
		 * #432: a finished draw selects the new feature and reports it through `onselect`, as a click on it would, once `ondrawend` has run
		 * (give it an id there, synchronously). A feature whose id is set asynchronously (after an `await`, a request) is not selected and
		 * `onselect` is not called for it. A feature the app already selected itself (`api.select` in `ondrawend` or a microtask it queued
		 * there) is not selected nor reported again. Only a draw into an `editLayer`, where the feature is kept; without one it is only
		 * reported. Default false.
		 */
		selectDrawn?: boolean;
		/** A point, line or polygon was drawn: its GeoJSON (lon/lat) and the OpenLayers feature. */
		ondrawend?: (e: MapDrawEnd) => void;
		/** Vertices were dragged (`drawMode: 'modify'`): the changed features with their new geometry. */
		onmodifyend?: (e: MapEditEnd) => void;
		/** Features were dragged (`drawMode: 'move'`). */
		onmoveend?: (e: MapEditEnd) => void;
		/**
		 * #316: edit the selected feature in place, with no mode to pick: a point is dragged; a line or polygon shows its vertices and a "+" at
		 * each edge midpoint: drag a vertex to move it, a "+" to add one, the shape to move it, and click a vertex to remove it (a line keeps 2,
		 * a ring 3). #335: a press on an editable feature that is not selected selects it at once, so a drag from it moves it (one `onselect`).
		 * A drag anywhere else pans; clearing or changing the selection ends the editing. Changes report through `onmodifyend` and
		 * `onmoveend`, with each feature's `previous` geometry (for an undo). Applies to the map's own `geojson` and every layer (a `layers` entry,
		 * or a `trussInteractive` app layer) unless it sets `editable: false` (`trussEditable: false` on an app layer); with `editSelected` off, a
		 * layer opts in alone with `editable: true`. The focused map takes Alt+arrows (move the point or the active vertex; Shift for further),
		 * `[` / `]` (pick a vertex), Delete or Backspace (remove the vertex, else `ondeleterequest`) and Escape (let go of the vertex).
		 * Off while a `drawMode` is set. Default false.
		 */
		editSelected?: boolean;
		/** #316: Delete or Backspace on the focused map with an editable feature selected and no vertex active: remove the feature yourself (and undo it, if you like). */
		ondeleterequest?: (e: MapDeleteRequest) => void;
		/** The locate control (`controls.locate`) has a position: on the first fix and every update while it is on. */
		onlocate?: (l: MapLocation) => void;
		/** The locate control failed: permission denied, no position, a timeout, or no Geolocation API. The map shows `message` too. */
		onlocateerror?: (e: MapLocateError) => void;
		/**
		 * A right-click, a touch long-press, or the ContextMenu key / Shift+F10 on the focused map (at the selected feature, else the centre): where
		 * (`lonLat`, map `pixel`, viewport `x`/`y`) and the feature there. Setting it suppresses the browser's own menu on the map.
		 */
		oncontextmenu?: (e: MapContextMenuEvent) => void;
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
	/** #313: the wheel interaction follows `wheelZoom`; the hint shows briefly when a `'modifier'` map gets a plain wheel. */
	let applyWheel: (() => void) | undefined;
	let hint = $state(false);
	const macKey = () => /Mac|iPhone|iPad/.test(navigator.platform);
	$effect(() => { wheelZoom; if (ready) untrack(() => applyWheel?.()); });
	/** #430: the scale line follows `scaleUnits` (`false` takes it off the map). */
	let applyScale: (() => void) | undefined;
	$effect(() => { scaleUnits; if (ready) untrack(() => applyScale?.()); });
	let ctl: { zoomBy(d: number): void; fit(target?: FitTarget, o?: FitOptions): void; setView(v: Partial<Pick<MapViewState, 'center' | 'zoom'>> & { duration?: number }): void; getView(): MapViewState; updateSize(): void; select: MapApi['select'] } | undefined;
	// the app layer (`trussInteractive`, or picked by `select(layerId, …)`) the selected feature belongs to; undefined for the map's own features
	let selLayer = $state.raw<any>(undefined);
	let fsel = $state.raw<MapFeatureInfo | null>(null);
	/** #305: the selected feature's layer shows no popup (`popup: false` on its `layers` entry, or `trussPopup: false` on an app layer). */
	let layerNoPopup = $state(false);
	/** #305: the selection popup is off for the selected feature (`featurePopup={false}`, or its layer's own setting). */
	const noPopup = $derived(!!fsel && (featurePopup === false || layerNoPopup));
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

	// ---- #303: the app popup, drawing and editing, the locate control, the context menu
	let appEl: HTMLDivElement;
	/** The popup `openPopup` opened. While it shows it takes the selection popup's place (one popup at a time). */
	let app = $state.raw<MapPopupOptions | null>(null);
	/** The selection popup stays closed after an app popup replaced it, until the selection changes. */
	let hush = $state(false);
	/** A locate error, shown on the map until dismissed or the next try. */
	let notice = $state<string>();
	/** The locate control is on (watching the position). */
	let tracking = $state(false);
	let x303: {
		open(at: [number, number], o: MapPopupOptions): void; close(): void; selChange(): void;
		finish(): void; abort(): void; undo(): void; edit(): void; ctx(): void; pressLocate(): void; stopLocate(): void;
	} | undefined;
	/** Open the map's popup at `[lon, lat]` with your content (a snippet or an element). It replaces the selection popup. */
	export function openPopup(lonLat: [number, number], options: MapPopupOptions) { x303?.open(lonLat, options); }
	/** Close the popup `openPopup` opened. */
	export function closePopup() { x303?.close(); }
	/** Finish the line or polygon being drawn (Enter). */
	export function finishDrawing() { x303?.finish(); }
	/** Drop the sketch being drawn (Escape). */
	export function abortDrawing() { x303?.abort(); }
	/** Remove the last vertex of the sketch (Backspace). */
	export function undoLastPoint() { x303?.undo(); }
	const locOpts = $derived(locateOptions(controls?.locate));
	const sketchMode = $derived(isDrawMode(drawMode));
	/** Moves an element the app rendered into the popup, and detaches it again when the popup closes. */
	/** #306: `openPopup`'s `maxWidth` (a number is px) as the card's custom property; nothing when unset, so the inherited value applies. */
	const popupWidth = (w: number | string | undefined): Record<string, string> => w === undefined ? {} : { '--trm-popup-max-width': typeof w === 'number' ? `${w}px` : w };
	const adopt = (content: HTMLElement) => (node: HTMLElement) => { node.append(content); return () => content.remove(); };
	let sync: { limits(): void; markers(): void; geo(): boolean; points(): void; base(): void; layers(): void; style(): void; order(): void; select(): void; view(): void; attribution(): void } | undefined;
	/** The OpenLayers vector layer of the `layers` entry `id`. */
	export function layer(id: string) { return layerMgr?.layer(id); }
	/** Load a `loader` layer again now. */
	export function reloadLayer(id: string) { layerMgr?.reload(id); }
	let failed = $state<string>();
	let legendInfo = $state.raw<LegendInfo>({});
	/** #379: the legends of the layers with a data-driven style, by layer id */
	let layerLegends = $state.raw<Record<string, LegendInfo>>({});
	/** What the legend lists: the map's own keys, then each visible layer's. A spec several of them share is one object, listed once. */
	const keys = $derived.by(() => {
		const of = [...(legend ? [legendInfo] : []), ...(layers ?? []).flatMap((l) => (l.visible !== false && (l.legend ?? legend) && layerLegends[l.id]) || [])];
		const once = <T,>(xs: (T | undefined)[]) => [...new Set(xs.filter((x): x is T => !!x))];
		return { sizes: once<LegendSize>(of.flatMap((i) => [i.size, i.clusterSize])), colors: once<LegendColor>(of.flatMap((i) => [i.color, i.clusterColor, i.heatmap])) };
	});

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
	/** #405: a hidden probe as tall as `--trm-inset-top`, so the inset resolves to px (a calc() or var() chain included) by CSS itself. */
	let insetEl: HTMLDivElement;

	onMount(() => {
		let dispose = () => {};
		let dead = false;

		(async () => {
			const [
				{ default: OLMap }, { default: View }, { default: TileLayer }, { default: VectorLayer }, { default: VectorSource },
				{ default: OSM }, { default: XYZ }, { default: Overlay }, { default: Feature }, { default: Point }, { default: GeoJSON },
				{ Style, Circle: CircleStyle, Fill, Stroke, Text, Icon, RegularShape }, { fromLonLat, toLonLat, transformExtent }, { default: Attribution }, { default: ScaleLine },
				{ default: Graticule }, { createEmpty, extend, isEmpty, boundingExtent, getCenter, intersects }, { default: Cluster }, { default: Heatmap },
				{ createOlStyle }, { LayerManager, orderFn }, { default: Collection }, { default: MultiPoint }
			] = await Promise.all([
				import('ol/Map.js'), import('ol/View.js'), import('ol/layer/Tile.js'), import('ol/layer/Vector.js'), import('ol/source/Vector.js'),
				import('ol/source/OSM.js'), import('ol/source/XYZ.js'), import('ol/Overlay.js'), import('ol/Feature.js'), import('ol/geom/Point.js'), import('ol/format/GeoJSON.js'),
				import('ol/style.js'), import('ol/proj.js'), import('ol/control/Attribution.js'), import('ol/control/ScaleLine.js'),
				import('ol/layer/Graticule.js'), import('ol/extent.js'), import('ol/source/Cluster.js'), import('ol/layer/Heatmap.js'),
				import('./ol-style.js'), import('./layers-ol.js'), import('ol/Collection.js'), import('ol/geom/MultiPoint.js')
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
				// #379: the layers' data-driven styles compile with the map's own, so equal specs share a scale
				const sets = layerMgr?.styles() ?? [];
				const [main, ...looks] = compileStyles([{ style, rows: style ? [...geoSrc.getFeatures().map((f: any) => f.getProperties()), ...store.props] : [] }, ...sets], P);
				compiled = main;
				sets.forEach((s, i) => layerMgr!.look(s.id, looks[i]));
				layerLegends = Object.fromEntries(sets.map((s, i) => [s.id, looks[i].legend]));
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
				return new Style({ zIndex: o.zIndex, text: new Text({ text: String(o.label), offsetY: pt ? r + 12 : 0, font: '600 12px Inter Variable, system-ui, sans-serif', fill: new Fill({ color: T['on-surface'] }), stroke: new Stroke({ color: T.surface, width: 3 }) }) });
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
			// `attribution.mode: 'compact'`: a one-line strip (CSS, on the classes below) that shows the whole list while `open` (a tap, or the
			// `expandFor` window), hovered or focused. `esc` forces it folded (Escape, a second tap) until the pointer or focus leaves.
			const attrMore = document.createElement('button');
			attrMore.type = 'button'; attrMore.className = 'trm-attr-more'; attrMore.textContent = '…';
			let attrOpen = false, attrEsc = false, attrWaiting = false, attrKey = '';
			let attrTimer: ReturnType<typeof setTimeout> | undefined;
			const compact = () => attribution?.mode === 'compact';
			const canHover = () => matchMedia('(hover: hover)').matches;
			const attrExpanded = () => attrOpen || (!attrEsc && (attrEl.matches(':focus-within') || (canHover() && attrEl.matches(':hover'))));
			const attrAria = () => attrMore.setAttribute('aria-expanded', String(compact() && attrExpanded()));
			const attrSetOpen = (v: boolean) => { attrOpen = v; attrEl.classList.toggle('trm-attr-open', v); attrAria(); };
			const attrFold = () => { clearTimeout(attrTimer); attrTimer = undefined; attrWaiting = false; attrEsc = true; attrEl.classList.add('trm-attr-esc'); attrSetOpen(false); };
			/** The intro window: the whole list for `expandFor` ms (on mount and whenever the credits change), held while hovered or focused. */
			const attrIntro = () => {
				clearTimeout(attrTimer); attrTimer = undefined; attrWaiting = false;
				const ms = attribution?.expandFor ?? 0;
				if (!compact() || !(ms > 0) || !attrEl.querySelector('li')) return;
				attrEsc = false; attrEl.classList.remove('trm-attr-esc'); attrSetOpen(true);
				attrTimer = setTimeout(() => { attrTimer = undefined; attrRelease(); }, ms);
			};
			const attrRelease = () => {
				if (attrEl.matches(':focus-within') || (canHover() && attrEl.matches(':hover'))) { attrWaiting = true; return; }
				attrWaiting = false; attrSetOpen(false);
			};
			const attrLeft = () => {
				attrEsc = false; attrEl.classList.remove('trm-attr-esc');
				if (attrWaiting && !attrTimer) attrRelease();
				attrAria();
			};
			attrMore.addEventListener('click', () => {
				if (attrExpanded()) attrFold();
				else { clearTimeout(attrTimer); attrTimer = undefined; attrWaiting = false; attrEsc = false; attrEl.classList.remove('trm-attr-esc'); attrSetOpen(true); }
			});
			attrEl.addEventListener('keydown', (e) => { if (e.key === 'Escape' && compact() && attrExpanded()) { e.stopPropagation(); attrFold(); } });
			attrEl.addEventListener('pointerleave', attrLeft);
			attrEl.addEventListener('pointerenter', attrAria);
			attrEl.addEventListener('focusin', attrAria);
			attrEl.addEventListener('focusout', (e) => { if (!attrEl.contains((e as FocusEvent).relatedTarget as Node | null)) attrLeft(); });
			// OpenLayers rewrites the list only when the credits change (a basemap switch, a layer toggled)
			const attrMo = new MutationObserver(attrIntro);
			attrMo.observe(attrEl.querySelector('ul')!, { childList: true });
			// the starting view: initialView over center/zoom; written back to the bindings so their defaults never move it
			const iv = initialView;
			if (iv?.center) center = [iv.center[0], iv.center[1]];
			if (iv?.zoom !== undefined) zoom = iv.zoom;
			seenC = [...center]; seenZ = zoom;
			const view = new View({ center: fromLonLat(center), zoom, minZoom, maxZoom });
			let startExtent = iv?.extent;
			const [{ defaults: defaultInteractions }, { default: MouseWheelZoom }, { platformModifierKeyOnly, focusWithTabindex }] =
				await Promise.all([import('ol/interaction/defaults.js'), import('ol/interaction/MouseWheelZoom.js'), import('ol/events/condition.js')]);
			if (dead) return;
			// #313: OpenLayers' default interactions act only on a focused map; DragPan and the rest must not, and the wheel follows `wheelZoom`
			let wheel: any;
			const map = new OLMap({
				target: el,
				view,
				interactions: defaultInteractions({ onFocusOnly: false, mouseWheelZoom: false }),
				layers: [heatLayer, geoLayer, ptLayer, markerLayer, labelGeoLayer, labelPtLayer],
				controls: [attrCtl],
				keyboardEventTarget: el
			});
			// #430: one scale line for the map's life, its units from `scaleUnits`; `false` takes it out of the controls and units put it back right after
			// the attribution, where it always sat (the same element, so the `.ol-scale-line` styles and anything an app hung on it stay). OpenLayers
			// appends an added control's element at the end of its container: it goes back after the attribution's, before any control the app added
			const scaleCtl = new ScaleLine({ units: 'metric', minWidth: 64 });
			const scaleEl: HTMLElement = (scaleCtl as any).element;
			applyScale = () => {
				const ctls = map.getControls();
				const on = ctls.getArray().includes(scaleCtl);
				if (scaleUnits === false) { if (on) map.removeControl(scaleCtl); return; }
				scaleCtl.setUnits(scaleUnits);
				if (!on) { ctls.insertAt(ctls.getArray().indexOf(attrCtl) + 1, scaleCtl); attrEl.after(scaleEl); }
			};
			applyScale();
			applyWheel = () => {
				if (wheel) map.removeInteraction(wheel);
				wheel = new MouseWheelZoom(wheelZoom === 'modifier' ? { condition: platformModifierKeyOnly } : wheelZoom === 'focus' ? { condition: focusWithTabindex } : {});
				map.addInteraction(wheel);
			};
			applyWheel();
			let hintTimer: ReturnType<typeof setTimeout> | undefined;
			const onwheel = (e: WheelEvent) => {
				if (wheelZoom !== 'modifier' || e.ctrlKey || e.metaKey) return;
				hint = true;
				clearTimeout(hintTimer);
				hintTimer = setTimeout(() => (hint = false), 1500);
			};
			el.addEventListener('wheel', onwheel, { passive: true });
			// #302: the `layers` prop's vector layers (styled by the same builder; selection, tokens and label zoom come from the Map)
			layerMgr = new LayerManager({
				map, tokens: () => T as any, labels: () => zoomOk(),
				selected: (l, f) => selLayer === l && selected !== undefined && String(f.getId()) === selected,
				// a layer went (or its features were replaced): a selection in a layer that left is cleared, anything else rechecked
				changed: () => { if (selLayer && !map.getAllLayers().includes(selLayer)) clear(); else sync!.select(); },
				compile: () => { recompile(); for (const l of [geoLayer, ptLayer, labelGeoLayer, labelPtLayer]) l.changed(); }
			});

			/**
			 * #405: px the map's top-edge chrome reaches down (`--trm-inset-top`, a non-negative length; a negative one is invalid for `height`
			 * and reads 0), read when a pan or fit happens. `insetPx` is the probe's own CSS height (the map's px, as OpenLayers' fit padding is);
			 * `insetRect` is its on-screen height (scaled by ancestor transforms), for the popup auto-pan, which works in screen space.
			 */
			const insetPx = () => (insetEl ? parseFloat(getComputedStyle(insetEl).height) || 0 : 0);
			const insetRect = () => insetEl?.getBoundingClientRect().height || 0;
			/** #405: the least height a fit keeps for the data between its padding, however large the inset: about one marker with its label. */
			const FIT_MIN = 48;
			/**
			 * #405: fit padding `[top, right, bottom, left]` with the inset added to the top, so fitted content stays below a floating bar. On a
			 * map too short for it the inset is cut down so FIT_MIN px stay between the paddings (the app's own padding is never cut).
			 */
			const padClear = (p: number[]) => {
				const h = map.getSize()?.[1] ?? el.clientHeight;
				return [p[0] + Math.min(insetPx(), Math.max(0, h - p[0] - p[2] - FIT_MIN)), p[1], p[2], p[3]];
			};
			/** #405: the view as a key, to tell whether it moved since the load-time fit. */
			const viewKey = () => `${view.getCenter()}|${view.getResolution()}|${view.getRotation()}`;
			/**
			 * #405: the load-time fit (`fitOnLoad`, else the `initialView` extent), kept so an inset that resolves after it (a Shell measuring
			 * its bar) can redo it, as long as the view is still where that fit left it (`loadKey`): a pan, zoom or `setView` ends that.
			 */
			let loadFit: (() => void) | undefined, loadKey: string | undefined;
			const fitAtLoad = (f: () => void) => {
				const before = viewKey();
				f();
				const after = viewKey();
				if (after === before) return; // nothing was fitted: no fit to redo
				loadFit = f; loadKey = after;
			};
			/**
			 * #405: the overlay's `panIntoView` (24px margin), with the map's top edge taken as `--trm-inset-top` below its real one. OpenLayers'
			 * own takes one margin for every side, so this mirrors it: pan only when the popup leaves that area, then by the overflow plus the margin.
			 * A popup taller than the room below the inset is moved up only until its top is the margin below the inset (its top stays readable).
			 */
			const panClear = (ov: any) => {
				const size = map.getSize(), e: HTMLElement | undefined = ov.getElement(), c = view.getCenter();
				if (!size || !e || !c || !ov.getPosition()) return;
				const m = el.getBoundingClientRect(), o = e.getBoundingClientRect(), M = 24;
				const l = o.left - m.left, r = m.left + size[0] - o.right, t = o.top - (m.top + insetRect()), b = m.top + size[1] - o.bottom;
				const dx = l < 0 ? l - M : r < 0 ? M - r : 0, dy = t < 0 ? t - M : b < 0 ? Math.max(0, Math.min(M - b, t - M)) : 0;
				if (!dx && !dy) return;
				const px = map.getPixelFromCoordinate(c);
				if (px) view.animate({ center: map.getCoordinateFromPixel([px[0] + dx, px[1] + dy]), duration: moveMs(250) });
			};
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
				const ext = transformExtent(startExtent, 'EPSG:4326', 'EPSG:3857');
				fitAtLoad(() => view.fit(ext, { padding: padClear(pad), maxZoom: iv!.maxZoom ?? view.getMaxZoom(), duration: 0 }));
				startExtent = undefined;
				emitView(true);
			};
			const refreshView = () => { if (mode === 'heatmap') refreshHeat(); else if (mode === 'cluster' && store.n > NATIVE_CLUSTER_MAX) refreshAgg(); };
			const heatGradient = () => {
				const s = heatmap?.gradient ?? P.sequential.slice(1);
				return [withAlpha(s[0], 0), ...s];
			};

			let clicked: { id: string; at: number[] } | undefined; // where a click landed, to anchor the popup of a shape
			// #316: the selected feature is edited in place when its layer is editable (select-edit.ts), unless a drawMode is set
			let selEdit: ReturnType<typeof createSelectEditor>;
			let selF: any;
			/** The selection's announcement, made only when it differs from the last one: a resync of the same selection (the app saved an edit) leaves what the live region said since (`Moved`, a located position) alone. */
			let selText: string | undefined;
			const say = (t: string) => { if (t !== selText) announce = selText = t; };
			/** Whether a feature of the layer `l` is edited once selected: the map's GeoJSON with `editSelected`, an app layer by its `editable`, never markers nor points. */
			const editableIn = (l: any): boolean => !drawMode && (l === geoLayer ? editSelected : l !== markerLayer && l !== ptLayer && (l.get('trussEditable') ?? editSelected)) === true;
			/** Whether the selected feature `f` is edited now. */
			const editSync = (f: any): boolean => {
				selF = f;
				const l = selLayer ?? (f && geoSrc.hasFeature(f) ? geoLayer : undefined);
				const on = !!l && editableIn(l);
				selEdit.sync(f, selLayer ? layerIdOf(selLayer) : undefined, on);
				editedKey = on ? `${selLayer ? layerIdOf(selLayer) : ''}|${f.getId()}` : undefined;
				return on;
			};
			let panKey: string | undefined; // #305: the selection whose popup was last panned into view
			/** #305/#331: pan the selection popup into view, once it has rendered, unless the selection changed, the popup is hidden or an edit drag is on. */
			const panNow = (key: string) => void tick().then(() => { if (panKey === key && !popupEl.hidden && !selEdit.dragging) panClear(overlay); });
			/**
			 * #331: the auto-pan of an editable selection waits for the pointer: until a press is released (not during it, so the feature stays
			 * under the finger that grabs it), else PAN_WAIT ms with no press. A drag in the meantime (an edit or a pan) skips it.
			 */
			const PAN_WAIT = 300;
			// the waiting pans, by popup: the selection popup's and the app popup's (`openPopup`, #337), so neither cancels the other
			const panWait = new Map<'sel' | 'app', () => void>();
			let panTimer: ReturnType<typeof setTimeout> | undefined;
			let pressing = false;
			// after the whole release (OpenLayers ends a drag in its own pointerup listener, after this one)
			const panRelease = () => { clearTimeout(panTimer); const runs = [...panWait.values()]; panWait.clear(); for (const run of runs) setTimeout(run); };
			const panSkip = (which?: 'sel' | 'app') => { if (which) panWait.delete(which); else panWait.clear(); if (!panWait.size) clearTimeout(panTimer); };
			const panDefer = (which: 'sel' | 'app', run: () => void) => { panWait.set(which, run); if (!pressing) { clearTimeout(panTimer); panTimer = setTimeout(panRelease, PAN_WAIT); } };
			const panDown = () => { pressing = true; clearTimeout(panTimer); };
			const panUp = () => { pressing = false; panRelease(); };
			el.addEventListener('pointerdown', panDown, true);
			window.addEventListener('pointerup', panUp, true);
			window.addEventListener('pointercancel', panUp, true);
			map.on('pointerdrag', () => panSkip());
			/** #331: the selection popup's offset clears a point's marker (its radius and halo, from the resolved style); 16px above anything else. */
			const POPUP_OFFSET = [0, -16];
			let selPoint: { at: number[]; offset: number[] } | undefined;
			const offsetFor = (f: any, l: any) => {
				const fn = f.getStyleFunction() ?? l.getStyleFunction();
				const r = markerReach(fn(f, view.getResolution()!)) ?? 8;
				// the card's arrow reaches 8px below it, and 4px of air
				return [0, -Math.max(16, Math.ceil(r + 12))];
			};
			/** #330: data replaced during an edit drag waits for its end (`selEdit`'s `idle`), then the latest is applied. */
			const held = { geo: false, layers: false };
			/** #330: the edited feature (`layer|id`): when a data replacement removes it, the editing ends and the selection clears. */
			let editedKey: string | undefined;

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
						// #451: OpenLayers 10.8+ sets `referrerPolicy` (older 10.x ignore the option) on each tile <img> before its src, where it wins over the page's policy
						source: t.osm ? new OSM({ attributions: t.attribution, maxZoom: t.maxZoom, referrerPolicy: t.referrerPolicy }) : new XYZ({ url: t.url, attributions: t.attribution, maxZoom: t.maxZoom, ...(t.minZoom !== undefined && { minZoom: t.minZoom }), ...(t.crossOrigin !== undefined && { crossOrigin: t.crossOrigin }), ...(t.referrerPolicy !== undefined && { referrerPolicy: t.referrerPolicy }) }),
						className: t.themed ? 'tr-basemap' : 'tr-basemap tr-basemap-plain', zIndex: 0, ...(t.opacity !== undefined && { opacity: t.opacity })
					}));
					for (const l of baseLayers) map.addLayer(l);
				},
				// #302: the `layers` prop
				layers() {
					if (selEdit.dragging) { held.layers = true; return; }
					layerMgr!.sync(layers ?? []); editSync(selF);
					// #335: an editable layer loads the interactions ahead, so the first press on one of its features can drag it
					if (layers?.some((x) => x.editable)) void loadInteractions();
				},
				markers() {
					markerSrc.clear();
					markerSrc.addFeatures(markers.filter((m) => validLonLat(m.lon, m.lat)).map((m) => {
						const f = new Feature({ geometry: new Point(fromLonLat([m.lon, m.lat])), label: m.label, kind: m.kind, colors: m.colors, radius: m.radius, stroke: m.stroke });
						f.setId(m.id);
						return f;
					}));
				},
				geo() {
					if (selEdit.dragging) { held.geo = true; return false; }
					geoSrc.clear();
					if (geojson) geoSrc.addFeatures(new GeoJSON().readFeatures(geojson, { featureProjection: 'EPSG:3857' }));
					// every feature gets a stable id so it can be selected: its GeoJSON id, properties.id, or its position
					geoSrc.getFeatures().forEach((f: any, i: number) => { const v = idOf(f.getProperties(), i); if (v !== undefined) f.setId(v); else if (f.getId() === undefined) f.setId(String(f.get('id') ?? `geo:${i}`)); });
					recompile();
					geoLayer.changed();
					return true;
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
				order() { geoLayer.setRenderOrder(orderFn(renderOrder) as any); geoLayer.changed(); },
				limits() { view.setMinZoom(minZoom); view.setMaxZoom(maxZoom); },
				attribution() {
					attrCtl.setCollapsed(wantCollapsed());
					(attrEl.querySelector('button') as HTMLButtonElement).title = L.attributions;
					attrEl.classList.toggle('trm-attr-compact', compact());
					if (compact()) attrEl.appendChild(attrMore); else attrMore.remove(); // only a compact strip has the extra button
					attrMore.setAttribute('aria-label', L.attributionsToggle); attrMore.title = L.attributionsToggle;
					if (!compact()) { attrSetOpen(false); attrEsc = false; attrEl.classList.remove('trm-attr-esc'); }
					const k = `${compact()}:${attribution?.expandFor ?? 0}`;
					if (k !== attrKey) { attrKey = k; attrIntro(); }
					attrAria();
				},
				select() {
					markerLayer.changed(); geoLayer.changed(); ptLayer.changed(); layerMgr?.redraw();
					const m = selLayer ? undefined : markers.find((x) => x.id === selected);
					const f: any = m || selected === undefined ? undefined : selLayer ? selLayer.getSource()?.getFeatureById(selected) : geoSrc.getFeatureById(selected) ?? ptSrc.getFeatureById(selected) ?? aggSrc.getFeatureById(selected);
					const g = f?.getGeometry();
					const key = m || g ? `${selLayer ? layerIdOf(selLayer) : ''}|${selected}` : undefined;
					// #330: the edited feature left with a data replacement: the editing ends and the selection clears
					if (!key && editedKey !== undefined && editedKey === `${selLayer ? layerIdOf(selLayer) : ''}|${selected}`) { editedKey = undefined; clear(); return; }
					let editing = false;
					selPoint = undefined;
					if (g) {
						const pos = clicked && clicked.id === selected ? clicked.at : g.getType() === 'Point' ? g.getCoordinates() : getCenter(g.getExtent());
						const { geometry, ...properties } = f.getProperties();
						const layer = selLayer ? layerIdOf(selLayer) : undefined;
						layerNoPopup = !!selLayer && selLayer.get('trussPopup') === false;
						fsel = { id: selected!, properties, geometryType: g.getType(), lonLat: toLonLat(pos) as [number, number], ...(layer !== undefined && { layer }) };
						// #316: an editable feature's announcement says how to edit it
						editing = editSync(f);
						say([featureTitle(properties), editing && L.editing(g.getType())].filter(Boolean).join('. '));
						overlay.setPosition(pos);
						if (g.getType() === 'Point') selPoint = { at: pos, offset: offsetFor(f, selLayer ?? (geoSrc.hasFeature(f) ? geoLayer : ptLayer)) };
					} else {
						fsel = null;
						editSync(undefined);
						say(m?.label ?? '');
						overlay.setPosition(m ? fromLonLat([m.lon, m.lat]) : undefined);
						const mf = m && markerSrc.getFeatureById(m.id);
						if (mf) selPoint = { at: fromLonLat([m!.lon, m!.lat]), offset: offsetFor(mf, markerLayer) };
					}
					overlay.setOffset(selPoint?.offset ?? POPUP_OFFSET);
					// #305: a new selection pans its popup into view, once it has rendered (not when it is hidden, nor on a resync of the same selection);
					// #331: an editable one waits for the pointer's release (panDefer)
					if (key !== panKey) {
						panKey = key;
						panSkip('sel');
						if (key && popupAutoPan) { if (editing) panDefer('sel', () => panNow(key)); else panNow(key); }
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
					view.fit(ext, { padding: padClear(pad), maxZoom: o.maxZoom ?? 12, duration: moveMs(o.duration ?? 300) });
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
					if (id === null || id === undefined) { x303?.selChange(); clicked = undefined; selLayer = undefined; selected = mine = undefined; sync!.select(); return true; }
					const l: any = layer === null ? undefined : map.getAllLayers().find((x: any) => layerIdOf(x) === layer && typeof x.getSource()?.getFeatureById === 'function');
					if (layer !== null && !l) return false;
					const k = String(id);
					if (!(l ? l.getSource().getFeatureById(k) : markerSrc.getFeatureById(k) ?? geoSrc.getFeatureById(k) ?? ptSrc.getFeatureById(k) ?? aggSrc.getFeatureById(k))) return false;
					x303?.selChange();
					clicked = panKey = undefined; selLayer = l; selected = mine = k; sync!.select();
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
			const clear = () => { x303?.selChange(); selLayer = undefined; selected = mine = undefined; sync!.select(); onselect?.(null); };
			/**
			 * Select a feature (marker, GeoJSON feature, point, or a feature of a `trussInteractive` layer `l`) as a click or the keyboard would;
			 * `at` anchors the popup for shapes. A feature without an id, or one that cannot be found again, clears the selection instead.
			 */
			const choose = (f: any, l: any, at?: number[]) => {
				const raw = f.getId();
				if (raw === undefined) { clear(); return; }
				x303?.selChange();
				selLayer = own(l) ? undefined : l;
				const id = String(raw);
				clicked = at ? { id, at } : undefined;
				selected = mine = id; panKey = undefined; // a click or key always pans its popup into view, even on the selected feature
				sync!.select();
				// #305: `lonLat` is where the click landed; from the keyboard, the marker or the feature's popup anchor
				if (l === markerLayer && sel) onselect?.({ type: 'marker', marker: sel, lonLat: at ? toLonLat(at) as [number, number] : [sel.lon, sel.lat] });
				else if (fsel) onselect?.({ type: 'feature', id: raw, properties: fsel.properties, geometryType: fsel.geometryType, lonLat: fsel.lonLat, ...(fsel.layer !== undefined && { layer: fsel.layer }) });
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
				if (key303(e)) return;
				if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); cycle(e.shiftKey ? -1 : 1); }
				else if (e.key === 'Escape') { hideTip(); if (selected !== undefined) clear(); }
			};
			el.addEventListener('keydown', onkey);
			/**
			 * #335: a primary press on a feature of an editable layer that is not the selection selects it at once, not 250ms later on
			 * `singleclick`, so a drag that starts with that same press moves it (or drags a vertex handle under it). OpenLayers dispatches a
			 * map browser event to the map's own listeners first and only then to the interactions, newest first, over a copy of the list taken
			 * after the listeners ran: the Translate and Modify attached here (synchronously, the classes being loaded) are the first to see
			 * this very pointerdown, take the press and keep DragPan from panning (a press on a vertex drags it; a "+" the reader could not
			 * see yet inserts nothing, the body under it moves). The `singleclick` of a press that selected this way is
			 * skipped (`onselect` fires once, and its lift never removes the vertex it landed on). Other presses select on `singleclick`.
			 */
			let downChose = false;
			(map as any).on('pointerdown', (e: any) => {
				downChose = false;
				const o = e.originalEvent as PointerEvent;
				if (o.isPrimary === false || o.button > 0) return;
				const hit = map.forEachFeatureAtPixel(e.pixel, (f, l) => ({ f, l }), { hitTolerance: 6, layerFilter: hittable });
				// the selection by its id, not its object: a hit test before the next render can still return a feature that new data replaced
				if (!hit || hit.f.get('_cluster') || hit.f.getId() === undefined || !editableIn(hit.l) || (String(hit.f.getId()) === selected && hit.l === (selLayer ?? geoLayer))) return;
				// the first press before the classes load selects on `singleclick`, as before
				if (!interactionsNow()) { void loadInteractions(); return; }
				choose(hit.f, hit.l, e.coordinate);
				selEdit.pressSelected();
				downChose = true;
			});
			map.on('singleclick', (e) => {
				if (downChose) { downChose = false; return; }
				if (click303(e.originalEvent, e.pixel)) return;
				const hit = map.forEachFeatureAtPixel(e.pixel, (f, l) => ({ f, l }), { hitTolerance: 6, layerFilter: hittable });
				const cl = hit?.f.get('_cluster');
				if (cl) {
					// a cluster zooms in on its members (or two levels when they all sit on one spot)
					const [x0, y0, x1, y1] = cl.bbox;
					if (x1 - x0 < 1 && y1 - y0 < 1) view.animate({ center: [x0, y0], zoom: Math.min((view.getZoom() ?? 0) + 2, view.getMaxZoom()), duration: moveMs(300) });
					else view.fit(cl.bbox, { padding: padClear([60, 60, 60, 60]), duration: moveMs(300), maxZoom: view.getMaxZoom() });
				} else if (hit) choose(hit.f, hit.l, e.coordinate);
				else clear();
			});
			map.on('pointermove', (e) => {
				if (e.dragging) { hideTip(); return; }
				const hit = map.forEachFeatureAtPixel(e.pixel, (f, l) => ({ f, l }), { hitTolerance: 6, layerFilter: hittable });
				el.style.cursor = selEdit.hover(e.pixel) ? 'move' : hit ? 'pointer' : '';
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

			// ---- #303: the app popup, drawing and editing, the locate control, the context menu
			// The app popup: its own overlay and element, styled like the selection popup, which it hides while it shows.
			const appOverlay = new Overlay({ element: appEl, positioning: 'bottom-center', offset: [0, -16], stopEvent: true });
			map.addOverlay(appOverlay);
			/** Where focus goes back to when the app popup closes (what had it when the popup opened). */
			let returnTo: HTMLElement | null = null;
			const closeApp = (restore = true) => {
				const a = app;
				if (!a) return;
				const active = document.activeElement;
				const inside = appEl.contains(active) || active === document.body;
				app = null;
				appOverlay.setPosition(undefined);
				a.onclose?.();
				if (restore && inside) (returnTo?.isConnected ? returnTo : el).focus({ preventScroll: true });
				returnTo = null;
			};
			const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
			const openApp = async (lonLat: [number, number], o: MapPopupOptions) => {
				if (!validLonLat(lonLat[0], lonLat[1])) return;
				const active = document.activeElement as HTMLElement | null;
				// a popup replacing another keeps the first one's way back
				const back = app ? returnTo : active && active !== document.body ? active : null;
				closeApp(false);
				returnTo = back;
				hideTip();
				app = o; hush = true;
				const p = fromLonLat(lonLat);
				appOverlay.setPosition(p);
				// #331: anchored on the selected point, the popup clears its marker as the selection popup does
				appOverlay.setOffset(selPoint && Math.hypot(p[0] - selPoint.at[0], p[1] - selPoint.at[1]) <= view.getResolution()! ? selPoint.offset : POPUP_OFFSET);
				await tick();
				if (app !== o) return;
				const card = appEl.querySelector<HTMLElement>('.card')!;
				// #325: `focus: false` leaves focus where it is (the popup still opens and is announced)
				if (o.focus !== false) (card.querySelector<HTMLElement>(`.body :is(${FOCUSABLE})`) ?? card).focus({ preventScroll: true });
				if (o.autoPan !== false) {
					const pan = () => { if (app === o && !selEdit.dragging) panClear(appOverlay); };
					// #337: opened while a press is held or an edit drag is on (an app answering `onselect` on the press that selects an editable
					// feature, #335), the pan waits for the release as the selection popup's does (#331); a drag in the meantime skips it
					if (pressing || selEdit.dragging) panDefer('app', pan); else pan();
				}
			};
			// Escape inside either popup closes it and gives focus back; other keys there are the popup's own (never the map's Enter or arrows)
			const popKey = (e: KeyboardEvent) => {
				if (e.key !== 'Escape') return;
				e.stopPropagation();
				if (e.currentTarget === appEl) closeApp();
				else { el.focus({ preventScroll: true }); clear(); }
			};
			appEl.addEventListener('keydown', popKey);
			popupEl.addEventListener('keydown', popKey);

			// Drawing and editing (edit.ts): ol/interaction/* load when a drawMode is first set.
			let sketchKey = '', sketchStyle: any;
			const sketch = () => {
				const k = `${T.primary}|${T.surface}`;
				if (k !== sketchKey) {
					sketchKey = k;
					sketchStyle = new Style({
						image: new CircleStyle({ radius: 6, fill: new Fill({ color: T.primary }), stroke: new Stroke({ color: T.surface, width: 2 }) }),
						stroke: new Stroke({ color: T.primary, width: 2.5, lineDash: [6, 4] }),
						fill: new Fill({ color: rgba(T.primary, 0.15) })
					});
				}
				return sketchStyle;
			};
			const gj = new GeoJSON();
			/**
			 * #432: a draw just finished on a press (a click placing a point, or the click or double-click that ends a line or polygon). OpenLayers
			 * fires `drawend` while it handles that pointerup and emulates the gesture's `click` right after, in the same task, with the press
			 * as its event; the `singleclick` 250ms later carries the same event. That event is kept, so the gesture is never taken as a
			 * selection click, whatever `drawMode` the app switched to in `ondrawend`. A draw finished without a press (Enter,
			 * `finishDrawing()`) has no click after it: the mark lapses at the end of the task.
			 */
			let finishing = false;
			const finishClicks = new WeakSet<Event>();
			const drawend = (e: MapDrawEnd) => {
				finishing = true;
				queueMicrotask(() => { finishing = false; });
				ondrawend?.(e);
				// OpenLayers adds the feature to the layer's source right after `drawend`: select it then
				if (selectDrawn) queueMicrotask(() => selectNew(e));
			};
			/** A vector layer of the map by its `id` property (`editLayer`). */
			const vectorById = (id: string) => map.getAllLayers().find((l: any) => layerIdOf(l) === id && typeof l.getSource?.()?.getFeatures === 'function');
			/** #432 `selectDrawn`: the drawn feature, if it is in its layer and has an id (the app may have dropped it, or not named it yet). */
			const selectNew = ({ olFeature: f, layer }: MapDrawEnd) => {
				// the Map went (ondrawend unmounted it)
				if (dead) return;
				const l: any = layer === undefined ? undefined : vectorById(layer);
				if (!l || !l.getSource().hasFeature(f) || f.getId() === undefined) return;
				// the app selected it itself (`api.select` in ondrawend, or in a microtask queued there before this one): not selected nor reported again
				if (selLayer === l && selected === String(f.getId())) return;
				choose(f, l);
			};
			const editor = createEditor({
				map, own: geoLayer, style: sketch,
				find: vectorById,
				toGeoJSON: (f) => gj.writeFeatureObject(f, { featureProjection: 'EPSG:3857', dataProjection: 'EPSG:4326' }) as any,
				events: () => ({ drawend, modifyend: onmodifyend, moveend: onmoveend })
			});
			let lastMode: MapDrawMode | null = null;
			selEdit = createSelectEditor({
				map, ol: { Collection, VectorLayer, VectorSource, Feature, Style, CircleStyle, RegularShape, Fill, Stroke, MultiPoint, Point },
				tokens: () => ({ primary: T.primary, surface: T.surface }),
				labels: L, toGeoJSON: (f) => gj.writeFeatureObject(f, { featureProjection: 'EPSG:3857', dataProjection: 'EPSG:4326' }) as any,
				announce: (t) => { announce = t; },
				events: () => ({ modifyend: onmodifyend, moveend: onmoveend, deleterequest: ondeleterequest }),
				// the popup follows the edited feature
				changed: (f) => {
					const g = f.getGeometry(), pos = g.getType() === 'Point' ? g.getCoordinates() : getCenter(g.getExtent());
					clicked = undefined;
					overlay.setPosition(pos);
					if (selPoint) selPoint.at = pos;
					fsel = { ...fsel!, lonLat: toLonLat(pos) as [number, number] };
				},
				// #331: no auto-pan once an edit drag starts; #330: data held back during it is applied after its end event reached the app
				dragstart: panSkip,
				idle: () => {
					if (held.geo) { held.geo = false; sync!.geo(); sync!.select(); refit(); }
					if (held.layers) { held.layers = false; sync!.layers(); refit(); }
				}
			});

			// The locate control (locate.ts): an accuracy circle and a dot in the primary colour, on a layer of its own that takes no clicks.
			let stopWatch: (() => void) | undefined;
			let locSrc: any, locLayer: any, circular: any, lastFix: MapLocation | undefined;
			/** The reader moved the map since we last centred it: `follow` pauses, and the button re-centres instead of turning off. */
			let panned = false;
			const locStyle = (f: any) => f.get('acc')
				? new Style({ fill: new Fill({ color: rgba(T.primary, 0.12) }), stroke: new Stroke({ color: rgba(T.primary, 0.5), width: 1 }) })
				: [new Style({ image: new CircleStyle({ radius: 13, fill: new Fill({ color: rgba(T.primary, 0.2) }) }) }), new Style({ image: new CircleStyle({ radius: 7, fill: new Fill({ color: T.primary }), stroke: new Stroke({ color: T.surface, width: 2.5 }) }) })];
			const centreOn = (l: MapLocation, zoomTo?: number) => view.animate({ center: fromLonLat(l.lonLat), ...(zoomTo !== undefined && { zoom: Math.max(view.getZoom()!, zoomTo) }), duration: moveMs(400) });
			const stopLocate = () => { stopWatch?.(); stopWatch = undefined; tracking = false; locSrc?.clear(); lastFix = undefined; };
			const startLocate = async () => {
				notice = undefined; tracking = true; panned = false;
				if (!locSrc) {
					circular = (await import('ol/geom/Polygon.js')).circular;
					locSrc = new VectorSource();
					map.addLayer(locLayer = new VectorLayer({ source: locSrc, style: locStyle, zIndex: 30 }));
				}
				if (!tracking) return; // turned off (or unmounted) while loading
				let first = true;
				const o = locOpts!;
				stopWatch = watchLocation(o, (l) => {
					lastFix = l;
					locSrc.clear(true);
					locSrc.addFeatures([new Feature({ geometry: circular(l.lonLat, l.accuracy, 64).transform('EPSG:4326', 'EPSG:3857'), acc: true }), new Feature(new Point(fromLonLat(l.lonLat)))]);
					if (first || (o.follow && !panned)) centreOn(l, first ? o.zoom : undefined);
					if (first) announce = L.located(l.accuracy);
					first = false;
					onlocate?.(l);
				}, (code) => {
					stopLocate();
					const message = code === 'denied' ? L.locateDenied : code === 'unsupported' ? L.locateUnsupported : L.locateUnavailable;
					notice = message;
					onlocateerror?.({ code, message });
				});
			};
			map.on('pointerdrag', () => { panned = true; });

			// The context menu (contextmenu.ts): right-click and touch long-press; the keyboard is in key303.
			let ctxWire: ReturnType<typeof wireContextMenu> | undefined;
			/** A long-press just reported itself: the click OpenLayers makes of its lift must not select or clear. */
			let pressed = false;
			const onDown = () => { pressed = false; };
			el.addEventListener('pointerdown', onDown, true);
			const infoOf = (f: any, l: any, at: number[]): MapFeatureInfo => {
				const g = f.getGeometry(), { geometry, ...properties } = f.getProperties(), layer = own(l) ? undefined : layerIdOf(l);
				return { id: String(f.getId()), properties, geometryType: g.getType(), lonLat: toLonLat(g.getType() === 'Point' ? g.getCoordinates() : at) as [number, number], ...(layer !== undefined && { layer }) };
			};
			const fireCtx = (pixel: number[], source: MapContextMenuEvent['source'], feature?: MapFeatureInfo) => {
				const r = el.getBoundingClientRect();
				const ll = toLonLat(map.getCoordinateFromPixel(pixel));
				oncontextmenu?.({ lonLat: [ll[0], ll[1]], pixel: [pixel[0], pixel[1]], x: r.left + pixel[0], y: r.top + pixel[1], ...(feature && { feature }), source });
			};
			const ctxAt = (x: number, y: number, source: 'mouse' | 'touch') => {
				const r = el.getBoundingClientRect(), px = [x - r.left, y - r.top];
				if (source === 'touch') pressed = true;
				const hit = map.forEachFeatureAtPixel(px, (f, l) => ({ f, l }), { hitTolerance: 6, layerFilter: hittable });
				fireCtx(px, source, hit && !hit.f.get('_cluster') && hit.f.getId() !== undefined ? infoOf(hit.f, hit.l, map.getCoordinateFromPixel(px)) : undefined);
			};
			/** The keyboard: at the selected feature (where its popup points), else the map centre. */
			const ctxKey = () => {
				ctxWire?.keyboard();
				const m: any = sel ? markerSrc.getFeatureById(sel.id) : undefined;
				const at = fsel ? fromLonLat(fsel.lonLat) : m ? m.getGeometry().getCoordinates() : view.getCenter()!;
				fireCtx(map.getPixelFromCoordinate(at), 'keyboard', fsel ?? (m ? infoOf(m, markerLayer, at) : undefined));
			};

			/** Keys on the focused map for #303; true when used, or when they come from inside it (a popup, an OpenLayers control), so the map's own handler skips them. */
			function key303(e: KeyboardEvent): boolean {
				const t = e.target as Node;
				if (t !== el) return true; // a key in a popup or on an OpenLayers control (the attribution button) is theirs
				if (e.key.startsWith('Arrow')) panned = true;
				if (editor.key(e, view.getCenter()!) || selEdit.key(e)) return true;
				if (oncontextmenu && (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey))) { e.preventDefault(); ctxKey(); return true; }
				return false;
			}
			/** Whether OpenLayers' click is not a selection: the lift of a long-press, the press that finished a draw, or a click that adds a vertex. */
			function click303(ev: Event, pixel: number[]): boolean {
				if (pressed) { pressed = false; return true; }
				if (finishClicks.has(ev)) return true; // #432: the press that finished a draw (before #316, so it never removes the vertex it ended on)
				if (selEdit.click(pixel)) return true; // #316: a click on a vertex of the edited feature removes it
				return editor.drawing || queuedClicks.has(ev);
			}
			// #306: a click while the first draw mode loads is a vertex, added once it is live (OpenLayers' `click` comes at once,
			// `singleclick` 250ms later, by when the mode may be live: the event tells the buffered click from a selection)
			const queuedClicks = new WeakSet<Event>();
			map.on('click', (e) => {
				if (editor.pending) { editor.queue(e.coordinate); queuedClicks.add(e.originalEvent); }
				if (finishing) { finishing = false; finishClicks.add(e.originalEvent); }
			});
			/** The theme changed: the location layer and the sketch redraw with the new tokens. */
			function restyle303() { locLayer?.changed(); editor.restyle(); selEdit.restyle(); }

			x303 = {
				open: (at, o) => void openApp(at, o),
				close: () => closeApp(),
				selChange: () => { hush = false; closeApp(); },
				finish: editor.finish, abort: editor.abort, undo: editor.undo,
				edit: () => {
					editor.set(drawMode, editLayer, snap);
					editSync(selF);
					// #306: an editLayer alone loads the interactions, so even the first drawMode switch is synchronous;
					// #335: editSelected too, so the first press on a feature can select and drag it at once
					if (editLayer !== undefined || editSelected) editor.preload();
					// announced once the effects of this change have run (a selection sync resets the live region)
					const m = drawMode;
					if (m !== lastMode && m) void tick().then(() => { if (drawMode === m) announce = L.drawing(m); });
					lastMode = m;
				},
				ctx: () => {
					if (oncontextmenu && !ctxWire) ctxWire = wireContextMenu(el, ctxAt, () => !editor.drawing);
					else if (!oncontextmenu && ctxWire) { ctxWire.dispose(); ctxWire = undefined; }
				},
				pressLocate: () => {
					if (!tracking) void startLocate();
					else if (panned && lastFix) { panned = false; centreOn(lastFix); }
					else stopLocate();
				},
				stopLocate
			};
			const dispose303 = () => {
				editor.dispose(); selEdit.dispose(); stopLocate(); ctxWire?.dispose();
				appEl.removeEventListener('keydown', popKey); popupEl.removeEventListener('keydown', popKey); el.removeEventListener('pointerdown', onDown, true);
				panSkip(); el.removeEventListener('pointerdown', panDown, true); window.removeEventListener('pointerup', panUp, true); window.removeEventListener('pointercancel', panUp, true);
			};

			// ---- follow theme (data-theme or data-truss-theme on the map or any ancestor, or the OS preference)
			const restyle = () => { sync?.style(); restyle303(); };
			const unwatch = onThemeChange(el, restyle);

			// the container may not be laid out yet (a pane that is still sizing): fit once it has a size, and keep the map measured
			let fitPending = fitOnLoad;
			/**
			 * #339: while a gesture is on (a press held on the map, an edit drag, a sketch being drawn), a change of the map's size keeps the map
			 * coordinate under the pointer where it was, so a Translate, Modify or Draw goes on in the same frame (with no gesture, OpenLayers
			 * keeps the centre). Whoever measured the map (OpenLayers' own ResizeObserver, ours below, the app's `updateSize()`), the view
			 * moves by the difference once the size changed. The pointer's last place: its client position, and its pixel in the map then.
			 */
			let last: { x: number; y: number; px: number[] } | undefined;
			const gesture = () => pressing || selEdit.dragging || editor.sketching;
			map.on('change:size', (e: any) => {
				const s0 = e.oldValue as number[] | undefined, s1 = map.getSize()!, a = gesture() ? last : undefined, r = map.getViewport()!.getBoundingClientRect();
				// the pointer's pixel in the new frame (a resize that goes on over several frames, a pane's transition, anchors each step)
				if (last) last = { ...last, px: [last.x - r.left, last.y - r.top] };
				if (!a || !s0 || !s1[0] || !s1[1]) return;
				const dx = a.px[0] - s0[0] / 2 - (a.x - r.left - s1[0] / 2), dy = a.px[1] - s0[1] / 2 - (a.y - r.top - s1[1] / 2);
				const res = view.getResolution()!, rot = view.getRotation(), c = view.getCenter()!, mx = dx * res, my = -dy * res;
				view.setCenter([c[0] + mx * Math.cos(rot) - my * Math.sin(rot), c[1] + mx * Math.sin(rot) + my * Math.cos(rot)]);
				// the pointer events that follow read the new frame (OpenLayers takes their coordinates from the last rendered one)
				map.renderSync();
			});
			/**
			 * Before OpenLayers sees a pointer event: a container that changed size since the last measure (the ResizeObserver runs after the
			 * events of a frame) is measured now, or OpenLayers would scale this event's pixel by the new size over the old one.
			 */
			const track = (e: PointerEvent) => {
				if (!gesture() && !el.contains(e.target as Node)) return;
				const s = map.getSize(), vp = map.getViewport()!;
				if (s && (vp.offsetWidth !== s[0] || vp.offsetHeight !== s[1])) map.updateSize();
				last = { x: e.clientX, y: e.clientY, px: map.getEventPixel(e) };
			};
			for (const t of ['pointerdown', 'pointermove', 'pointerup'] as const) window.addEventListener(t, track, true);
			/** A refit (`refitOnResize`) that a gesture held back: after its release. */
			let refitHeld = false;
			/** A fit to the data now, with no animation (`fitOnLoad`, `refitOnResize`). */
			const fitData = () => ctl!.fit(undefined, { duration: 0 });
			const refitAfter = () => setTimeout(() => { if (refitHeld && !gesture()) { refitHeld = false; fitData(); } });
			window.addEventListener('pointerup', refitAfter);
			const ro = new ResizeObserver(() => {
				map.updateSize();
				if (!el.clientWidth || !el.clientHeight) return;
				// 'auto' follows the map's width, but only when it crosses the breakpoint: a reader who opened the credits keeps them open
				const n = narrow();
				if (n !== wasNarrow) { wasNarrow = n; if (attribution?.collapsed === 'auto') attrCtl.setCollapsed(n); }
				applyStart();
				// #339: a refit mid-gesture would move the view under the pointer: it waits for the release
				if (refitOnResize && !fitPending && gesture()) refitHeld = true;
				else if (fitPending) { fitPending = false; fitAtLoad(fitData); }
				else if (refitOnResize) fitData();
			});
			ro.observe(el);
			/**
			 * #405: an inset that changes after load (`var(--tr-chrome-clearance)` resolving once a Shell has measured its bar) refits with
			 * `refitOnResize`, and otherwise redoes the load-time fit if the view is still where that fit left it. Nothing else moves the view.
			 */
			let lastInset = insetPx();
			const insetRo = new ResizeObserver(() => {
				const v = insetPx();
				if (v === lastInset) return;
				lastInset = v;
				if (!el.clientWidth || !el.clientHeight || fitPending) return;
				if (refitOnResize) { if (gesture()) refitHeld = true; else fitData(); }
				else if (loadFit && viewKey() === loadKey && !gesture()) { loadFit(); loadKey = viewKey(); }
				else loadFit = undefined;
			});
			insetRo.observe(insetEl);
			// the scale line stacks above the attribution, however many lines the credits wrap to (or none, when the source has none)
			const attrRo = new ResizeObserver(() => root.style.setProperty('--trm-attribution-h', `${attrEl.offsetHeight}px`));
			attrRo.observe(attrEl);

			// set before the first sync and before onready runs: bad data that throws (the map then shows `loadFailed`) or an app callback
			// that throws must not leave the observers behind (a theme change would reach an unmounted map)
			dispose = () => {
				unwatch(); layerMgr?.destroy(); el.removeEventListener('keydown', onkey); el.removeEventListener('wheel', onwheel); clearTimeout(hintTimer); ro.disconnect(); insetRo.disconnect(); for (const t of ['pointerdown', 'pointermove', 'pointerup'] as const) window.removeEventListener(t, track, true); window.removeEventListener('pointerup', refitAfter); attrRo.disconnect(); attrMo.disconnect(); clearTimeout(attrTimer); dispose303();
				map.setTarget(undefined);
			};
			sync.base(); sync.markers(); sync.order(); sync.geo(); sync.points(); sync.layers();
			applyStart();
			emitView(true); // the starting view: `bind:extent` gets it, `onviewchange` only hears of a move
			if (fitPending && el.clientWidth && el.clientHeight) { fitPending = false; fitAtLoad(fitData); }
			ready = true;
			emitView();
			x303.edit(); x303.ctx();
			onready?.({
				map, fit: ctl.fit, setView: ctl.setView, getView: ctl.getView, updateSize: ctl.updateSize, select: ctl.select,
				openPopup, closePopup, finishDrawing, abortDrawing, undoLastPoint,
				layer: (id) => layerMgr?.layer(id), reloadLayer: (id) => layerMgr?.reload(id)
			});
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
	// #330: held back (false) while an edit drag is on, then the latest data is applied when it ends
	$effect(() => { geojson; idBy; if (ready && sync?.geo()) { sync.select(); refit(); } });
	$effect(() => { points; pointsMode; clusterDistance; heatmap; clusterStyle; idBy; if (ready) { sync?.points(); refit(); } });
	$effect(() => { featureStyle; declutter; labelMinZoom; if (ready) sync?.style(); });
	$effect(() => { minZoom; maxZoom; if (ready) sync?.limits(); });
	$effect(() => { style; if (ready) sync?.style(); });
	$effect(() => { renderOrder; if (ready) sync?.order(); });
	$effect(() => { basemap; activeBasemap; if (ready) sync?.base(); });
	// #302: each layer's own fields are read here, so a change to one (even inside a `$state` list) resyncs; the sync itself is untracked
	$effect(() => {
		for (const l of layers ?? []) { l.id; l.geojson; l.source; l.loader; l.onload; l.style; l.simplestyle; l.visible; l.zIndex; l.renderOrder; l.interactive; l.popup; l.label; l.opacity; l.declutter; l.editable; }
		if (ready) untrack(() => { sync?.layers(); refit(); });
	});
	// a `selected` the consumer set (not one a click, the keyboard or `select()` set) names one of the map's own features
	$effect(() => { if (selected !== mine) selLayer = undefined; if (ready) sync?.select(); });
	$effect(() => { center; zoom; if (ready) sync?.view(); });
	$effect(() => { attribution; L.attributions; L.attributionsToggle; if (ready) sync?.attribution(); });
	// #303
	$effect(() => { drawMode; editLayer; snap; editSelected; if (ready) untrack(() => x303?.edit()); });
	$effect(() => { oncontextmenu; if (ready) untrack(() => x303?.ctx()); });
	$effect(() => { if (!locOpts && ready) untrack(() => x303?.stopLocate()); });
	/** A `selected` the consumer set closes the app popup and lets the selection popup show again (the map's own changes do this themselves). */
	let seenSel: string | undefined;
	$effect(() => { const s = selected; untrack(() => { if (s !== seenSel) { seenSel = s; if (s !== mine) x303?.selChange(); } }); });
</script>

<SsrStyle {uid} rules={{ '': `height:${cssHeight}` }} />
<div {...rest} class={['trm', { bare: variant === 'bare', drawing: sketchMode }, klass]} data-sv={uid} bind:this={root} {@attach cssvars(() => ({ 'height': cssHeight }))}>
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div class="map" bind:this={el} tabindex="0" role="application" aria-label={ariaLabel ?? (ariaLabelledby ? undefined : L.map)} aria-labelledby={ariaLabelledby} aria-describedby={ariaDescribedby}></div>
	<div class="inset" aria-hidden="true" bind:this={insetEl}></div>

	<div class={['whint', { on: hint }]} role="status"><span>{hint ? L.wheelHint(macKey() ? '⌘' : 'Ctrl') : ''}</span></div>

	<div class="popup" bind:this={popupEl} hidden={!!app || hush || (!sel && !fsel) || noPopup}>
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
	<!-- #303: the popup openPopup() opens, in the selection popup's card -->
	<div class="popup" bind:this={appEl} hidden={!app}>
		{#if app}
			<div class={['card app', { nox: app.closeButton === false }]} role="dialog" aria-label={app.label ?? L.details} tabindex="-1" {@attach cssvars(() => popupWidth(app?.maxWidth))}>
				{#if app.closeButton !== false}<button type="button" class="x" aria-label={L.close} onclick={() => x303?.close()}>×</button>{/if}
				<div class="body">
					{#if typeof app.content === 'function'}{@render app.content()}{:else}<div class="adopt" {@attach adopt(app.content)}></div>{/if}
				</div>
			</div>
		{/if}
	</div>
	<div class="tip" bind:this={tipEl} id={tipId} role="tooltip" hidden={!tip || (!featureTooltip && !tipText)}>
		{#if tip}{#if featureTooltip}{@render featureTooltip(tip)}{:else}{tipText}{/if}{/if}
	</div>
	<div class="sr" aria-live="polite">{announce}</div>

	{#if showZoom || showFit || showBasemap || locOpts || toolbar}
		<div class="controls" role="toolbar" aria-label={L.controls}>
			{#if showZoom}
				<Button variant="minimal" intent="neutral" size="sm" icon="plus" aria-label={L.zoomIn} onclick={() => ctl?.zoomBy(1)} />
				<Button variant="minimal" intent="neutral" size="sm" icon="minus" aria-label={L.zoomOut} onclick={() => ctl?.zoomBy(-1)} />
			{/if}
			{#if showFit}<Button variant="minimal" intent="neutral" size="sm" icon="expand" aria-label={L.fitToData} onclick={() => (onfit ? onfit() : ctl?.fit())} />{/if}
			{#if locOpts}<Button variant="minimal" intent="neutral" size="sm" icon="locate" aria-label={L.locate} pressed={tracking} onclick={() => x303?.pressLocate()} data-testid="trm-locate" />{/if}
			<!-- #302: the basemap switcher (a menu of checkable entries: Menu's keyboard, focus return and Escape) -->
			{#if showBasemap}<MenuButton label={L.basemap} icon="layers" iconOnly variant="minimal" intent="neutral" size="sm" items={basemapItems} />{/if}
			<!-- #378: the app's controls have a column of their own, so a wide one does not stretch the built-in buttons -->
			{#if toolbar}<div class="own">{@render toolbar()}</div>{/if}
		</div>
	{/if}
	{#if keys.sizes.length || keys.colors.length}
		<div class="legend" role="group" aria-label={L.legend}>
			{#each keys.sizes as lg, i (i)}
				<div class="lt">{lg.title}</div>
				<div class="lsz">
					{#each lg.steps as st (st.value)}
						<span class="ls"><i {@attach cssvars(() => ({ 'width': `${st.radius * 2}px` }))} {@attach cssvars(() => ({ 'height': `${st.radius * 2}px` }))}></i>{st.label}</span>
					{/each}
				</div>
			{/each}
			{#each keys.colors as lg, i (i)}
				<div class="lt">{lg.title}</div>
				{#if lg.gradient}
					<div class="lbar" {@attach cssvars(() => ({ 'background': lg.gradient! }))} role="img" aria-label={L.legendRange(lg.title, lg.labels![0], lg.labels![1])}></div>
					<div class="lends"><span>{lg.labels![0]}</span><span>{lg.labels![1]}</span></div>
				{:else}
					<ul class="lcat">{#each lg.categories! as c, n (n)}<li><i {@attach cssvars(() => ({ 'background': c.color }))}></i><span>{c.label}</span></li>{/each}</ul>
				{/if}
			{/each}
		</div>
	{/if}
	{#if notice}
		<div class="notice" role="alert">{notice}<button type="button" class="x" aria-label={L.close} onclick={() => (notice = undefined)}>×</button></div>
	{/if}
	{#if failed}<div class="err" role="alert">{L.loadFailed(failed)}</div>{/if}
</div>

<style>
	.trm { position: relative; overflow: hidden; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); background: var(--tr-surface-container); }
	.trm.bare { border: 0; border-radius: 0; }
	.map { position: absolute; inset: 0; outline: none; }
	/* #405: as tall as --trm-inset-top, so popup auto-pan and fit read it in px however it is written */
	.inset { position: absolute; top: 0; left: 0; width: 0; height: var(--trm-inset-top, 0px); visibility: hidden; pointer-events: none; }
	.whint { position: absolute; inset: 0; z-index: 5; display: flex; align-items: center; justify-content: center; background: var(--tr-scrim); color: var(--tr-on-surface); pointer-events: none; opacity: 0; transition: opacity 200ms ease; }
	.whint.on { opacity: 1; }
	.whint span:not(:empty) { padding: 8px 14px; border-radius: var(--tr-radius-md); background: var(--tr-surface-container-highest); border: 1px solid var(--tr-outline-variant); font: var(--tr-text-md) var(--tr-font-sans); }
	@media (prefers-reduced-motion: reduce) { .whint { transition: none; } }
	.map:focus-visible { box-shadow: inset 0 0 0 2px var(--tr-primary); }
	/* the buttons sit at least 24px apart centre to centre (WCAG 2.5.8 spacing): 2px apart, 4px once compact makes them 20px (#292) */
	/* #403: --trm-inset-top (on the map or an ancestor) moves what hangs from the top edge down, clear of an app bar floating over the map */
	.controls { position: absolute; z-index: 3; left: 8px; top: calc(8px + var(--trm-inset-top, 0px)); display: flex; flex-direction: column; gap: max(2px, calc(24px - var(--tr-control-h-sm))); padding: 2px; background: var(--tr-surface-container-highest); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); box-shadow: var(--tr-elevation-2); }
	/* #378: the built-in buttons keep their size at the start edge; the app's own controls line up among themselves */
	.controls { align-items: flex-start; }
	.own { align-self: stretch; display: flex; flex-direction: column; gap: inherit; }
	.own:empty { display: none; } /* a snippet that renders nothing right now leaves no gap */
	.popup[hidden] { display: none; }
	.card { position: relative; min-width: 160px; max-width: var(--trm-popup-max-width, 260px); padding: 10px 28px 10px 12px; background: var(--tr-surface-container-low); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); box-shadow: var(--tr-elevation-3); color: var(--tr-on-surface); font: var(--tr-text-md) var(--tr-font-sans); cursor: default; }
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
	.lcat span { min-width: 0; overflow-wrap: anywhere; }
	.lcat i { flex: none; display: block; width: 10px; height: 10px; border-radius: 50%; }
	/* #303: the app popup (a dialog that takes focus itself when its content has nothing focusable), the keyboard crosshair while drawing, the locate notice */
	.card.app { outline: none; }
	.card.app.nox { padding-right: 12px; }
	.adopt { display: contents; }
	.trm.drawing .map:focus-visible::after { content: ''; position: absolute; left: 50%; top: 50%; width: 21px; height: 21px; margin: -10px 0 0 -10px; pointer-events: none; background: linear-gradient(var(--tr-primary), var(--tr-primary)) center / 2px 100% no-repeat, linear-gradient(var(--tr-primary), var(--tr-primary)) center / 100% 2px no-repeat; }
	.notice { position: absolute; z-index: 4; top: calc(8px + var(--trm-inset-top, 0px)); left: 50%; transform: translateX(-50%); width: max-content; max-width: calc(100% - 112px); padding: 8px 32px 8px 12px; background: var(--tr-surface-container-highest); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); box-shadow: var(--tr-elevation-2); color: var(--tr-on-surface); font: var(--tr-text-sm) var(--tr-font-sans); }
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
	:global(.trm .ol-attribution.ol-control li:not(:last-child)::after) { content: ' | '; white-space: pre; }
	:global(.trm .ol-attribution.ol-control a) { color: var(--tr-primary-text, var(--tr-primary)); text-decoration: underline; }
	:global(.trm .ol-attribution.ol-control button) { background: none; color: var(--tr-on-surface-variant); }
	:global(.trm .ol-attribution.ol-control button:hover) { background: var(--tr-surface-container-high); color: var(--tr-on-surface); outline: none; }
	:global(.trm .ol-attribution.ol-control button:focus) { outline: none; }
	:global(.trm .ol-attribution.ol-control button:focus-visible) { box-shadow: var(--tr-focus-ring); }
	/*
	 * #328 compact attribution (`attribution.mode: 'compact'`): while expanded, a one-line strip; the first credit is `flex: none` (always in
	 * full, as Esri's terms ask), the others truncate. Expanded (hover, focus inside, a tap, the `expandFor` window): the full wrapping list.
	 * OpenLayers' own button is hidden while the strip is shown (the strip has its own, which folds and expands it) and comes back collapsed.
	 */
	:global(.trm .ol-attribution.ol-control:not(.trm-attr-compact) > .trm-attr-more), :global(.trm .ol-attribution.ol-control.ol-collapsed > .trm-attr-more) { display: none; }
	:global(.trm .ol-attribution.ol-control > .trm-attr-more) { order: -1; flex: none; font: inherit; line-height: 1; cursor: pointer; border-radius: var(--tr-radius-pill); }
	:global(.trm .ol-attribution.ol-control.trm-attr-compact:not(.ol-collapsed) > button:not(.trm-attr-more)) { display: none; }
	:global(.trm .ol-attribution.ol-control.trm-attr-compact) { max-width: min(420px, 55%); }
	:global(.trm .ol-attribution.ol-control.trm-attr-compact:not(.ol-collapsed) ul) { display: flex; flex-wrap: nowrap; min-width: 0; overflow: hidden; white-space: nowrap; font-size: var(--tr-text-xs); line-height: 1.4; }
	:global(.trm .ol-attribution.ol-control.trm-attr-compact:not(.ol-collapsed) li) { display: block; flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
	:global(.trm .ol-attribution.ol-control.trm-attr-compact:not(.ol-collapsed) li:first-child) { flex: none; overflow: visible; }
	:global(.trm .ol-attribution.ol-control.trm-attr-compact:not(.ol-collapsed):is(.trm-attr-open, :focus-within:not(.trm-attr-esc))) { max-width: 70%; }
	:global(.trm .ol-attribution.ol-control.trm-attr-compact:not(.ol-collapsed):is(.trm-attr-open, :focus-within:not(.trm-attr-esc)) ul) { flex-wrap: wrap; white-space: normal; }
	:global(.trm .ol-attribution.ol-control.trm-attr-compact:not(.ol-collapsed):is(.trm-attr-open, :focus-within:not(.trm-attr-esc)) li) { flex: 0 1 auto; overflow: visible; text-overflow: clip; }
	@media (hover: hover) {
		:global(.trm .ol-attribution.ol-control.trm-attr-compact:not(.ol-collapsed):hover:not(.trm-attr-esc)) { max-width: 70%; }
		:global(.trm .ol-attribution.ol-control.trm-attr-compact:not(.ol-collapsed):hover:not(.trm-attr-esc) ul) { flex-wrap: wrap; white-space: normal; }
		:global(.trm .ol-attribution.ol-control.trm-attr-compact:not(.ol-collapsed):hover:not(.trm-attr-esc) li) { flex: 0 1 auto; overflow: visible; text-overflow: clip; }
	}
	@media (prefers-reduced-motion: no-preference) {
		:global(.trm .ol-attribution.ol-control.trm-attr-compact) { transition: max-width 400ms ease; }
	}
	/* above the attribution's measured height (--trm-attribution-h, set from a ResizeObserver), never lower than the classic 36px */
	:global(.trm .ol-scale-line) { left: auto; right: 8px; bottom: max(36px, calc(var(--trm-attribution-h, 0px) + 14px)); background: var(--tr-surface-container-highest); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-pill); padding: 2px 8px; }
	:global(.trm .ol-scale-line-inner) { border-color: var(--tr-on-surface-variant); color: var(--tr-on-surface-variant); font: var(--tr-text-xs) var(--tr-font-sans); }
</style>
