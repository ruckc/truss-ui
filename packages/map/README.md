# @ruckc/truss-ol

An [OpenLayers](https://openlayers.org) map for Svelte 5, styled by the [Truss UI](https://truss.ruck.io) design tokens: markers, GeoJSON, data-driven styling, clusters and heatmaps for large point sets, popups, selection and imperative view control. Colours follow the light/dark theme.

Docs: <https://truss.ruck.io/docs/packages>

## Install

```sh
npm install @ruckc/truss-ol @ruckc/truss-ui ol
```

`svelte` (^5.63), `@ruckc/truss-ui` and `ol` (^10) are peer dependencies. OpenLayers is loaded lazily in the browser. For the exact chart palettes used by `style` colour scales, import the charts stylesheet once (`import '@ruckc/truss-chart/charts.css'`); without it built-in light values are used.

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
| `basemap` | `'osm'`, `'none'` (themed graticule, works offline), `{ url, attribution?, maxZoom?, minZoom?, crossOrigin?, opacity?, themed? }`, `{ osm: true, attribution?, maxZoom?, opacity?, themed? }`, or a stack `{ layers: [...], themed? }` drawn bottom to top. See [Basemaps](#basemaps). |
| `basemaps`, `basemapId` (bindable), `onbasemapchange` | A list of `{ id, label?, ...basemap }` (`{ none: true }` for the graticule) with a switcher in the toolbar; wins over `basemap`. |
| `layers` | Data layers, each a managed vector layer: `{ id, geojson \| source \| loader, style?, simplestyle?, visible?, zIndex?, interactive?, label?, opacity?, declutter?, editable?, onload? }[]`. See [Layers](#layers). |
| `markers` | `{ id, lon, lat, label?, description?, kind?, colors?, radius?, stroke? }[]`. Invalid coordinates are skipped. |
| `geojson` | A GeoJSON Feature or FeatureCollection. |
| `points` | A large point set: `{ lon, lat, ...properties }[]` or a GeoJSON FeatureCollection of points. |
| `pointsMode` | `'auto'` (points up to 2,000, clusters beyond), `'points'`, `'cluster'`, `'heatmap'`. |
| `clusterDistance`, `heatmap` | Cluster cell size in px; heatmap `radius`, `blur`, `weightBy`, `gradient`, `title`. |
| `style`, `clusterStyle`, `legend` | Data-driven size and colour from feature properties (spec or function); clusters size and colour from aggregates (`by: 'count'` or `{ agg: 'sum' \| 'mean' \| 'min' \| 'max', prop }`). Every spec takes `title` and `format` for the legend, a categorical `color` also `labels` (a map or function from value to name); `legend` draws the key, including a heatmap ramp and the data-driven [layers](#layers). |
| `declutter`, `labelMinZoom` | Labels on their own decluttered layer (the points always show); labels only from a zoom level. |
| `tooltip`, `featureTooltip` | Hover tooltip for points and features: `true` (the name), a `(feature) => string` formatter, or a snippet. A `role="tooltip"` the map points `aria-describedby` at; `Escape` hides it. |
| `idBy` | Stable ids for points and GeoJSON features: a property name or `(properties, index) => id`, instead of `pt:n` / `geo:n`. |
| `featureStyle` | Per-feature styling by function (`fill`, `opacity`, `stroke`, `strokeWidth`, `radius`, `label`, `colors`, `zIndex`). Features may also carry `style` / simplestyle properties. `colors: string[]` draws a pie marker, see below. |
| `onviewchange`, `extent` (bindable) | `onviewchange({ center, zoom, extent })` fires on `moveend`, including a load-time fit that moved the view, but never for the starting view (`center`/`zoom`, `initialView`); `extent` is `[west, south, east, north]`. `bind:extent` is a read-only output that holds the starting view too. Neither fires when the view did not change, so applying `center`/`zoom` does not loop. |
| `renderOrder` | The order the `geojson` features are drawn and clicked in: `'area'` (large polygons below small ones) or `(a, b) => number` over two features' properties. `FeatureStyle.zIndex` wins over it; `layers` entries have their own. See [Stacking](#stacking). |
| `initialView` | Where the map starts, applied before anything is reported: `{ center: [lon, lat], zoom }` or `{ extent: [west, south, east, north], padding?, maxZoom? }` (fitted once the container has a size; `--trm-inset-top` is added to the top `padding`). Wins over `center`/`zoom`; `fitOnLoad` wins over it when there is data. Read once, on mount. |
| `controls`, `fitTarget`, `onfit` | `controls={{ zoom: false }}` / `{{ fit: false }}` hide built-in buttons (both show by default; the `toolbar` snippet always shows); `{{ locate: true }}` adds "Show my location". `fitTarget` (anything `fit()` takes, or a function returning it) is "the data" for the fit button, `fitOnLoad`, `fitOnDataChange`, `refitOnResize` and `fit()`; by default the markers, GeoJSON, points and `trussInteractive` layers. `onfit` replaces what the fit button does. |
| `controls`, `fitTarget`, `onfit` | `controls={{ zoom: false }}` / `{{ fit: false }}` / `{{ basemap: false }}` hide built-in buttons (all show by default, the basemap switcher once `basemaps` lists two or more; the `toolbar` snippet always shows). `fitTarget` (anything `fit()` takes, or a function returning it) is "the data" for the fit button, `fitOnLoad`, `fitOnDataChange`, `refitOnResize` and `fit()`; by default the markers, GeoJSON, points and `trussInteractive` layers. `onfit` replaces what the fit button does. |
| `attribution` | `{ collapsed: false }` (default, expanded), `true`, or `'auto'`: collapsed while the map is narrower than 640px (the map's width, not the viewport's; a reader's own open/close stands until the map crosses 640px). The scale line always stacks above the attribution's measured height. `{ mode: 'compact', expandFor? }` turns the expanded credits into a one-line strip, see [Compact attribution](#compact-attribution). |
| `scaleUnits` | The scale line's units: `'metric'` (default), `'imperial'` (ft, mi), `'us'` (US survey ft, mi) or `'nautical'` (NM), the `ScaleLineUnits` type; `false` hides it. Applied live; switching back from `false` puts the same control back right after the attribution, in OpenLayers' control list and in the DOM (ahead of any control your app added). (`ScaleBar`'s own `units` stay `ScaleUnit`, `'metric' \| 'imperial'`.) |
| `variant` | `'bare'`: no border, no radius, and the full height of its container unless `height` is set (an edge-to-edge map). |
| `selected` (bindable), `onselect` | Selection of a marker, GeoJSON feature or point (or a feature of a `trussInteractive` layer, see below), by click or keyboard. `onselect` and `featurePopup` receive the `geometryType` (`Point`, `Polygon`, ...); `onselect` also gets `lonLat`, where the click landed (from the keyboard: the marker, or the feature's popup anchor). |
| `popup`, `featurePopup`, `toolbar` | Snippets: marker popup body, feature popup body, extra toolbar controls (below the built-in buttons, which keep their size next to a wider one). `featurePopup={false}` turns the built-in feature popup off (see [Your own popup](#your-own-popup-for-a-selection)). |
| `popupAutoPan` | Pan the map so the selection popup shows whole when a marker or feature is selected. Default true. |
| `wheelZoom` | When the mouse wheel zooms: `'always'` (default, on hover, no click first), `'focus'` (only once the map has focus) or `'modifier'` (Ctrl, or ⌘ on a Mac, + wheel; a plain wheel scrolls the page and shows a brief hint, the `wheelHint` label). Dragging pans in every mode. |
| `drawMode`, `editLayer`, `snap`, `ondrawend`, `selectDrawn`, `onmodifyend`, `onmoveend` | Draw a point, line or polygon, drag vertices (`'modify'`) or whole features (`'move'`) on an app layer (by its `id` property) or the map's GeoJSON. `selectDrawn` selects a newly drawn feature (given an id in `ondrawend`) and reports it through `onselect`. See below. |
| `editSelected`, `ondeleterequest` | Edit the selected feature in place, with no mode to pick: drag a point; drag a line's or polygon's vertex handles, its "+" midpoint handles (insert a vertex) or its body; click a vertex to remove it. `editable` on a `layers` entry opts that layer in or out. See [Edit the selected feature](#edit-the-selected-feature). |
| `onlocate`, `onlocateerror` | The `controls.locate` button's positions and errors. |
| `oncontextmenu` | Right-click, touch long-press, ContextMenu key / Shift+F10: `{ lonLat, pixel, x, y, feature?, source }`. |
| `fitOnLoad`, `fitOnDataChange`, `refitOnResize` | When the view fits the data. `center` and `zoom` are applied only when you change them, so their defaults never undo a fit. A resize during a press or an edit refits once the pointer is released. |
| `height`, `onready` | Map height: px or any CSS length (`'100%'`, `'calc(100dvh - 56px)'`), server-rendered as a nonced rule (no `style` attribute); `onready(api)` receives `{ map, fit, setView, getView, updateSize, select, openPopup, closePopup, finishDrawing, abortDrawing, undoLastPoint }`. |

Methods (via `bind:this`): `fit(target?, { padding, duration, maxZoom })` (`--trm-inset-top` is added to the top `padding`), `setView({ center, zoom, duration })`, `getView()`, `updateSize()`, `select(layer, id)`, `openPopup(lonLat, options)`, `closePopup()`, `finishDrawing()`, `abortDrawing()`, `undoLastPoint()`.
| `height`, `onready` | Map height: px or any CSS length (`'100%'`, `'calc(100dvh - 56px)'`), server-rendered as a nonced rule (no `style` attribute); `onready(api)` receives `{ map, fit, setView, getView, updateSize, select, layer, reloadLayer }`. |

Methods (via `bind:this`): `fit(target?, { padding, duration, maxZoom })` (`--trm-inset-top` is added to the top `padding`), `setView({ center, zoom, duration })`, `getView()`, `updateSize()`, `select(layer, id)`, `layer(id)` (the OpenLayers layer of a `layers` entry), `reloadLayer(id)`.

### Layers

Each `layers` entry is an OpenLayers vector layer the Map creates and keeps in step with the list, matched by `id`: only what changed is applied, so an unchanged layer (and its features) is never rebuilt. Features come from `geojson` (lon/lat, replaced when you pass a new object), your own `source` (EPSG:3857; never cleared), or a bbox `loader`. Feature ids are the GeoJSON `id`, else `properties.id`, else the index.

- **Style:** `style` is a `FeatureStyle` for every feature or `(properties, { id, type }) => FeatureStyle`. A feature's own `style` object and simplestyle properties win over it (`simplestyle: false` turns that off); whatever neither sets takes the theme tokens.
- **Size and colour from data:** the `style` object also takes the Map `style` prop's `size` and `color`, next to the `FeatureStyle` fields: `{ color: { by: 'kind' }, strokeWidth: 1 }`. The Map's `legend` lists every visible layer's keys; `legend: true` or `false` on an entry opts it in or out. Layers with the same spec (and the Map's own `style`) share one scale and one legend entry, so data split over several layers keeps one colour per value. A `loader` layer needs a `domain` or `categories`, or its scale follows what is loaded.
- **Order and visibility:** `zIndex` defaults to `30 + index` (above the built-in GeoJSON, points and markers; later entries on top); `visible`, `opacity`, `declutter` (read when the layer is created) and `label` (kept as the OpenLayers layer's `label` property, for your layer list).
- **Selection:** layers are `interactive` by default: click, hover, Enter/Shift+Enter, `onselect` (`layer: id`), `select(id, featureId)`, the popup and the default fit all include them. `interactive: false` leaves a layer out of hit testing (the fit still covers it while visible). `popup: false` keeps the layer selectable but shows no built-in popup for its features.
- **Loader:** `loader({ bbox, zoom, signal })` is called after the map moves (debounced 250ms) with the view padded by a quarter, unless the last answer covered the view. Resolve to GeoJSON, or `{ geojson, truncated: true }` when the box held more than you sent (the next move loads again). A request the view outran is aborted (`signal`) and its answer ignored. `onload({ loading, count, truncated, error? })` reports progress; `reloadLayer(id)` loads again now.
- Pass a plain array (or `$state.raw`), as for `geojson`; each entry's own fields are still watched, so a change inside a `$state` list applies too.

```svelte
<Map {layers} onselect={(s) => s?.type === 'feature' && openFeature(s.layer, s.id)} />
<script>
	const layers = $derived(appLayers.map((l, i) => ({
		id: l.id, label: l.name, visible: l.visible, zIndex: 100 - i,
		style: (p) => ({ markerColor: l.color, stroke: l.color, fill: l.color, opacity: 0.25, label: l.labelProperty && p[l.labelProperty] }),
		...(l.count > 5000
			? { loader: ({ bbox, signal }) => fetchFeatures(l.id, { bbox, signal }).then((r) => ({ geojson: r.collection, truncated: r.hasMore })), onload: (s) => (loadState[l.id] = s) }
			: { geojson: l.features })
	})));
</script>
```

### Stacking

Layers stack by their `zIndex`. Inside one layer (and in `geojson`), features are drawn in data order unless you say otherwise, and what is drawn on top is also what a click, the pointer and the tooltip find first:

- `renderOrder: 'area'` draws large polygons first, so a small extent stays visible and clickable above a national one. A function `(a, b) => number` sorts by two features' properties.
- `zIndex` in a feature's style (`featureStyle`, a layer's `style` function, or the feature's own `style` object) lifts single features; a higher one is on top whatever the `renderOrder`.
- At the same `zIndex`, polygons are below lines and lines below points.

```svelte
<Map legend layers={[
	{ id: 'datasets', geojson: extents, renderOrder: 'area', style: { color: kind, opacity: 0.08 } },
	{ id: 'samples', geojson: samples, style: { color: kind } }
]} />
<script>
	// one spec, one scale, one legend entry
	const kind = { by: 'type', title: 'Type', labels: { lc: 'Land cover', dem: 'Elevation' } };
</script>
```

### Styles and simplestyle

`propertyStyle(properties)` reads [simplestyle-spec 1.1](https://github.com/mapbox/simplestyle-spec): `marker-color`, `marker-size` (`small` 5px, `medium` 7px, `large` 10px radius, or a radius in px), `marker-symbol`, `stroke`, `stroke-width`, `stroke-opacity`, `fill`, `fill-opacity`, and `title` as the label. Points use `marker-color` (then `fill`). The spec's grey defaults are not applied: what a feature leaves out takes the layer style, then the theme.

`marker-symbol` is drawn as text inside the marker when it is one or two characters (a letter, a digit, an emoji) or a number up to 999, in black or white for contrast (the `on-primary` token on the default marker); the marker grows to a 9px radius to hold it. Maki icon names (`rail`, `cafe`) are not drawn, because no icon set is bundled: draw those with your own `ol/style` icon in a style of your own.

For layers you build yourself, the same builder is exported from `@ruckc/truss-ol/ol-style` (it imports `ol`, so load it from client-only code; the Map loads it lazily):

```ts
import { createFeatureStyle, createOlStyle, readMapTokens } from '@ruckc/truss-ol/ol-style';
import { onThemeChange } from '@ruckc/truss-ui';

const style = createFeatureStyle({ style: { markerColor: '#d33' }, tokens: () => readMapTokens(el), selected: (f) => f.getId() === sel });
layer.setStyle(style);                                   // the Map's look: tokens, selection halo, labels, simplestyle, cached per look
onThemeChange(el, () => { style.reset(); layer.changed(); });
createOlStyle({ markerColor: '#d33', symbol: 'A', label: 'Depot' }, { geometryType: 'Point', selected: true, tokens }); // Style[]
```

### Basemaps

```svelte
<script>
	import { Map, esriBasemaps } from '@ruckc/truss-ol';
	let basemapId = $state(localStorage.getItem('basemap') ?? 'esri-streets');
</script>
<Map basemaps={[esriBasemaps.streets, esriBasemaps.imagery, esriBasemaps.hybrid, esriBasemaps.topo]} bind:basemapId
     onbasemapchange={(id) => localStorage.setItem('basemap', id)} />
```

- **Stacks:** `{ layers: [{ url, attribution?, maxZoom?, minZoom?, crossOrigin?, opacity?, themed? }, ...] }` draws its layers bottom to top: imagery first, then label or boundary overlays. Changing `basemap` swaps only the tile layers (identical tiles are kept); the map and the view stay.
- **Switcher:** with two or more `basemaps`, a layers button in the toolbar opens a menu of them (checkable items, arrow keys, Enter, Escape returns focus). Names come from `label`, else `MapLabels.basemapName(id)` (which names the presets, `osm` and `none`); its accessible name is `MapLabels.basemap`. Hide it with `controls={{ basemap: false }}`. `basemapId` unset or unknown shows the first entry.
- **Dark mode (`themed`):** in dark mode a themed tile layer is inverted and hue-rotated to match the theme. Only OpenStreetMap tiles (`'osm'`, `{ osm: true }`) are themed by default; tile URLs, stacks and the Esri presets are not, so aerial imagery and hillshades keep their real colours. Set `themed: true` on a basemap, a stack, or one layer of a stack (a layer's own value wins). Unthemed layers carry the `tr-basemap-plain` class.
- **Esri presets:** `esriBasemaps.imagery` (World_Imagery), `.streets` (World_Street_Map), `.topo` (World_Topo_Map) and `.hybrid` (World_Imagery under Reference/World_Boundaries_and_Places, also exported alone as `esriLabels`), each with the credits Esri's service publishes ("Powered by Esri" and the data sources). They are `basemaps` entries, and each also works as `basemap`. Each preset layer sets `crossOrigin: 'anonymous'` (see below). Override `id`, `label` or the layers by spreading: `{ ...esriBasemaps.imagery, id: 'imagery', label: t('Imagery') }`.
- **`crossOrigin`:** `'anonymous'`, `'use-credentials'` or `null` on a tile layer sets the CORS mode of its tile requests. Without it the tiles load as opaque no-cors responses, which a service worker cannot measure (and which Chromium charges about 7 MB of storage quota each); with it they are readable responses, and the map canvas can be exported. The server must answer with `Access-Control-Allow-Origin` (Esri's does, for any origin). The `esriBasemaps` presets default to `'anonymous'`; other tile sources keep the OpenLayers default (none) unless you set it, and a preset opts out with `{ ...layer, crossOrigin: null }`.

**Esri's terms.** These tiles are Esri's, under Esri's terms (the Esri Master License Agreement and the ArcGIS Online terms of use linked from each service, e.g. https://goto.arcgisonline.com/maps/World_Imagery), not under this package's MIT licence. They load without an API key, but whether your use is allowed (commercial use, volume, whether you need an ArcGIS account) is for you to check with Esri. Keep the attribution visible, and do not bulk-download or cache the tiles for offline use (Esri publishes separate export services for that).

### Compact attribution

`attribution={{ mode: 'compact' }}` shows the expanded credits as one line: no wrapping, `--tr-text-xs` text, at most `min(420px, 55%)` of the map wide, with an ellipsis. The first credit (for the Esri presets, "Powered by Esri") never truncates; the others share what is left. The whole wrapped list (up to 70% of the map) shows while the strip is hovered, while focus is inside it, or after a tap on its button (a second tap, or Escape, folds it again; Escape also folds a hovered strip until the pointer leaves). The button is the way in for keyboard and touch: its accessible name is `MapLabels.attributionsToggle`, and it reports `aria-expanded`.

`collapsed` still decides whether the credits are behind OpenLayers' own button: compact only changes how the expanded state looks. With `collapsed: true`, or `'auto'` on a narrow map, the button shows the strip when opened, and the strip's own button then replaces it. The widening eases over 400ms, and not at all under `prefers-reduced-motion`.

`expandFor` (milliseconds) shows the whole list when the map mounts and again whenever the credits change (a `basemap` or `basemapId` switch), then eases to the strip. It stays open while the pointer or focus is on it and folds once they leave. Unset or `0` goes straight to the strip.

```svelte
<Map basemaps={Object.values(esriBasemaps)} attribution={{ mode: 'compact', expandFor: 5000 }} />
```

### Your own layers

Prefer `layers` (below), which the Map creates, styles and hit-tests for you. Layers your app adds through `onready(api) → api.map` are left alone: clicks, the pointer cursor, the tooltip and keyboard selection only see the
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

- **Popup:** `openPopup(lonLat, { content: Snippet | HTMLElement, autoPan?, closeButton?, label?, maxWidth?, focus?, onclose? })` and `closePopup()` (on the api and the component) use the selection popup's card and arrow. One popup at a time: it replaces the selection popup until the selection changes. A `role="dialog"`; focus moves in (first control, else the card; `focus: false` leaves it where it is, e.g. in an attribute table) and back on close; `Escape`, the × button, a click on the map, a new selection or another `openPopup` close it. The card is at most 260px wide: `maxWidth` (px, or any CSS length such as `'min(360px, 80vw)'`) widens one popup, and the `--trm-popup-max-width` custom property on the Map or an ancestor sets it for every popup, the selection popup included.
- **Under a floating bar:** the `--trm-inset-top` custom property (default `0px`), on the Map or an ancestor, moves what hangs from the map's top edge down by its value: the control toolbar and the locate notice (and the standalone controls placed `top-left` or `top-right`). Popup auto-pan and fitting (`api.fit`, `fitOnLoad`, the fit button, an `initialView` extent, a cluster click) also treat the map's top edge as that far down: a popup pans to 24px below the inset, and the inset is added to the top fit padding (so don't also pad for the bar; on a map too short for it, the inset is cut down so 48px stay for the data). An inset that changes after load, such as `var(--tr-chrome-clearance)` resolving once a Shell has measured its bar, refits with `refitOnResize`, and otherwise redoes the load-time fit (`fitOnLoad` or the `initialView` extent) if the view has not moved since. The inset must be a non-negative length. Bottom-anchored chrome (legend, attribution, scale line) is not moved. For a map placed against the top of the viewport with an app bar floating over it (`position: fixed` or `absolute` at `top: 0`), `--trm-inset-top: var(--tr-chrome-clearance)` keeps them clear of the bar whatever the theme (see the truss-ui Themes docs). A map laid out normally in Shell's or AppShell's `main` already starts below the header: leave it unset there. The token follows the Shell's measured header only after hydration.

#### Your own popup for a selection

`featurePopup={false}` turns off the built-in property-list popup for features (GeoJSON, points and layers; markers keep theirs). The selection, its halo, `bind:selected`, keyboard selection and `onselect` all work as before, and `onselect` reports `lonLat`: where the click or tap landed, or from the keyboard the feature's popup anchor (a point's position, the centre of a line's or polygon's extent). Open your own popup there:

```svelte
{#snippet details()}<PlaceCard feature={hit} />{/snippet}

<Map {layers} featurePopup={false} onready={(a) => (api = a)}
     onselect={(s) => { hit = s; if (s) api.openPopup(s.lonLat, { content: details }); }} />
```

To turn it off for one layer only, give its `layers` entry `popup: false` (or a `trussInteractive` layer of your own the `trussPopup: false` property). The built-in popup pans into view when it opens (`popupAutoPan`, default true), as `openPopup`'s `autoPan` does. For a selection that can be edited (`editSelected`, `editable`), the pan waits for the pointer: it never moves the map between a press and a drag (the feature stays under the finger that grabs it), it comes once the press is released (or after 300ms with no press), a drag in the meantime skips it, and it never happens during an edit.

A point's popup sits above its marker, clear of its radius, stroke and selection halo, read from the feature's resolved OpenLayers style (8px when the style draws no image); other features keep a 16px offset. `openPopup` at the selected point's `lonLat` (the `onselect` pattern above) takes the same offset.
- **Draw and edit:** `drawMode` `'Point' | 'LineString' | 'Polygon' | 'modify' | 'move' | null` on `editLayer` (the `id` property of a vector layer you added; drawn features go into its source) or the map's own `geojson` (drawn features are only reported). `ondrawend({ feature, olFeature, layer })`, `onmodifyend` / `onmoveend({ features: [{ id, feature, olFeature, previous }], layer })`, with GeoJSON in lon/lat (`previous` is the geometry before the gesture, for an undo). `snap` (default true), a sketch in the primary colour, clicks do not select while drawing. Keyboard on the focused map: Space adds a vertex at the centre, Enter finishes (or places a point), Backspace undoes, Escape cancels; `finishDrawing()`, `abortDrawing()`, `undoLastPoint()` on the api. The interactions load once, when `drawMode` or `editLayer` is first set; after that every mode switch is synchronous. Clicks and drawing keys given while the very first draw mode still loads are buffered and replayed in order once it is live (never dropped, never taken as a selection); set `editLayer` up front to have the interactions ready before the first switch. The press that finishes a draw (the click placing a point, the click that closes a polygon or ends a line on its last vertex, the double-click that ends a line) is never taken as a selection click, even when `ondrawend` sets `drawMode` to `null`, so an `api.select` of the new feature made there (or in a microtask) sticks. `selectDrawn` (default false) does that itself: once `ondrawend` has run, the new feature is selected and reported through `onselect`, as a click on it would (only for a draw into `editLayer`, and only for a feature given its id in `ondrawend` itself: one whose id is set asynchronously, after an `await` or a request, is not selected and `onselect` is not called for it). A feature the app already selected itself (`api.select` in `ondrawend` or a microtask queued there) is not selected or reported a second time.
- **Locate:** `controls={{ locate: true }}` or `{ follow, zoom, enableHighAccuracy, timeout, maximumAge }` adds a "Show my location" button: an accuracy circle and a dot in the primary colour, `onlocate({ lonLat, accuracy, heading, speed, timestamp })` on every update, an `onlocateerror({ code: 'denied' | 'unavailable' | 'timeout' | 'unsupported', message })` plus a `role="alert"` notice. `follow` keeps the view on the position until the reader pans; the next press re-centres, a press while centred stops.
- **Context menu:** `oncontextmenu({ lonLat, pixel, x, y, feature?, source })` on right-click, touch long-press, and the ContextMenu key or Shift+F10 on the focused map (at the selected feature, else the centre). It only reports where; open truss-ui's `ContextMenu` with `open(x, y)` (#304).

All new texts are `MapLabels` keys: `details`, `locate`, `located`, `locateDenied`, `locateUnavailable`, `locateUnsupported`, `drawing`.

#### Edit the selected feature

`editSelected` makes the selected feature editable as soon as it is selected, Google-My-Maps style, with no `drawMode` to pick:

- **Point:** drag it to move it.
- **Line or polygon:** vertex handles and a "+" at the middle of each edge. Drag a vertex to move it, drag a "+" to insert a vertex, drag the body to move the whole shape, click a vertex to remove it (a line keeps 2 vertices, a polygon ring 3).
- **No need to select first:** a press on an editable feature that is not the selection selects it at once (on the press, not on the click that ends it), so pressing and dragging it moves it straight away: a quick tap and drag on a phone, or a mouse drag, as in Google My Maps. A press on a vertex of that shape drags the vertex; its "+" handles were not on show yet, so they wait for the next press (this one moves the shape whole). `onselect` fires once for it, and a double-click there still zooms.
- A drag anywhere else (the empty map, a feature that is not editable) pans as usual, and a click on a feature that is not editable selects it as before. Clearing or changing the selection ends the editing.
- Changes report through `onmodifyend` (vertices) and `onmoveend` (the whole feature): `{ features: [{ id, feature, olFeature, previous }], layer }`, where `previous` is the geometry before the change (GeoJSON, lon/lat) for an undo.
- **Keyboard** on the focused map: `[` / `]` pick the previous / next vertex; Alt + arrows move the active vertex, or the whole feature when none is active (a point always), by a few pixels (Shift: four times as far); Delete or Backspace removes the active vertex; Escape lets go of it. With no active vertex (or on a point) Delete calls `ondeleterequest({ layer, id, feature, olFeature })`: remove the feature from your data. Plain arrows still pan, Enter and Space still cycle the selection.
- Every action is announced in the map's live region, with the `MapLabels` keys `editing`, `vertex`, `vertexRemoved`, `vertexMinimum`, `moved`, `changed`, `noVertex` and `deleteRequested`.
- The handles are drawn in the theme's primary and surface colours and follow theme changes.
- **The map resized mid-gesture** (your layout opens a side or bottom pane in reaction to `onselect` or an edit): while an edit drag, a draw (from its first vertex until it is finished or dropped), a `drawMode` `'modify'` / `'move'` drag or any press on the map is in progress, the map is re-measured at once (no clipped or stretched canvas), and the view moves so the map coordinate under the pointer stays under it. The dragged feature stays under the pointer, and the saved geometry is the pointer's move. With no gesture the map keeps its centre, as before. This holds however the map is re-measured: when its container resizes, or when you call `updateSize()` yourself mid-gesture. `refitOnResize` waits for the pointer's release.
- **Data replaced while editing** (a remote update to `geojson` or a `layers` entry's `geojson`): with no drag in progress it applies at once, and the editing moves to the new feature with the same id; when the new data no longer has it, the editing ends and the selection clears (`onselect(null)`). During a vertex or body drag the replacement is held back, so the dragged feature stays on the map, and only the latest data is applied once the drag ends. That happens after `onmodifyend` / `onmoveend` has returned: an edit you write back to your data in that handler (as below) is already in it, so the held update never undoes it. An edit you save asynchronously arrives as one more update.

It covers the map's own `geojson` and every layer (`layers` entries and `trussInteractive` layers of your own). A `layers` entry with `editable: false` stays read-only; without `editSelected`, `editable: true` makes that layer alone editable (an app layer takes the `trussEditable` property). Markers and `points` are not editable. While a `drawMode` is set, `editSelected` rests: drawing and `'modify'` / `'move'` work as before.

```svelte
<script lang="ts">
	import { Map, type MapEditEnd } from '@ruckc/truss-ol';
	let shapes = $state.raw(initial);
	const history: { id: string; geometry: unknown }[] = [];
	const edited = (e: MapEditEnd) => {
		for (const f of e.features) {
			history.push({ id: String(f.id), geometry: f.previous });
			shapes = shapes.map((s) => (s.id === f.id ? { ...s, geometry: f.feature.geometry } : s));
		}
	};
</script>

<Map geojson={{ type: 'FeatureCollection', features: shapes }} editSelected
     onmodifyend={edited} onmoveend={edited}
     ondeleterequest={({ id }) => (shapes = shapes.filter((s) => s.id !== id))} />
```

### Pie markers

`featureStyle` may return `{ colors, radius?, stroke?: { color, width } }` for a point. One colour is a filled circle; two to six are equal slices from 12 o'clock, clockwise (more than six are ignored); colours are any CSS colours, so hex strings from your data work. The outline defaults to black, 1px. Icons are drawn once to a canvas and cached by colours, radius and outline. A selected pie keeps its slices and gains a ring. `markers` accept `colors`, `radius` and `stroke` directly.

Supported: `geojson` points, `markers`, `points` in `'points'` mode, and the single points in `'cluster'` mode (OpenLayers clustering and the viewport grid above 20,000 points). Not applicable: clusters, which keep their count styling (`clusterStyle`), and the heatmap. Pies are bitmap icons, so favour clusters for very large sets.

```svelte
<Map {points} pointsMode="points" idBy="code" featureStyle={(p) => ({ colors: p.status.map((s) => COLORS[s]), radius: 9 })} />
```

### Selection

A click on empty map clears the selection and calls `onselect(null)`; so does removing the `layers` entry that holds the selected feature.

### Large point sets

Points are held in typed arrays rather than OpenLayers features, so 10^6 points mount in about a second and re-cluster in tens of milliseconds while panning. Up to 20,000 points are clustered by OpenLayers' `Cluster` source; larger sets use an equivalent grid pass. `'points'` mode draws at most 100,000 points individually. Pass a plain array or `$state.raw`, not a deep `$state` proxy.

Standalone `ZoomControl`, `Compass`, `ScaleBar` and `Attribution` components are also exported for an `ol/Map` you own. Placed `top-left` or `top-right`, they also move down by `--trm-inset-top` set on them or an ancestor.

## License

MIT
