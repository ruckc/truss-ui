<script module lang="ts">
	export type ColorScaleLabels = {
		/** Accessible name when `label` is not set: the visible `caption` (undefined when there is none) and the two ends, e.g. "Error rate: 0% to 40+%". */
		name: (caption: string | undefined, low: string, high: string) => string;
	};
	const DEFAULTS: ColorScaleLabels = { name: (caption, low, high) => `${caption ? `${caption}: ` : ''}${low} to ${high}` };
</script>

<script lang="ts">
	import { useLabels } from './labels.js';
	import { cssvars } from './cssvars.js';
	import { isSafeCssValue, safeColor } from '@ruckc/truss-ui';
	import SsrStyle from './SsrStyle.svelte';
	const uid = $props.id();
	import { gradientFrom, type ScaleKind } from './util.js';

	let {
		low,
		high,
		mid,
		caption,
		label,
		palette = 'sequential',
		gradient,
		stops,
		vertical = false,
		size = 200,
		labels
	}: {
		/** Label at the low end, e.g. `0%`. */
		low: string;
		/** Label at the high end, e.g. `40+%`. */
		high: string;
		/** Optional label at the midpoint (the neutral stop of a diverging scale). */
		mid?: string;
		/** Visible caption above the bar (horizontal) or beside it (vertical). */
		caption?: string;
		/** Accessible name. Defaults to "caption: low to high", e.g. "Error rate: 0% to 40+%". */
		label?: string;
		/** Which palette ramp to draw; match the ramp your marks use. */
		palette?: ScaleKind;
		/**
		 * Any CSS gradient (e.g. `linear-gradient(to right, #fff, #06c)`), drawn exactly as given: write the
		 * direction yourself (`to top` for a `vertical` bar). Takes precedence over `stops` and `palette`. A value with `;`, braces, quotes, a
		 * backslash, `url(` or the like is ignored (`isSafeCssValue` from `@ruckc/truss-ui`).
		 */
		gradient?: string;
		/**
		 * Colours from the low end to the high end, evenly spaced, e.g. `['#fff', '#06c', '#003']`. Built into a
		 * linear gradient that runs in the bar's direction (`vertical` runs bottom to top). Colours may be any CSS
		 * colour or `var(--token)` that passes `safeColor` (from `@ruckc/truss-ui`; others are dropped). Takes precedence over `palette`; ignored
		 * when `gradient` is set, or with fewer than two valid stops.
		 */
		stops?: string[];
		/** Bar runs bottom (low) to top (high) instead of left to right. */
		vertical?: boolean;
		/** Bar length in px. */
		size?: number;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<ColorScaleLabels>;
	} = $props();

	const L = useLabels('ColorScale', DEFAULTS, () => labels);
	const name = $derived(label ?? L.name(caption, low, high));
	// precedence: gradient > stops (2 or more) > palette
	const bg = $derived.by(() => {
		const dir = vertical ? 'to top' : 'to right';
		// app data goes into the server-rendered stylesheet: a gradient that could end the rule or load a resource, or a stop that is not a
		// colour (`safeColor`), is ignored as if not given
		if (gradient && isSafeCssValue(gradient)) return gradient;
		const ok = (stops ?? []).map(safeColor).filter((c) => c != null);
		if (ok.length > 1) return `linear-gradient(${dir}, ${ok.join(', ')})`;
		return gradientFrom(palette, dir);
	});
	const ends = $derived(vertical ? [high, low] : [low, high]);
</script>

<SsrStyle {uid} rules={{ '': `--size:${size}px`, ' .bar': `background:${bg}` }} />
<figure class={['cs', { vertical }]} role="img" aria-label={name} data-sv={uid} {@attach cssvars(() => ({ '--size': `${size}px` }))}>
	{#if caption}<figcaption>{caption}</figcaption>{/if}
	<div class="body">
		<div class="bar" {@attach cssvars(() => ({ background: bg }))}></div>
		<div class="ends" aria-hidden="true">
			<span>{ends[0]}</span>
			{#if mid}<span>{mid}</span>{/if}
			<span>{ends[1]}</span>
		</div>
	</div>
</figure>

<style>
	.cs { margin: 0; display: inline-flex; flex-direction: column; gap: 4px; font-size: var(--tr-text-xs); color: var(--tr-on-surface-variant); }
	figcaption { font-weight: 600; color: var(--tr-on-surface); }
	.body { display: flex; flex-direction: column; gap: 3px; }
	.bar { width: var(--size); height: 10px; border-radius: 3px; border: 1px solid var(--tr-outline-variant); box-sizing: border-box; }
	.ends { display: flex; justify-content: space-between; font-variant-numeric: tabular-nums; }
	.vertical { flex-direction: row; align-items: stretch; gap: 8px; }
	.vertical .body { flex-direction: row; gap: 6px; }
	.vertical .bar { width: 10px; height: var(--size); }
	.vertical .ends { flex-direction: column; }
</style>
