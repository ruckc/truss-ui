<script lang="ts">
	import { onMount } from 'svelte';
	import { Map, ZoomControl, Compass, ScaleBar, Attribution, type MapMarker, type Basemap } from '@ruckc/truss-ol';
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
	.mono { font: var(--tr-text-sm) var(--tr-font-mono); color: var(--tr-on-surface-variant); }
</style>
