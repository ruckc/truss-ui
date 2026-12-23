<script module lang="ts">
	export type AttributionLabels = {
		/** Accessible name of the attribution box. The attribution texts themselves (provider names such as "OpenStreetMap contributors") come from your layer sources and are not translated here. */
		attribution: string;
	};
	const DEFAULTS: AttributionLabels = { attribution: 'Map attribution' };
</script>

<script lang="ts">
	import { useLabels } from './labels.js';
	import type OLMap from 'ol/Map.js';
	import type { ControlPosition } from './util.js';

	let {
		map,
		position = 'bottom-right',
		labels
	}: {
		/** The OpenLayers map whose visible layers' source attributions are listed (owned by your app). */
		map?: OLMap | null;
		position?: ControlPosition;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<AttributionLabels>;
	} = $props();

	const L = useLabels('Attribution', DEFAULTS, () => labels);

	let items = $state<string[]>([]);

	$effect(() => {
		if (!map) { items = []; return; }
		const m = map;
		// the frame state rides on every render event; a render is requested so a map that already rendered reports at once
		const update = (e: any) => {
			const fs = e.frameState;
			const out = new Set<string>();
			for (const l of m.getAllLayers()) {
				if (!l.getVisible()) continue;
				const a = (l as any).getSource()?.getAttributions()?.(fs);
				for (const s of [a ?? []].flat() as string[]) out.add(s);
			}
			items = [...out];
		};
		m.on('rendercomplete', update);
		m.render();
		return () => m.un('rendercomplete', update);
	});
</script>

{#if items.length}
	<!-- Attribution strings come from your layer sources and may contain links, exactly as in OpenLayers' own control -->
	<div class="at" data-pos={position} aria-label={L.attribution}>
		{#each items as s (s)}<span>{@html s}</span>{/each}
	</div>
{/if}

<style>
	.at { z-index: 3; display: flex; flex-wrap: wrap; gap: 2px 10px; width: max-content; max-width: 70%; padding: 2px 10px; background: var(--tr-surface-container-highest); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-pill); font: var(--tr-text-xs) var(--tr-font-sans); color: var(--tr-on-surface-variant); }
	.at[data-pos='top-left'] { position: absolute; top: calc(8px + var(--trm-inset-top, 0px)); left: 8px; }
	.at[data-pos='top-right'] { position: absolute; top: calc(8px + var(--trm-inset-top, 0px)); right: 8px; }
	.at[data-pos='bottom-left'] { position: absolute; bottom: 8px; left: 8px; }
	.at[data-pos='bottom-right'] { position: absolute; bottom: 8px; right: 8px; }
	.at :global(a) { color: var(--tr-primary-text, var(--tr-primary)); }
</style>
