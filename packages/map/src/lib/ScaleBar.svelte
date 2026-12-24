<script module lang="ts">
	import { SCALE_DEFAULTS } from './util.js';

	export type ScaleBarLabels = {
		/** Accessible name of the scale: the description of its bars (see `description`). */
		scale: (description: string) => string;
		/** A bar's length in words, e.g. "1 mile", "2 kilometres". `unit` is the symbol (km, m, cm, mi, ft, in): the visible bars keep the symbols, only the spoken words are translated. */
		unit: (unit: string, value: number) => string;
		/** The representative fraction in words, e.g. "1 to 24,000"; `denominator` is already formatted. */
		ratio: (denominator: string) => string;
		/** The bars (each described by `unit`) and the ratio (described by `ratio`, when shown) as one sentence. */
		description: (bars: string[], ratio: string | undefined) => string;
	};
	const DEFAULTS: ScaleBarLabels = {
		scale: (description) => `Scale: ${description}`,
		...SCALE_DEFAULTS,
		description: (bars, ratio) => bars.join(', ') + (ratio ? `; ${ratio}` : '')
	};
</script>

<script lang="ts">
	import { useLabels } from './labels.js';
	import { cssvars } from './cssvars.js';
	import type OLMap from 'ol/Map.js';
	import type { getPointResolution } from 'ol/proj.js';
	import { watchView, scaleSegment, scaleTicks, scaleRatio, formatRatio, describeRatio, describeSegment, type ControlPosition, type ScaleSegment, type ScaleUnit } from './util.js';

	let {
		map,
		units = ['metric', 'imperial'],
		maxWidth = 120,
		position = 'bottom-left',
		variant = 'bar',
		showRatio = false,
		labels
	}: {
		/** The OpenLayers map this control reads (owned by your app). */
		map?: OLMap | null;
		/** One bar per unit system, top to bottom. */
		units?: ScaleUnit[];
		/** Longest a bar may be, in px. Lengths are 1, 2 or 5 times a power of ten, or ¼ / ½. */
		maxWidth?: number;
		position?: ControlPosition;
		/** `bar` is one bracketed bar per unit; `segmented` is a USGS-style bar of alternating dark and light segments with labels at 0, the inner boundaries and the end (2 or 4 segments, whichever keeps the labels apart). */
		variant?: 'bar' | 'segmented';
		/** Add a representative fraction line (`1 : 24,000`) above the bars. Computed from the view resolution at the map centre, assuming the OGC standard 0.28 mm CSS pixel, to 2 significant figures. */
		showRatio?: boolean;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<ScaleBarLabels>;
	} = $props();

	const L = useLabels('ScaleBar', DEFAULTS, () => labels);

	let segments = $state<ScaleSegment[]>([]);
	let ratio = $state<number>();
	const text = $derived(L.description(segments.map((s) => describeSegment(s, L.unit)), showRatio && ratio ? describeRatio(ratio, L.ratio) : undefined));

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
			const mpp = !resolve || res === undefined || !c ? undefined : resolve(v.getProjection(), res, c, 'm');
			segments = mpp === undefined ? [] : systems.map((u) => scaleSegment(mpp, max, u));
			ratio = mpp === undefined ? undefined : scaleRatio(mpp);
		};
		// OpenLayers is loaded on demand (never during server render); the bars appear once it has
		import('ol/proj.js').then((p) => { resolve = p.getPointResolution; refresh(); });
		return watchView(m, refresh);
	});
</script>

{#if segments.length}
	<div class={['sb', { segmented: variant === 'segmented' }]} data-pos={position} role="img" aria-label={L.scale(text)}>
		{#if showRatio && ratio}<div class="ratio">{formatRatio(ratio)}</div>{/if}
		{#each segments as s (s.unit)}
			{#if variant === 'segmented'}
				{const t = $derived(scaleTicks(s))}
				<div class="seg" {@attach cssvars(() => ({ 'width': `${s.width}px` }))}>
					<div class="track">{#each { length: t.count } as _, i}<span class={{ dark: i % 2 === 0 }}></span>{/each}</div>
					<div class="ticks">{#each t.ticks as k (k.pos)}<span {@attach cssvars(() => ({ 'left': `${k.pos * 100}%` }))}>{k.label}</span>{/each}</div>
				</div>
			{:else}
				<div class="bar" {@attach cssvars(() => ({ 'width': `${s.width}px` }))}>{s.label}</div>
			{/if}
		{/each}
	</div>
{/if}

<style>
	.sb { z-index: 3; display: flex; flex-direction: column; gap: 2px; width: max-content; padding: 4px 8px; background: var(--tr-surface-container-highest); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); font: var(--tr-text-xs) var(--tr-font-sans); color: var(--tr-on-surface-variant); pointer-events: none; }
	.sb[data-pos='top-left'] { position: absolute; top: calc(8px + var(--trm-inset-top, 0px)); left: 8px; }
	.sb[data-pos='top-right'] { position: absolute; top: calc(8px + var(--trm-inset-top, 0px)); right: 8px; }
	.sb[data-pos='bottom-left'] { position: absolute; bottom: 8px; left: 8px; }
	.sb[data-pos='bottom-right'] { position: absolute; bottom: 8px; right: 8px; }
	.sb.segmented { gap: 4px; padding-inline-end: 18px; }
	.ratio { font-weight: 600; }
	.seg { position: relative; padding-bottom: 1.4em; }
	.track { display: flex; height: 6px; border: 1px solid var(--tr-on-surface); box-sizing: border-box; }
	.track span { flex: 1; background: var(--tr-surface); }
	.track span.dark { background: var(--tr-on-surface); }
	.ticks { position: absolute; inset: 9px 0 0; line-height: 1.3; white-space: nowrap; }
	.ticks span { position: absolute; transform: translateX(-50%); }
	.bar { box-sizing: border-box; min-width: 8px; padding: 0 4px; border: 1.5px solid var(--tr-on-surface-variant); border-top: 0; line-height: 1.3; white-space: nowrap; }
</style>
