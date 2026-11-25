<script lang="ts">
	import { onMount } from 'svelte';
	import { ZoomControl, Compass, ScaleBar, Attribution, type HeadingStatus, type ZoomControlLabels, type CompassLabels, type ScaleBarLabels, type AttributionLabels } from '@ruckc/truss-ol';
	import 'ol/ol.css';

	let {
		which = 'zoom',
		reveal = 'always',
		extra = false,
		hide = false,
		headingUp = $bindable(false),
		onstatus,
		noTarget = false,
		extent,
		variant = 'bar',
		showRatio = false,
		distance,
		position = 'top-left',
		labels,
		zoomLabel
	}: {
		zoomLabel?: string;
		/** French (or other) texts for each control. */
		labels?: { zoom?: Partial<ZoomControlLabels>; compass?: Partial<CompassLabels>; scale?: Partial<ScaleBarLabels>; attribution?: Partial<AttributionLabels> };
		which?: 'zoom' | 'compass' | 'scale' | 'attribution' | 'all';
		reveal?: 'always' | 'proximity';
		/** zoom: fit button; compass: heading toggle; scale: metric only; attribution: nothing. */
		extra?: boolean;
		/** Pass no map to the controls (the app's map is gone). */
		hide?: boolean;
		headingUp?: boolean;
		onstatus?: (s: HeadingStatus) => void;
		/** Build the map without a DOM target, so it never renders. */
		noTarget?: boolean;
		extent?: [number, number, number, number];
		variant?: 'bar' | 'segmented';
		showRatio?: boolean;
		/** ZoomControl proximity reach; the control's own default when unset. */
		distance?: number;
		position?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'none';
	} = $props();

	let el: HTMLDivElement;
	let map = $state.raw<any>();

	// An app-owned, vector-only OpenLayers map (no network): the tests reach it as window.__olmap
	onMount(() => {
		let dead = false;
		let m: any;
		(async () => {
			const [{ default: OLMap }, { default: View }, { default: VectorLayer }, { default: VectorSource }] = await Promise.all([
				import('ol/Map.js'), import('ol/View.js'), import('ol/layer/Vector.js'), import('ol/source/Vector.js')
			]);
			if (dead) return;
			const layer = (attributions?: string[], visible = true) => new VectorLayer({ source: new VectorSource({ attributions }), visible });
			m = new OLMap({
				target: noTarget ? undefined : el,
				view: new View({ center: [0, 0], zoom: 3, minZoom: 1, maxZoom: 8 }),
				layers: [layer(['Data &copy; <a href="https://example.com/data">Example data</a>', 'Second source']), layer(['Hidden source'], false), layer(), new VectorLayer()],
				controls: []
			});
			(window as any).__olmap = m;
			map = m;
		})();
		return () => { dead = true; m?.setTarget(undefined); delete (window as any).__olmap; };
	});
	const target = $derived(hide ? undefined : map);
</script>

<div bind:this={el} class="host">
	{#if which === 'zoom' || which === 'all'}<ZoomControl map={target} {reveal} showFit={extra} {extent} {distance} {position} labels={labels?.zoom} label={zoomLabel} />{/if}
	{#if which === 'compass' || which === 'all'}<Compass map={target} bind:headingUp headingControl={extra} {onstatus} labels={labels?.compass} />{/if}
	{#if which === 'scale' || which === 'all'}<ScaleBar map={target} {variant} {showRatio} units={extra ? ['metric'] : undefined} labels={labels?.scale} />{/if}
	{#if which === 'attribution' || which === 'all'}<Attribution map={target} labels={labels?.attribution} />{/if}
</div>

<style>
	.host { position: relative; height: 320px; border: 1px solid var(--tr-outline-variant); }
	.host :global(.ol-viewport) { position: absolute; inset: 0; }
</style>
