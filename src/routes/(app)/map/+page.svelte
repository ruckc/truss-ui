<script lang="ts">
	import { onMount } from 'svelte';
	import { Map, ZoomControl, Compass, ScaleBar, Attribution, type MapMarker, type Basemap, type PointsMode } from '@ruckc/truss-ol';
	import { Button, Badge } from '@ruckc/truss-ui';
	import 'ol/ol.css';

	const markers: MapMarker[] = [
		{ id: 'sfo', lon: -122.42, lat: 37.77, label: 'San Francisco', description: 'US-West · 12 nodes', kind: 'success' },
		{ id: 'nyc', lon: -74.0, lat: 40.71, label: 'New York', description: 'US-East · 18 nodes', kind: 'success' },
		{ id: 'lon', lon: -0.12, lat: 51.5, label: 'London', description: 'EU-West · 9 nodes', kind: 'warning' },
		{ id: 'sin', lon: 103.82, lat: 1.35, label: 'Singapore', description: 'AP-South · 6 nodes', kind: 'danger' },
		{ id: 'syd', lon: 151.21, lat: -33.87, label: 'Sydney', description: 'AP-East · 4 nodes', kind: 'primary' }
	];
	const geojson = {
		type: 'FeatureCollection',
		features: [
			{ type: 'Feature', properties: { name: 'Transatlantic link', kind: 'primary' }, geometry: { type: 'LineString', coordinates: [[-74.0, 40.71], [-40, 48], [-0.12, 51.5]] } },
			{ type: 'Feature', properties: { name: 'APAC link', kind: 'warning' }, geometry: { type: 'LineString', coordinates: [[103.82, 1.35], [125, -12], [151.21, -33.87]] } },
			{ type: 'Feature', properties: { name: 'US backbone', kind: 'primary' }, geometry: { type: 'LineString', coordinates: [[-122.42, 37.77], [-98, 39], [-74.0, 40.71]] } },
			{ type: 'Feature', properties: { name: 'EU compliance zone', kind: 'success' }, geometry: { type: 'Polygon', coordinates: [[[-10, 36], [25, 36], [25, 58], [-10, 58], [-10, 36]]] } }
		]
	};
	let basemap = $state<Basemap>('none');
	let selected = $state<string>();
	let center = $state<[number, number]>([0, 20]);
	let zoom = $state(2);
	let last = $state('');

	// A synthetic earthquake catalogue: dense belts plus scatter, with magnitude and depth
	const COUNTS = [1_000, 50_000, 1_000_000];
	let count = $state(50_000);
	let pointsMode = $state<PointsMode>('cluster');
	let byData = $state(true);
	let quakeSel = $state<string>();
	let big: Map | undefined = $state();
	const catalogue = $derived.by(() => {
		let seed = 42;
		const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
		const out = new Array(count);
		for (let i = 0; i < count; i++) {
			const belt = rnd() < 0.7;
			out[i] = {
				id: `q${i}`,
				lon: belt ? -120 + rnd() * 60 + Math.sin(rnd() * 6) * 10 : rnd() * 360 - 180,
				lat: belt ? 20 + rnd() * 40 : rnd() * 160 - 80,
				mag: Math.round((2 + rnd() ** 2 * 6) * 10) / 10,
				depth: Math.round(rnd() * 600),
				place: `${Math.round(rnd() * 900)} km from the ridge`
			};
		}
		return out;
	});

	// An app-owned OpenLayers map (vector only, no tiles): the standalone controls attach to it
	let own: HTMLDivElement;
	let ownMap = $state.raw<any>();
	let headingUp = $state(false);
	let headingState = $state('off');
	onMount(() => {
		let dead = false;
		let m: any;
		(async () => {
			const [{ default: OLMap }, { default: View }, { default: VectorLayer }, { default: VectorSource }, { default: GeoJSON }, { Style, Stroke, Fill }] = await Promise.all([
				import('ol/Map.js'), import('ol/View.js'), import('ol/layer/Vector.js'), import('ol/source/Vector.js'), import('ol/format/GeoJSON.js'), import('ol/style.js')
			]);
			if (dead) return;
			const land = new VectorSource({ features: new GeoJSON().readFeatures(geojson, { featureProjection: 'EPSG:3857' }), attributions: 'Sample network © <a href="https://example.com/">Example</a>' });
			m = new OLMap({
				target: own,
				controls: [],
				view: new View({ center: [0, 4000000], zoom: 3, minZoom: 1, maxZoom: 18, rotation: 0.4 }),
				layers: [new VectorLayer({ source: land, style: new Style({ stroke: new Stroke({ color: '#3b82f6', width: 2.5 }), fill: new Fill({ color: 'rgba(59,130,246,0.14)' }) }) })]
			});
			ownMap = m;
		})();
		return () => { dead = true; m?.setTarget(undefined); };
	});
</script>

<div class="pg">
	<header><h1>Map</h1><a href="/">← Console</a></header>
	<p class="note">OpenLayers with design-system chrome. Markers, shapes, graticule and popups read the <code>--tr-*</code> tokens live and follow the theme. “Graticule” works offline; “OSM” needs network access for tiles.</p>
	<div class="bar">
		<Button variant={basemap === 'none' ? 'tonal' : 'outlined'} intent="neutral" size="sm" onclick={() => (basemap = 'none')}>Graticule</Button>
		<Button variant={basemap === 'osm' ? 'tonal' : 'outlined'} intent="neutral" size="sm" onclick={() => (basemap = 'osm')}>OSM tiles</Button>
		<Button variant="minimal" size="sm" onclick={() => { center = [0, 20]; zoom = 2; }}>Reset view</Button>
		<span class="mono">{center[0].toFixed(2)}, {center[1].toFixed(2)} · z{zoom.toFixed(1)}</span>
		{#if selected}<Badge intent="primary">{selected}</Badge>{/if}
	</div>
	<Map {markers} {geojson} {basemap} bind:selected bind:center bind:zoom height={540} onselect={(s) => (last = s ? (s.type === 'marker' ? s.marker.label ?? '' : String(s.properties.name ?? 'feature')) : '')} />
	<p class="mono">Last click: {last || '—'}</p>

	<h2>Large point sets</h2>
	<p class="note">A synthetic catalogue drawn from typed arrays: clusters (click one to zoom in; sized by count, coloured by the strongest quake), a heatmap weighted by magnitude, or every point sized and coloured by magnitude with labels that never overlap. Hover a point for a tooltip. A million points stay responsive; click a point (or focus the map and press Enter) for its properties.</p>
	<div class="bar">
		{#each COUNTS as n (n)}
			<Button variant={count === n ? 'tonal' : 'outlined'} intent="neutral" size="sm" onclick={() => (count = n)}>{n.toLocaleString()}</Button>
		{/each}
		<span class="sp"></span>
		{#each ['cluster', 'heatmap', 'points'] as m (m)}
			<Button variant={pointsMode === m ? 'tonal' : 'outlined'} intent="neutral" size="sm" onclick={() => (pointsMode = m as PointsMode)}>{m}</Button>
		{/each}
		<Button variant="minimal" size="sm" onclick={() => big?.fit()}>Fit</Button>
	</div>
	<Map
		bind:this={big}
		basemap="none"
		points={catalogue}
		{pointsMode}
		legend
		style={byData ? { size: { by: 'mag', range: [2, 14], domain: [2, 8], scale: 'sqrt', title: 'Magnitude', format: (v) => `M${v.toFixed(1)}` }, color: { by: 'mag', scale: 'sequential', domain: [2, 8], title: 'Magnitude', format: (v) => `M${v.toFixed(1)}` }, opacity: 0.8 } : undefined}
		clusterStyle={{ size: { by: 'count', title: 'Quakes' }, color: { by: { agg: 'max', prop: 'mag' }, domain: [2, 8], title: 'Peak magnitude', format: (v) => `M${v.toFixed(1)}` } }}
		heatmap={{ weightBy: 'mag', title: 'Magnitude-weighted density' }}
		idBy="id"
		declutter
		labelMinZoom={3}
		featureStyle={(p) => (Number(p.mag) >= 7 ? { label: `M${p.mag}` } : undefined)}
		tooltip={(f) => `M${f.properties.mag} · ${f.properties.depth} km deep · ${f.properties.place}`}
		bind:selected={quakeSel}
		fitOnLoad
		fitOnDataChange
		height={460}
	/>
	<p class="mono">{count.toLocaleString()} points{quakeSel ? ` · selected ${quakeSel}` : ''}</p>

	<h2>Controls on your own map</h2>
	<p class="note">The same chrome as standalone components for an <code>ol/Map</code> your app owns. Move the pointer towards the top-left corner (anywhere within 160px of it) to reveal the zoom buttons; rotate with Alt+Shift and drag, then click the compass.</p>
	<div class="own">
		<div class="olmap" bind:this={own}></div>
		<ZoomControl map={ownMap} reveal="proximity" showFit />
		<Compass map={ownMap} bind:headingUp headingControl onstatus={(s) => (headingState = s)} />
		<ScaleBar map={ownMap} variant="segmented" showRatio />
		<Attribution map={ownMap} />
	</div>
	<p class="mono">Heading-up: {headingState}</p>
</div>

<style>
	.pg { max-width: 1100px; margin: 0 auto; padding: 24px 16px 80px; }
	header { display: flex; justify-content: space-between; align-items: center; }
	header a { color: var(--tr-primary); font-weight: 600; text-decoration: none; }
	h1 { font-size: var(--tr-text-xl); }
	.note { color: var(--tr-on-surface-variant); }
	.bar { display: flex; gap: 8px; align-items: center; margin-bottom: 8px; }
	h2 { font-size: var(--tr-text-lg); margin-top: 24px; }
	.own { position: relative; height: 380px; overflow: hidden; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
	.olmap { position: absolute; inset: 0; }
	.sp { flex: 1; }
	.mono { font: var(--tr-text-sm) var(--tr-font-mono); color: var(--tr-on-surface-variant); }
</style>
