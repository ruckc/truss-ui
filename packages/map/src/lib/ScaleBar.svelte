<script lang="ts">
	import type OLMap from 'ol/Map.js';
	import type { getPointResolution } from 'ol/proj.js';
	import { watchView, scaleSegment, type ControlPosition, type ScaleSegment, type ScaleUnit } from './util.js';

	let {
		map,
		units = ['metric', 'imperial'],
		maxWidth = 120,
		position = 'bottom-left'
	}: {
		/** The OpenLayers map this control reads (owned by your app). */
		map?: OLMap | null;
		/** One bar per unit system, top to bottom. */
		units?: ScaleUnit[];
		/** Longest a bar may be, in px. Lengths are 1, 2 or 5 times a power of ten, or ¼ / ½. */
		maxWidth?: number;
		position?: ControlPosition;
	} = $props();

	let segments = $state<ScaleSegment[]>([]);
	const text = $derived(segments.map((s) => s.label).join(', '));

	$effect(() => {
		if (!map) { segments = []; return; }
		const m = map;
		const systems = units;
		const max = maxWidth;
		let resolve: typeof getPointResolution | undefined;
		const refresh = () => {
			const v = m.getView();
			const res = v.getResolution();
			const c = v.getCenter();
			segments = !resolve || res === undefined || !c ? [] : systems.map((u) => scaleSegment(resolve!(v.getProjection(), res, c, 'm'), max, u));
		};
		// OpenLayers is loaded on demand (never during server render); the bars appear once it has
		import('ol/proj.js').then((p) => { resolve = p.getPointResolution; refresh(); });
		return watchView(m, refresh);
	});
</script>

{#if segments.length}
	<div class="sb" data-pos={position} role="img" aria-label={`Scale: ${text}`}>
		{#each segments as s (s.unit)}
			<div class="bar" style:width={`${s.width}px`}>{s.label}</div>
		{/each}
	</div>
{/if}

<style>
	.sb { z-index: 3; display: flex; flex-direction: column; gap: 2px; width: max-content; padding: 4px 8px; background: var(--tr-surface-container-highest); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); font: var(--tr-text-xs) var(--tr-font-sans); color: var(--tr-on-surface-variant); pointer-events: none; }
	.sb[data-pos='top-left'] { position: absolute; top: 8px; left: 8px; }
	.sb[data-pos='top-right'] { position: absolute; top: 8px; right: 8px; }
	.sb[data-pos='bottom-left'] { position: absolute; bottom: 8px; left: 8px; }
	.sb[data-pos='bottom-right'] { position: absolute; bottom: 8px; right: 8px; }
	.bar { box-sizing: border-box; min-width: 8px; padding: 0 4px; border: 1.5px solid var(--tr-on-surface-variant); border-top: 0; line-height: 1.3; white-space: nowrap; }
</style>
