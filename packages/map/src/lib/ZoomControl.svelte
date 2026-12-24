<script module lang="ts">
	export type ZoomControlLabels = {
		/** Accessible name of the control (the `label` prop replaces it). */
		mapZoom: string;
		/** Accessible name of the zoom-in button. */
		zoomIn: string;
		/** Accessible name of the zoom-out button. */
		zoomOut: string;
		/** Accessible name of the fit button (`showFit`). */
		fitToExtent: string;
	};
	const DEFAULTS: ZoomControlLabels = { mapZoom: 'Map zoom', zoomIn: 'Zoom in', zoomOut: 'Zoom out', fitToExtent: 'Fit to extent' };
</script>

<script lang="ts">
	import { useLabels } from './labels.js';
	import { Button } from '@ruckc/truss-ui';
	import type OLMap from 'ol/Map.js';
	import { moveMs, watchView, watchCoarse, cornerZone, rectDistance, type ControlPosition } from './util.js';

	let {
		map,
		reveal = 'always',
		showFit = false,
		extent,
		distance = 160,
		delta = 1,
		duration = 200,
		position = 'top-left',
		label,
		labels
	}: {
		/** The OpenLayers map this control drives (owned by your app). */
		map?: OLMap | null;
		/** `proximity` shows the buttons only while the pointer is within `distance` px of the map corner region the control sits in (or a button has focus); hidden on touch screens. The region runs from the map corner (set by `position`) to the control's far edges, so the buttons appear when the pointer approaches that corner from anywhere in the map, not only near the buttons. With `position="none"` it is the control's own box. */
		reveal?: 'always' | 'proximity';
		/** Add a button that fits the view to `extent`. */
		showFit?: boolean;
		/** Extent for the fit button, in the view projection. Defaults to the projection's extent. */
		extent?: [number, number, number, number];
		/** Reach of the reveal zone, in px from the corner region's nearest edge (default 160). */
		distance?: number;
		delta?: number;
		duration?: number;
		position?: ControlPosition;
		/** Accessible name of the control (default: "Map zoom"). */
		label?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<ZoomControlLabels>;
	} = $props();

	const L = useLabels('ZoomControl', DEFAULTS, () => labels);

	let root = $state<HTMLElement>();
	let zoom = $state(0);
	let canIn = $state(false);
	let canOut = $state(false);
	let near = $state(false);
	let focused = $state(false);
	let coarse = $state(false);

	const EPS = 1e-6; // zoom is derived from a resolution, so compare with a little slack
	const proximity = $derived(reveal === 'proximity');
	const shown = $derived(!proximity || near || focused);

	$effect(() => {
		if (!map) return;
		const m = map;
		return watchView(m, () => {
			const v = m.getView();
			zoom = v.getZoom() ?? 0;
			// the view's constraints (min/max zoom, the extent that must stay in view) decide what a step can still do
			canIn = v.getConstrainedZoom(zoom + delta)! > zoom + EPS;
			canOut = v.getConstrainedZoom(zoom - delta)! < zoom - EPS;
		});
	});
	$effect(() => (proximity ? watchCoarse((c) => (coarse = c)) : undefined));
	$effect(() => {
		if (!proximity || coarse) return;
		const move = (e: PointerEvent) => {
			const zone = cornerZone(root!.parentElement!.getBoundingClientRect(), root!.getBoundingClientRect(), position);
			near = e.pointerType !== 'touch' && rectDistance(zone, e.clientX, e.clientY) <= distance;
		};
		const leave = () => (near = false);
		document.addEventListener('pointermove', move);
		document.documentElement.addEventListener('pointerleave', leave);
		return () => {
			near = false;
			document.removeEventListener('pointermove', move);
			document.documentElement.removeEventListener('pointerleave', leave);
		};
	});

	// quick repeated clicks add up: while our own animation runs, the next step starts from its target
	let goal: number | undefined;
	const zoomBy = (d: number) => {
		const v = map!.getView();
		goal = (v.getAnimating() && goal !== undefined ? goal : zoom) + d;
		v.animate({ zoom: goal, duration: moveMs(duration) });
	};
	const fit = () => map!.getView().fit(extent ?? map!.getView().getProjection().getExtent(), { duration: moveMs(duration) });
</script>

<div
	class={['zc', { off: !shown }]}
	data-pos={position}
	bind:this={root}
	hidden={proximity && coarse}
	role="toolbar"
	aria-label={label ?? L.mapZoom}
	tabindex="-1"
	onfocusin={() => (focused = true)}
	onfocusout={() => (focused = false)}
>
	<Button variant="minimal" intent="neutral" size="sm" icon="plus" aria-label={L.zoomIn} disabled={!map || !canIn} onclick={() => zoomBy(delta)} />
	<Button variant="minimal" intent="neutral" size="sm" icon="minus" aria-label={L.zoomOut} disabled={!map || !canOut} onclick={() => zoomBy(-delta)} />
	{#if showFit}<Button variant="minimal" intent="neutral" size="sm" icon="expand" aria-label={L.fitToExtent} disabled={!map} onclick={fit} />{/if}
</div>

<style>
	/* the buttons sit at least 24px apart centre to centre (WCAG 2.5.8 spacing): 2px apart, 4px once compact makes them 20px (#292) */
	.zc { z-index: 3; display: flex; flex-direction: column; gap: max(2px, calc(24px - var(--tr-control-h-sm))); padding: 2px; width: max-content; background: var(--tr-surface-container-highest); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); box-shadow: var(--tr-elevation-2); transition: opacity 0.15s; outline: none; }
	.zc[hidden] { display: none; }
	.zc.off { opacity: 0; pointer-events: none; }
	.zc[data-pos='top-left'] { position: absolute; top: calc(8px + var(--trm-inset-top, 0px)); left: 8px; }
	.zc[data-pos='top-right'] { position: absolute; top: calc(8px + var(--trm-inset-top, 0px)); right: 8px; }
	.zc[data-pos='bottom-left'] { position: absolute; bottom: 8px; left: 8px; }
	.zc[data-pos='bottom-right'] { position: absolute; bottom: 8px; right: 8px; }
</style>
