<script lang="ts">
	import Sparkline from './Sparkline.svelte';
	import { fmtValue } from './util.js';

	let {
		label,
		value,
		format,
		delta,
		deltaLabel = 'vs previous',
		deltaGoodDirection = 'up',
		spark,
		size = 'md'
	}: {
		label: string;
		value: number | string;
		/** Formats a numeric `value` (default: grouped, max 2 decimals). */
		format?: (n: number) => string;
		/** Change vs the previous period, in percent (4.2 means +4.2%). */
		delta?: number;
		deltaLabel?: string;
		/** Which direction of change is good: picks the success or danger colour. The arrow and signed text carry the meaning without colour. */
		deltaGoodDirection?: 'up' | 'down';
		/** Recent values for a trailing trend line. */
		spark?: number[];
		/** `'auto'` makes the tile a width-based size container: the value size and padding follow the tile's width (`cqi`, clamped to 20-56px), so it needs no fixed size in a grid cell; it ignores height so it never collapses. `'sm'` uses `--tr-text-xl` for the value and tighter padding. The value size can also be set from outside with the `--trc-stat-value-size` custom property (default 28px). */
		size?: 'sm' | 'md' | 'auto';
	} = $props();

	const shown = $derived(typeof value === 'number' ? (format ?? fmtValue)(value) : value);
	const dir = $derived(delta == null || delta === 0 ? 'flat' : delta > 0 ? 'up' : 'down');
	const tone = $derived(dir === 'flat' ? 'neutral' : dir === deltaGoodDirection ? 'good' : 'bad');
	const signed = (d: number) => `${d > 0 ? '+' : d < 0 ? '−' : ''}${fmtValue(Math.abs(d))}%`;
	// built in script: interpolating in markup would add an unreachable `?? ''` branch
	const deltaClass = $derived(`delta ${tone}`);
	const summary = $derived(
		`${label}: ${shown}.` +
			(delta == null ? '' : dir === 'flat' ? ` No change ${deltaLabel}.` : ` ${dir === 'up' ? 'Up' : 'Down'} ${fmtValue(Math.abs(delta))}% ${deltaLabel}, ${tone === 'good' ? 'favourable' : 'unfavourable'}.`) +
			(spark && spark.length > 1 ? ` Trend over ${spark.length} points, from ${fmtValue(spark[0])} to ${fmtValue(spark.at(-1)!)}.` : '')
	);
</script>

<div class="host" class:auto={size === 'auto'}>
<div class="tile" class:sm={size === 'sm'} role="group" aria-label={summary}>
	<div class="label" aria-hidden="true">{label}</div>
	<div class="row" aria-hidden="true">
		<div class="value">{shown}</div>
		{#if spark && spark.length > 1}<Sparkline values={spark} {label} />{/if}
	</div>
	{#if delta != null}
		<div class={deltaClass} data-dir={dir} aria-hidden="true">
			<svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
				{#if dir === 'up'}<path d="M6 10V2M2.5 5.5 6 2l3.5 3.5" />{:else if dir === 'down'}<path d="M6 2v8M2.5 6.5 6 10l3.5-3.5" />{:else}<path d="M2 6h8" />{/if}
			</svg>
			<b>{signed(delta)}</b><span class="vs">{deltaLabel}</span>
		</div>
	{/if}
</div>
</div>

<style>
	.host { display: contents; }
	.host.auto { display: block; container-type: inline-size; height: 100%; min-width: 0; }
	.auto .tile { box-sizing: border-box; height: 100%; padding: clamp(8px, 4cqi, 20px) clamp(12px, 5cqi, 24px); gap: clamp(2px, 1.5cqi, 8px); }
	.auto .value { font-size: var(--trc-stat-value-size, clamp(20px, 11cqi, 56px)); }
	.tile { display: flex; flex-direction: column; gap: 4px; padding: 12px 16px; background: var(--tr-surface-container-low); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); color: var(--tr-on-surface); font-family: var(--tr-font-sans); }
	.tile.sm { padding: 8px 12px; gap: 2px; }
	.tile.sm .value { font-size: var(--trc-stat-value-size, var(--tr-text-xl)); }
	.label { color: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); font-weight: 600; }
	.row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 12px; }
	.value { font-size: var(--trc-stat-value-size, 28px); font-weight: 700; line-height: 1.2; font-variant-numeric: tabular-nums; }
	.delta { display: inline-flex; align-items: center; gap: 4px; font-size: var(--tr-text-sm); font-variant-numeric: tabular-nums; }
	.delta.good { color: var(--tr-success); }
	.delta.bad { color: var(--tr-danger); }
	.delta.neutral { color: var(--tr-on-surface-variant); }
	.vs { color: var(--tr-on-surface-variant); }
</style>
