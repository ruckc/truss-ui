# @ruckc/truss-ol

An [OpenLayers](https://openlayers.org) map for Svelte 5, styled by the [Truss UI](https://truss.ruck.io) design tokens: markers, GeoJSON, data-driven styling, clusters and heatmaps for large point sets, popups, selection and imperative view control. Colours follow the light/dark theme.

Docs: <https://truss.ruck.io/docs/packages>

## Install

```sh
npm install @ruckc/truss-ol @ruckc/truss-ui ol
```

`svelte` (^5.20), `@ruckc/truss-ui` and `ol` (^10) are peer dependencies. OpenLayers is loaded lazily in the browser. For the exact chart palettes used by `style` colour scales, import the charts stylesheet once (`import '@ruckc/truss-chart/charts.css'`); without it built-in light values are used.

## Usage

```svelte
<script lang="ts">
	import { Map } from '@ruckc/truss-ol';
	let selected = $state<string>();
	const quakes = $state.raw([{ lon: -122.4, lat: 37.8, mag: 4.1, depth: 8 } /* , ... */]);
</script>

<!-- a few markers and GeoJSON -->
<Map {markers} {geojson} basemap="osm" bind:selected height={420} />

<!-- a million points: clusters, size by magnitude, colour by depth -->
<Map points={quakes} pointsMode="cluster" legend
     style={{ size: { by: 'mag', range: [2, 18] }, color: { by: 'depth', scale: 'sequential' } }} />

<!-- clusters sized by count and coloured by their strongest quake, with a legend -->
<Map points={quakes} pointsMode="cluster" legend
     clusterStyle={{ size: { by: 'count' }, color: { by: { agg: 'max', prop: 'mag' }, title: 'Peak magnitude', format: (v) => `M${v.toFixed(1)}` } }} />

<!-- labels that never overlap, a hover tooltip and stable ids -->
<Map points={quakes} declutter labelMinZoom={4} idBy="code"
     featureStyle={(p) => (p.mag >= 6 ? { label: `M${p.mag}` } : undefined)}
     tooltip={(f) => `${f.properties.place} · M${f.properties.mag}`} />

<!-- density heatmap weighted by magnitude, with a legend -->
<Map points={quakes} pointsMode="heatmap" legend heatmap={{ weightBy: 'mag', radius: 8, blur: 12, title: 'Energy' }} />
```

## Props

| Prop | Purpose |
| --- | --- |
| `center` (bindable), `zoom` (bindable), `minZoom`, `maxZoom` | The view. `center` is `[lon, lat]`; zoom limits default to 1 and 19. |
| `basemap` | `'osm'`, `'none'` (themed graticule, works offline), `{ url, attribution?, maxZoom? }` or `{ osm: true, attribution?, maxZoom? }`. |
| `markers` | `{ id, lon, lat, label?, description?, kind?, colors?, radius?, stroke? }[]`. Invalid coordinates are skipped. |
| `geojson` | A GeoJSON Feature or FeatureCollection. |
| `points` | A large point set: `{ lon, lat, ...properties }[]` or a GeoJSON FeatureCollection of points. |
| `pointsMode` | `'auto'` (points up to 2,000, clusters beyond), `'points'`, `'cluster'`, `'heatmap'`. |
| `clusterDistance`, `heatmap` | Cluster cell size in px; heatmap `radius`, `blur`, `weightBy`, `gradient`, `title`. |
| `style`, `clusterStyle`, `legend` | Data-driven size and colour from feature properties (spec or function); clusters size and colour from aggregates (`by: 'count'` or `{ agg: 'sum' \| 'mean' \| 'min' \| 'max', prop }`). Every spec takes `title` and `format` for the legend; `legend` draws the key, including a heatmap ramp. |
| `declutter`, `labelMinZoom` | Labels on their own decluttered layer (the points always show); labels only from a zoom level. |
| `tooltip`, `featureTooltip` | Hover tooltip for points and features: `true` (the name), a `(feature) => string` formatter, or a snippet. A `role="tooltip"` the map points `aria-describedby` at; `Escape` hides it. |
| `idBy` | Stable ids for points and GeoJSON features: a property name or `(properties, index) => id`, instead of `pt:n` / `geo:n`. |
| `featureStyle` | Per-feature styling by function (`fill`, `opacity`, `stroke`, `strokeWidth`, `radius`, `label`, `colors`). Features may also carry `style` / simplestyle properties. `colors: string[]` draws a pie marker, see below. |
| `onviewchange`, `extent` (bindable) | `onviewchange({ center, zoom, extent })` fires on `moveend`, including a load-time fit that moved the view, but never for the starting view (`center`/`zoom`, `initialView`); `extent` is `[west, south, east, north]`. `bind:extent` is a read-only output that holds the starting view too. Neither fires when the view did not change, so applying `center`/`zoom` does not loop. |
| `initialView` | Where the map starts, applied before anything is reported: `{ center: [lon, lat], zoom }` or `{ extent: [west, south, east, north], padding?, maxZoom? }` (fitted once the container has a size). Wins over `center`/`zoom`; `fitOnLoad` wins over it when there is data. Read once, on mount. |
| `controls`, `fitTarget`, `onfit` | `controls={{ zoom: false }}` / `{{ fit: false }}` hide built-in buttons (both show by default; the `toolbar` snippet always shows); `{{ locate: true }}` adds "Show my location". `fitTarget` (anything `fit()` takes, or a function returning it) is "the data" for the fit button, `fitOnLoad`, `fitOnDataChange`, `refitOnResize` and `fit()`; by default the markers, GeoJSON, points and `trussInteractive` layers. `onfit` replaces what the fit button does. |
| `attribution` | `{ collapsed: false }` (default, expanded), `true`, or `'auto'`: collapsed while the map is narrower than 640px (the map's width, not the viewport's; a reader's own open/close stands until the map crosses 640px). The scale line always stacks above the attribution's measured height. |
| `variant` | `'bare'`: no border, no radius, and the full height of its container unless `height` is set (an edge-to-edge map). |
| `selected` (bindable), `onselect` | Selection of a marker, GeoJSON feature or point (or a feature of a `trussInteractive` layer, see below), by click or keyboard. `onselect` and `featurePopup` receive the `geometryType` (`Point`, `Polygon`, ...). |
| `popup`, `featurePopup`, `toolbar` | Snippets: marker popup body, feature popup body, extra toolbar controls. |
| `drawMode`, `editLayer`, `snap`, `ondrawend`, `onmodifyend`, `onmoveend` | Draw a point, line or polygon, drag vertices (`'modify'`) or whole features (`'move'`) on an app layer (by its `id` property) or the map's GeoJSON. See below. |
| `onlocate`, `onlocateerror` | The `controls.locate` button's positions and errors. |
| `oncontextmenu` | Right-click, touch long-press, ContextMenu key / Shift+F10: `{ lonLat, pixel, x, y, feature?, source }`. |
| `fitOnLoad`, `fitOnDataChange`, `refitOnResize` | When the view fits the data. `center` and `zoom` are applied only when you change them, so their defaults never undo a fit. |
| `height`, `onready` | Map height: px or any CSS length (`'100%'`, `'calc(100dvh - 56px)'`), server-rendered as a nonced rule (no `style` attribute); `onready(api)` receives `{ map, fit, setView, getView, updateSize, select, openPopup, closePopup, finishDrawing, abortDrawing, undoLastPoint }`. |

Methods (via `bind:this`): `fit(target?, { padding, duration, maxZoom })`, `setView({ center, zoom, duration })`, `getView()`, `updateSize()`, `select(layer, id)`, `openPopup(lonLat, options)`, `closePopup()`, `finishDrawing()`, `abortDrawing()`, `undoLastPoint()`.

### Your own layers

Layers your app adds through `onready(api) → api.map` are left alone: clicks, the pointer cursor, the tooltip and keyboard selection only see the
map's own markers, GeoJSON features and points. A vector layer takes part when it opts in with the `trussInteractive: true` property; its `id`
property names it in `onselect`, in `featurePopup`'s `feature.layer`, and in `select()`. Its features need ids (`feature.setId`).

```ts
const roads = new VectorLayer({ source, properties: { id: 'roads', trussInteractive: true } });
api.map.addLayer(roads);
// onselect: { type: 'feature', id: 'r1', properties, geometryType: 'LineString', layer: 'roads' }
api.select('roads', 'r1');   // select from code (any vector layer with that id); no onselect, like setting `selected`
api.select(null, 'm1');      // one of the map's own features
api.select(null, null);      // clear
```

### An app map, edge to edge

```svelte
<Map variant="bare" basemap={{ url, attribution }} fitOnLoad={false}
     initialView={savedView() ?? { extent: [-125, 24, -66, 50] }}
     controls={{ fit: true }} onfit={fitVisibleLayers}
     attribution={{ collapsed: 'auto' }}
     onviewchange={(v) => localStorage.setItem('view', JSON.stringify(v))} {onready} />
```

`onviewchange` only reports moves, so saving every change never overwrites the saved view with the default one.

### Your own popup, drawing, my location and a context menu (#303)

```svelte
<script lang="ts">
	import { Map, type MapApi, type MapDrawMode } from '@ruckc/truss-ol';
	let api: MapApi;
	let mode = $state<MapDrawMode | null>(null);
</script>

{#snippet place()}<PlaceCard feature={hit} />{/snippet}

<Map onready={(a) => (api = a)}
     drawMode={mode} editLayer="places" ondrawend={saveNew} onmodifyend={saveEdits} onmoveend={saveEdits}
     controls={{ locate: { follow: true } }} onlocateerror={(e) => console.warn(e.code)}
     oncontextmenu={(e) => menu.open(e.x, e.y)} />

<!-- anywhere: api.openPopup(lonLat, { content: place, label: hit.name, onclose }) / api.closePopup() -->
```

- **Popup:** `openPopup(lonLat, { content: Snippet | HTMLElement, autoPan?, closeButton?, label?, onclose? })` and `closePopup()` (on the api and the component) use the selection popup's card and arrow. One popup at a time: it replaces the selection popup until the selection changes. A `role="dialog"`; focus moves in (first control, else the card) and back on close; `Escape`, the × button, a click on the map, a new selection or another `openPopup` close it.
- **Draw and edit:** `drawMode` `'Point' | 'LineString' | 'Polygon' | 'modify' | 'move' | null` on `editLayer` (the `id` property of a vector layer you added; drawn features go into its source) or the map's own `geojson` (drawn features are only reported). `ondrawend({ feature, olFeature, layer })`, `onmodifyend` / `onmoveend({ features: [{ id, feature, olFeature }], layer })`, with GeoJSON in lon/lat. `snap` (default true), a sketch in the primary colour, clicks do not select while drawing. Keyboard on the focused map: Space adds a vertex at the centre, Enter finishes (or places a point), Backspace undoes, Escape cancels; `finishDrawing()`, `abortDrawing()`, `undoLastPoint()` on the api. The interactions load on first use.
- **Locate:** `controls={{ locate: true }}` or `{ follow, zoom, enableHighAccuracy, timeout, maximumAge }` adds a "Show my location" button: an accuracy circle and a dot in the primary colour, `onlocate({ lonLat, accuracy, heading, speed, timestamp })` on every update, an `onlocateerror({ code: 'denied' | 'unavailable' | 'timeout' | 'unsupported', message })` plus a `role="alert"` notice. `follow` keeps the view on the position until the reader pans; the next press re-centres, a press while centred stops.
- **Context menu:** `oncontextmenu({ lonLat, pixel, x, y, feature?, source })` on right-click, touch long-press, and the ContextMenu key or Shift+F10 on the focused map (at the selected feature, else the centre). It only reports where; open truss-ui's `ContextMenu` with `open(x, y)` (#304).

All new texts are `MapLabels` keys: `details`, `locate`, `located`, `locateDenied`, `locateUnavailable`, `locateUnsupported`, `drawing`.

### Pie markers

`featureStyle` may return `{ colors, radius?, stroke?: { color, width } }` for a point. One colour is a filled circle; two to six are equal slices from 12 o'clock, clockwise (more than six are ignored); colours are any CSS colours, so hex strings from your data work. The outline defaults to black, 1px. Icons are drawn once to a canvas and cached by colours, radius and outline. A selected pie keeps its slices and gains a ring. `markers` accept `colors`, `radius` and `stroke` directly.

Supported: `geojson` points, `markers`, `points` in `'points'` mode, and the single points in `'cluster'` mode (OpenLayers clustering and the viewport grid above 20,000 points). Not applicable: clusters, which keep their count styling (`clusterStyle`), and the heatmap. Pies are bitmap icons, so favour clusters for very large sets.

```svelte
<Map {points} pointsMode="points" idBy="code" featureStyle={(p) => ({ colors: p.status.map((s) => COLORS[s]), radius: 9 })} />
```

### Basemap and selection

`basemap={{ url: 'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}' }}` creates an XYZ source with that template. Changing `basemap` at runtime swaps only the tile layer: the map instance and the view are kept. A click on empty map clears the selection and calls `onselect(null)`.

### Large point sets

Points are held in typed arrays rather than OpenLayers features, so 10^6 points mount in about a second and re-cluster in tens of milliseconds while panning. Up to 20,000 points are clustered by OpenLayers' `Cluster` source; larger sets use an equivalent grid pass. `'points'` mode draws at most 100,000 points individually. Pass a plain array or `$state.raw`, not a deep `$state` proxy.

Standalone `ZoomControl`, `Compass`, `ScaleBar` and `Attribution` components are also exported for an `ol/Map` you own.

## License

MIT
