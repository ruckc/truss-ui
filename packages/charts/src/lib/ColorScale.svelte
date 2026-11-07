<script lang="ts">
	import { gradientFrom, type ScaleKind } from './util.js';

	let {
		low,
		high,
		mid,
		caption,
		label,
		palette = 'sequential',
		vertical = false,
		size = 200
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
		/** Bar runs bottom (low) to top (high) instead of left to right. */
		vertical?: boolean;
		/** Bar length in px. */
		size?: number;
	} = $props();

	const name = $derived(label ?? `${caption ? `${caption}: ` : ''}${low} to ${high}`);
	const bg = $derived(gradientFrom(palette, vertical ? 'to top' : 'to right'));
	const ends = $derived(vertical ? [high, low] : [low, high]);
</script>

<figure class="cs" class:vertical role="img" aria-label={name} style:--size="{size}px">
	{#if caption}<figcaption>{caption}</figcaption>{/if}
	<div class="body">
		<div class="bar" style:background={bg}></div>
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
