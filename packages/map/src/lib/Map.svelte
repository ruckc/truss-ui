<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { Button } from '@ruckc/truss-ui';
	import 'ol/ol.css';
	import type OLMap from 'ol/Map.js';
	import type { Basemap, MapMarker, MapSelection } from './types.js';
	import {
		DEFAULT_PALETTES, EMPTY_STORE, NATIVE_CLUSTER_MAX, aggregate, autoMode, clusterRadius, compactCount, compileStyle, formatNumber,
		storeExtent, toStore, weightsOf, withAlpha,
		type Compiled, type HeatmapOptions, type LegendInfo, type MapStyle, type Palettes, type PointStore, type PointsInput, type PointsMode, type Props
	} from './util.js';

	let {
		center = $bindable([0, 20]),
		zoom = $bindable(2),
		basemap = 'osm',
		markers = [],
		geojson,
		points,
		pointsMode = 'auto',
		clusterDistance = 40,
		heatmap,
		style,
		legend = false,
		selected = $bindable(),
		height = 420,
		fitOnLoad = true,
		popup,
		toolbar,
		onselect,
		onready
	}: {
		/** [lon, lat] */
		center?: [number, number];
		zoom?: number;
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
		/** Show a legend for the `size` and `color` scales of `style`. */
		legend?: boolean;
		/** Selected marker id. */
		selected?: string;
		height?: number | string;
		/** Fit the view to markers/features on first load. */
		fitOnLoad?: boolean;
		/** Custom popup body for the selected marker. */
		popup?: Snippet<[marker: MapMarker]>;
		/** Extra controls appended to the toolbar. */
		toolbar?: Snippet;
		onselect?: (s: MapSelection | null) => void;
		/** Called once the map exists, with the OpenLayers map. */
		onready?: (api: { map: OLMap }) => void;
	} = $props();

	let el: HTMLDivElement;
	let popupEl: HTMLDivElement;
	let ready = $state(false);
	let ctl: { zoomBy(d: number): void; fit(): void } | undefined;
	let sync: { markers(): void; geo(): void; points(): void; base(): void; style(): void; select(): void; view(): void } | undefined;
	let failed = $state<string>();
	let legendInfo = $state.raw<LegendInfo>({});

	const sel = $derived(markers.find((m) => m.id === selected));

	onMount(() => {
		let dispose = () => {};
		let dead = false;

		(async () => {
			const [
				{ default: OLMap }, { default: View }, { default: TileLayer }, { default: VectorLayer }, { default: VectorSource },
				{ default: OSM }, { default: XYZ }, { default: Overlay }, { default: Feature }, { default: Point }, { default: GeoJSON },
				{ Style, Circle: CircleStyle, Fill, Stroke, Text }, { fromLonLat, toLonLat }, { default: Attribution }, { default: ScaleLine },
				{ default: Graticule }, { createEmpty, extend, isEmpty, boundingExtent }, { default: Cluster }, { default: Heatmap }
			] = await Promise.all([
				import('ol/Map.js'), import('ol/View.js'), import('ol/layer/Tile.js'), import('ol/layer/Vector.js'), import('ol/source/Vector.js'),
				import('ol/source/OSM.js'), import('ol/source/XYZ.js'), import('ol/Overlay.js'), import('ol/Feature.js'), import('ol/geom/Point.js'), import('ol/format/GeoJSON.js'),
				import('ol/style.js'), import('ol/proj.js'), import('ol/control/Attribution.js'), import('ol/control/ScaleLine.js'),
				import('ol/layer/Graticule.js'), import('ol/extent.js'), import('ol/source/Cluster.js'), import('ol/layer/Heatmap.js')
			]);
			if (dead) return;

			// ---- design tokens → concrete colors for canvas styles
			let T: Record<string, string> = {};
			const P: Palettes = { ...DEFAULT_PALETTES };
			const read = () => {
				const cs = getComputedStyle(document.documentElement);
				const tok = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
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
			const recompile = () => {
				compiled = compileStyle(style, [...geoSrc.getFeatures().map((f: any) => f.getProperties()), ...store.props], P);
				legendInfo = compiled.legend;
			};
			const clusterStyles = new Map<number, any>();
			const clusterStyle = (n: number) => {
				let st = clusterStyles.get(n);
				if (!st) clusterStyles.set(n, st = new Style({
					image: new CircleStyle({ radius: clusterRadius(n), fill: new Fill({ color: rgba(T.primary, 0.88) }), stroke: new Stroke({ color: T.surface, width: 2 }) }),
					text: new Text({ text: compactCount(n), font: '700 12px Inter Variable, system-ui, sans-serif', fill: new Fill({ color: T['on-primary'] }) })
				}));
				return st;
			};

			const markerStyle = (f: any) => {
				const on = f.getId() === selected;
				const c = tone(f.get('kind'));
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
			/** GeoJSON features and individual points: `kind` tone, overridden by the data-driven `style`. */
			const geoStyle = (f: any) => {
				const p: Props = f.getProperties();
				const c = compiled.color?.(p) ?? tone(f.get('kind'));
				const t = f.getGeometry()?.getType();
				if (t === 'Point' || t === 'MultiPoint') {
					return new Style({ image: new CircleStyle({ radius: compiled.size?.(p) ?? 5, fill: new Fill({ color: compiled.opacity === undefined ? c : rgba(c, compiled.opacity) }), stroke: new Stroke({ color: T.surface, width: 1.5 }) }) });
				}
				return new Style({ stroke: new Stroke({ color: c, width: 2.5, lineCap: 'round', lineJoin: 'round' }), fill: new Fill({ color: rgba(c, compiled.opacity ?? 0.14) }) });
			};
			const pointStyle = (f: any) => {
				const cl = f.get('_cluster');
				return cl ? clusterStyle(cl.count) : geoStyle(f);
			};

			const markerLayer = new VectorLayer({ source: markerSrc, style: markerStyle, zIndex: 20 });
			const geoLayer = new VectorLayer({ source: geoSrc, style: geoStyle, zIndex: 10 });
			const clusterSrc = new Cluster({
				source: ptSrc,
				distance: clusterDistance,
				// a lone point stays the original feature; a group becomes a cluster feature carrying its count and extent
				createCluster: (point: any, members: any[]) => members.length === 1 ? members[0] : new Feature({
					geometry: point,
					_cluster: { count: members.length, bbox: boundingExtent(members.map((m) => m.getGeometry().getCoordinates())) }
				})
			});
			const ptLayer = new VectorLayer({ source: ptSrc, style: pointStyle, zIndex: 15 });
			const heatLayer = new Heatmap({ source: heatSrc, weight: 'w', visible: false, zIndex: 8 });

			let baseLayers: any[] = [];
			const view = new View({ center: fromLonLat(center), zoom, minZoom: 1, maxZoom: 19 });
			const map = new OLMap({
				target: el,
				view,
				layers: [heatLayer, geoLayer, ptLayer, markerLayer],
				controls: [new Attribution({ collapsible: true }), new ScaleLine({ units: 'metric', minWidth: 64 })],
				keyboardEventTarget: el
			});

			const overlay = new Overlay({ element: popupEl, positioning: 'bottom-center', offset: [0, -16], stopEvent: true });
			map.addOverlay(overlay);

			// ---- point sets: typed arrays + viewport aggregation
			const viewExtent = (grow = 0.25) => {
				const e = view.calculateExtent(map.getSize());
				const w = (e[2] - e[0]) * grow, h = (e[3] - e[1]) * grow;
				return [e[0] - w, e[1] - h, e[2] + w, e[3] + h] as [number, number, number, number];
			};
			const pointFeature = (i: number) => {
				const f = new Feature({ ...store.props[i], geometry: new Point([store.x[i], store.y[i]]) });
				f.setId(String(store.props[i].id ?? `pt:${i}`));
				return f;
			};
			const refreshAgg = () => {
				const res = view.getResolution()!;
				const cells = aggregate(store, viewExtent(), clusterDistance * res);
				aggSrc.clear(true);
				aggSrc.addFeatures(cells.map((c) => c.count === 1 ? pointFeature(c.index) : new Feature({ geometry: new Point([c.x, c.y]), _cluster: { count: c.count, bbox: c.bbox } })));
			};
			const refreshHeat = () => {
				const cells = aggregate(store, viewExtent(), 4 * view.getResolution()!, weightsOf(store, heatmap?.weightBy));
				const peak = Math.max(...cells.map((c) => c.weight), 1e-9);
				heatSrc.clear(true);
				heatSrc.addFeatures(cells.map((c) => new Feature({ geometry: new Point([c.x, c.y]), w: c.weight / peak })));
			};
			const refreshView = () => { if (mode === 'heatmap') refreshHeat(); else if (mode === 'cluster' && store.n > NATIVE_CLUSTER_MAX) refreshAgg(); };
			const heatGradient = () => {
				const s = heatmap?.gradient ?? P.sequential.slice(1);
				return [withAlpha(s[0], 0), ...s];
			};

			// ---- sync functions (called from effects)
			sync = {
				base() {
					for (const l of baseLayers) map.removeLayer(l);
					baseLayers = [];
					const osm = basemap === 'osm' ? ({} as { attribution?: string; maxZoom?: number }) : typeof basemap === 'object' && 'osm' in basemap ? basemap : undefined;
					if (osm) baseLayers = [new TileLayer({ source: new OSM({ attributions: osm.attribution, maxZoom: osm.maxZoom ?? 19 }), className: 'tr-basemap', zIndex: 0 })];
					else if (basemap === 'none') {
						baseLayers = [new Graticule({ strokeStyle: new Stroke({ color: rgba(T.outline, 0.45), width: 1 }), showLabels: true, wrapX: true, zIndex: 0,
							latLabelStyle: new Text({ font: '11px Inter Variable, system-ui', fill: new Fill({ color: T.outline }) }),
							lonLabelStyle: new Text({ font: '11px Inter Variable, system-ui', fill: new Fill({ color: T.outline }) }) })];
					} else if (typeof basemap === 'object' && 'url' in basemap) baseLayers = [new TileLayer({ source: new XYZ({ url: basemap.url, attributions: basemap.attribution, maxZoom: basemap.maxZoom ?? 19 }), className: 'tr-basemap', zIndex: 0 })];
					for (const l of baseLayers) map.addLayer(l);
				},
				markers() {
					markerSrc.clear();
					markerSrc.addFeatures(markers.map((m) => {
						const f = new Feature({ geometry: new Point(fromLonLat([m.lon, m.lat])), label: m.label, kind: m.kind });
						f.setId(m.id);
						return f;
					}));
				},
				geo() {
					geoSrc.clear();
					if (geojson) geoSrc.addFeatures(new GeoJSON().readFeatures(geojson, { featureProjection: 'EPSG:3857' }));
					recompile();
					geoLayer.changed();
				},
				points() {
					store = toStore(points);
					mode = autoMode(store.n, pointsMode);
					ptSrc.clear(true); aggSrc.clear(true); heatSrc.clear(true);
					const native = mode === 'points' || (mode === 'cluster' && store.n <= NATIVE_CLUSTER_MAX);
					if (native) { const fs = []; for (let i = 0; i < store.n; i++) fs.push(pointFeature(i)); ptSrc.addFeatures(fs); }
					clusterSrc.setDistance(clusterDistance);
					ptLayer.setSource(mode === 'cluster' ? (native ? clusterSrc : aggSrc) : ptSrc);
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
				style() { read(); clusterStyles.clear(); recompile(); heatLayer.setGradient(heatGradient()); markerLayer.changed(); geoLayer.changed(); ptLayer.changed(); this.base(); },
				select() {
					markerLayer.changed();
					const m = markers.find((x) => x.id === selected);
					overlay.setPosition(m ? fromLonLat([m.lon, m.lat]) : undefined);
				},
				view() {
					const c = toLonLat(view.getCenter()!);
					if (Math.abs(c[0] - center[0]) > 1e-6 || Math.abs(c[1] - center[1]) > 1e-6) view.animate({ center: fromLonLat(center), duration: 250 });
					if (Math.abs((view.getZoom() ?? 0) - zoom) > 1e-6) view.animate({ zoom, duration: 250 });
				}
			};
			ctl = {
				zoomBy: (d) => view.animate({ zoom: (view.getZoom() ?? 0) + d, duration: 200 }),
				fit: () => {
					const ext = createEmpty();
					for (const src of [markerSrc, geoSrc]) { const e = src.getExtent(); if (e) extend(ext, e); }
					const pe = storeExtent(store);
					if (pe) extend(ext, pe);
					if (!isEmpty(ext)) view.fit(ext, { padding: [56, 56, 56, 56], maxZoom: 12, duration: 300 });
				}
			};

			// ---- user interaction
			/** Only data layers take part in hit tests: not the basemap (graticule lines are features) nor the heatmap. */
			const hittable = (l: any) => l !== heatLayer && !baseLayers.includes(l);
			map.on('moveend', () => {
				const c = toLonLat(view.getCenter()!);
				center = [Number(c[0].toFixed(5)), Number(c[1].toFixed(5))];
				zoom = Number((view.getZoom() ?? 0).toFixed(2));
				refreshView();
			});
			map.on('singleclick', (e) => {
				const hit = map.forEachFeatureAtPixel(e.pixel, (f, l) => ({ f, l }), { hitTolerance: 6, layerFilter: hittable });
				const cl = hit?.f.get('_cluster');
				if (cl) {
					// a cluster zooms in on its members (or two levels when they all sit on one spot)
					const [x0, y0, x1, y1] = cl.bbox;
					if (x1 - x0 < 1 && y1 - y0 < 1) view.animate({ center: [x0, y0], zoom: Math.min((view.getZoom() ?? 0) + 2, view.getMaxZoom()), duration: 300 });
					else view.fit(cl.bbox, { padding: [60, 60, 60, 60], duration: 300, maxZoom: view.getMaxZoom() });
				} else if (hit && hit.l === markerLayer) {
					selected = String(hit.f.getId());
					const m = markers.find((x) => x.id === selected)!;
					onselect?.({ type: 'marker', marker: m });
				} else if (hit) {
					selected = undefined;
					const { geometry, ...properties } = hit.f.getProperties();
					onselect?.({ type: 'feature', id: hit.f.getId(), properties });
				} else { selected = undefined; onselect?.(null); }
			});
			map.on('pointermove', (e) => {
				if (e.dragging) return;
				el.style.cursor = map.hasFeatureAtPixel(e.pixel, { hitTolerance: 6, layerFilter: hittable }) ? 'pointer' : '';
			});

			// ---- follow theme (data-theme toggle or OS preference)
			const restyle = () => sync?.style();
			const mo = new MutationObserver(restyle);
			mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
			const mq = matchMedia('(prefers-color-scheme: dark)');
			mq.addEventListener('change', restyle);

			sync.base(); sync.markers(); sync.geo(); sync.points();
			if (fitOnLoad && (markers.length || geojson || store.n)) ctl.fit();
			ready = true;
			onready?.({ map });

			dispose = () => {
				mo.disconnect(); mq.removeEventListener('change', restyle);
				map.setTarget(undefined);
			};
		})().catch((e) => (failed = e instanceof Error ? e.message : String(e)));

		return () => { dead = true; dispose(); };
	});

	$effect(() => { markers; if (ready) { sync?.markers(); sync?.select(); } });
	$effect(() => { geojson; if (ready) sync?.geo(); });
	$effect(() => { points; pointsMode; clusterDistance; heatmap; if (ready) sync?.points(); });
	$effect(() => { style; if (ready) sync?.style(); });
	$effect(() => { basemap; if (ready) sync?.base(); });
	$effect(() => { selected; if (ready) sync?.select(); });
	$effect(() => { center; zoom; if (ready) sync?.view(); });
</script>

<div class="trm" style:height={typeof height === 'number' ? `${height}px` : height}>
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div class="map" bind:this={el} tabindex="0" role="application" aria-label="Map. Arrow keys pan, plus and minus zoom."></div>

	<div class="popup" bind:this={popupEl} hidden={!sel}>
		{#if sel}
			<div class="card" role="dialog" aria-label={sel.label ?? 'Location'}>
				<button type="button" class="x" aria-label="Close" onclick={() => { selected = undefined; onselect?.(null); }}>×</button>
				{#if popup}{@render popup(sel)}{:else}
					<div class="t">{sel.label ?? 'Location'}</div>
					{#if sel.description}<div class="d">{sel.description}</div>{/if}
					<div class="c">{sel.lat.toFixed(4)}, {sel.lon.toFixed(4)}</div>
				{/if}
			</div>
		{/if}
	</div>

	<div class="controls" role="toolbar" aria-label="Map controls">
		<Button variant="minimal" intent="neutral" size="sm" icon="plus" aria-label="Zoom in" onclick={() => ctl?.zoomBy(1)} />
		<Button variant="minimal" intent="neutral" size="sm" icon="minus" aria-label="Zoom out" onclick={() => ctl?.zoomBy(-1)} />
		<Button variant="minimal" intent="neutral" size="sm" icon="expand" aria-label="Fit to data" onclick={() => ctl?.fit()} />
		{#if toolbar}{@render toolbar()}{/if}
	</div>
	{#if legend && (legendInfo.size || legendInfo.color)}
		{@const lg = legendInfo}
		<div class="legend" role="group" aria-label="Legend">
			{#if lg.size}
				<div class="lt">{lg.size.by}</div>
				<div class="lsz">
					{#each lg.size.steps as st (st.value)}
						<span class="ls"><i style:width="{st.radius * 2}px" style:height="{st.radius * 2}px"></i>{formatNumber(st.value)}</span>
					{/each}
				</div>
			{/if}
			{#if lg.color}
				<div class="lt">{lg.color.by}</div>
				{#if lg.color.gradient}
					<div class="lbar" style:background={lg.color.gradient} role="img" aria-label="{lg.color.by}: {formatNumber(lg.color.domain![0])} to {formatNumber(lg.color.domain![1])}"></div>
					<div class="lends"><span>{formatNumber(lg.color.domain![0])}</span><span>{formatNumber(lg.color.domain![1])}</span></div>
				{:else}
					<ul class="lcat">{#each lg.color.categories! as c (c.label)}<li><i style:background={c.color}></i>{c.label}</li>{/each}</ul>
				{/if}
			{/if}
		</div>
	{/if}
	{#if failed}<div class="err" role="alert">Map failed to load: {failed}</div>{/if}
</div>

<style>
	.trm { position: relative; overflow: hidden; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); background: var(--tr-surface-container); }
	.map { position: absolute; inset: 0; outline: none; }
	.map:focus-visible { box-shadow: inset 0 0 0 2px var(--tr-primary); }
	.controls { position: absolute; z-index: 3; left: 8px; top: 8px; display: flex; flex-direction: column; gap: 2px; padding: 2px; background: var(--tr-surface-container-highest); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); box-shadow: var(--tr-elevation-2); }
	.popup[hidden] { display: none; }
	.card { position: relative; min-width: 160px; max-width: 260px; padding: 10px 28px 10px 12px; background: var(--tr-surface-container-low); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); box-shadow: var(--tr-elevation-3); color: var(--tr-on-surface); font: var(--tr-text-md) var(--tr-font-sans); cursor: default; }
	.card::after { content: ''; position: absolute; left: 50%; bottom: -6px; width: 10px; height: 10px; transform: translateX(-50%) rotate(45deg); background: var(--tr-surface-container-low); border-right: 1px solid var(--tr-outline-variant); border-bottom: 1px solid var(--tr-outline-variant); }
	.t { font-weight: 700; }
	.d { color: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); margin-top: 2px; }
	.c { margin-top: 6px; color: var(--tr-on-surface-variant); font: var(--tr-text-xs) var(--tr-font-mono); }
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

	/* Dark mode: tint raster tiles to the theme */
	:global(:root[data-theme='dark'] .tr-basemap) { filter: invert(1) hue-rotate(180deg) brightness(0.92) contrast(0.9) saturate(0.7); }
	@media (prefers-color-scheme: dark) {
		:global(:root:not([data-theme='light']) .tr-basemap) { filter: invert(1) hue-rotate(180deg) brightness(0.92) contrast(0.9) saturate(0.7); }
	}
	/* Restyle OpenLayers' built-in controls with design tokens */
	:global(.trm .ol-attribution) { right: 8px; bottom: 8px; max-width: 70%; background: var(--tr-surface-container-highest); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-pill); font: var(--tr-text-xs) var(--tr-font-sans); color: var(--tr-on-surface-variant); }
	:global(.trm .ol-attribution ul) { margin: 0; padding: 2px 10px; color: var(--tr-on-surface-variant); text-shadow: none; }
	:global(.trm .ol-attribution a) { color: var(--tr-primary-text, var(--tr-primary)); }
	:global(.trm .ol-attribution button) { background: none; color: var(--tr-on-surface-variant); }
	:global(.trm .ol-attribution button:hover) { background: var(--tr-surface-container-high); }
	:global(.trm .ol-scale-line) { left: auto; right: 8px; bottom: 36px; background: var(--tr-surface-container-highest); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-pill); padding: 2px 8px; }
	:global(.trm .ol-scale-line-inner) { border-color: var(--tr-on-surface-variant); color: var(--tr-on-surface-variant); font: var(--tr-text-xs) var(--tr-font-sans); }
</style>
