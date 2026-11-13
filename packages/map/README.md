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
| `markers` | `{ id, lon, lat, label?, description?, kind? }[]`. Invalid coordinates are skipped. |
| `geojson` | A GeoJSON Feature or FeatureCollection. |
| `points` | A large point set: `{ lon, lat, ...properties }[]` or a GeoJSON FeatureCollection of points. |
| `pointsMode` | `'auto'` (points up to 2,000, clusters beyond), `'points'`, `'cluster'`, `'heatmap'`. |
| `clusterDistance`, `heatmap` | Cluster cell size in px; heatmap `radius`, `blur`, `weightBy`, `gradient`, `title`. |
| `style`, `clusterStyle`, `legend` | Data-driven size and colour from feature properties (spec or function); clusters size and colour from aggregates (`by: 'count'` or `{ agg: 'sum' \| 'mean' \| 'min' \| 'max', prop }`). Every spec takes `title` and `format` for the legend; `legend` draws the key, including a heatmap ramp. |
| `declutter`, `labelMinZoom` | Labels on their own decluttered layer (the points always show); labels only from a zoom level. |
| `tooltip`, `featureTooltip` | Hover tooltip for points and features: `true` (the name), a `(feature) => string` formatter, or a snippet. A `role="tooltip"` the map points `aria-describedby` at; `Escape` hides it. |
| `idBy` | Stable ids for points and GeoJSON features: a property name or `(properties, index) => id`, instead of `pt:n` / `geo:n`. |
| `featureStyle` | Per-feature GeoJSON styling by function. Features may also carry `style` / simplestyle properties. |
| `selected` (bindable), `onselect` | Selection of a marker, GeoJSON feature or point, by click or keyboard. `onselect` and `featurePopup` receive the `geometryType` (`Point`, `Polygon`, ...). |
| `popup`, `featurePopup`, `toolbar` | Snippets: marker popup body, feature popup body, extra toolbar controls. |
| `fitOnLoad`, `fitOnDataChange`, `refitOnResize` | When the view fits the data. `center` and `zoom` are applied only when you change them, so their defaults never undo a fit. |
| `height`, `onready` | Map height; `onready(api)` receives `{ map, fit, setView, getView, updateSize }`. |

Methods (via `bind:this`): `fit(target?, { padding, duration, maxZoom })`, `setView({ center, zoom, duration })`, `getView()`, `updateSize()`.

### Large point sets

Points are held in typed arrays rather than OpenLayers features, so 10^6 points mount in about a second and re-cluster in tens of milliseconds while panning. Up to 20,000 points are clustered by OpenLayers' `Cluster` source; larger sets use an equivalent grid pass. `'points'` mode draws at most 100,000 points individually. Pass a plain array or `$state.raw`, not a deep `$state` proxy.

Standalone `ZoomControl`, `Compass`, `ScaleBar` and `Attribution` components are also exported for an `ol/Map` you own.

## License

MIT
