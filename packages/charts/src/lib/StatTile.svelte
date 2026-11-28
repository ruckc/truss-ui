<script module lang="ts">
	export type StatTileLabels = {
		/** Start of the accessible name: the tile's label and its value. */
		value: (label: string, value: string) => string;
		/** Comparison text when `deltaLabel` is not set. */
		vsPrevious: string;
		/** Accessible text when the change is zero: `deltaLabel` is the comparison text. */
		noChange: (deltaLabel: string) => string;
		/** Accessible text for a change: its direction, its size in percent (a number, without the sign), the comparison text, and whether it is the good direction. */
		change: (up: boolean, percent: string, deltaLabel: string, favourable: boolean) => string;
		/** Accessible text for the trend line: how many values, the first and the last. */
		trend: (count: number, from: string, to: string) => string;
	};
	const DEFAULTS: StatTileLabels = {
		value: (label, value) => `${label}: ${value}.`,
		vsPrevious: 'vs previous',
		noChange: (deltaLabel) => `No change ${deltaLabel}.`,
		change: (up, percent, deltaLabel, favourable) => `${up ? 'Up' : 'Down'} ${percent}% ${deltaLabel}, ${favourable ? 'favourable' : 'unfavourable'}.`,
		trend: (count, from, to) => `Trend over ${count} points, from ${from} to ${to}.`
	};
</script>

<script lang="ts">
	import { onMount } from 'svelte';
	import { useLabels } from './labels.js';
	import Sparkline from './Sparkline.svelte';
	import { fmtValue } from './util.js';

	let {
		label,
		value,
		format,
		delta,
		deltaLabel: deltaLabelProp,
		deltaGoodDirection = 'up',
		spark,
		size = 'md',
		featured = false,
		labels
	}: {
		label: string;
		value: number | string;
		/** Formats a numeric `value` (default: grouped, max 2 decimals). */
		format?: (n: number) => string;
		/** Change vs the previous period, in percent (4.2 means +4.2%). */
		delta?: number;
		/** Comparison text next to the change (default: "vs previous"). */
		deltaLabel?: string;
		/** Which direction of change is good: picks the success or danger colour. The arrow and signed text carry the meaning without colour. */
		deltaGoodDirection?: 'up' | 'down';
		/** Recent values for a trailing trend line. */
		spark?: number[];
		/** `'auto'` makes the tile a width-based size container: the value size and padding follow the tile's width (`cqi`, clamped to 20-56px), so it needs no fixed size in a grid cell; it ignores height so it never collapses. `'sm'` uses `--tr-text-xl` for the value and tighter padding. The value size can also be set from outside with the `--trc-stat-value-size` custom property (default 28px). */
		size?: 'sm' | 'md' | 'auto';
		/** The headline number of a row of tiles: a tinted tile (the primary container in classic; a theme may give it a gradient and a glow through the `--tr-stat-featured-*` hooks) whose trend line follows its text colour. */
		featured?: boolean;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<StatTileLabels>;
	} = $props();

	const L = useLabels('StatTile', DEFAULTS, () => labels);
	const deltaLabel = $derived(deltaLabelProp ?? L.vsPrevious);

	const shown = $derived(typeof value === 'number' ? (format ?? fmtValue)(value) : value);

	// The opt-in count-up of the load orchestration (--tr-load-dur, 0s unless a theme sets it; none under reduced motion): the visible
	// number runs from 0 to the value once, on mount. Only the aria-hidden digits move: the tile's accessible name (the summary) carries
	// the final value from the start, and the server renders it too. The clock is a Web Animation, so anything that waits for the page's
	// animations to finish (a screenshot, a test) sees the final number.
	let valueEl = $state<HTMLElement>();
	let counting = $state<{ to: number; text: string } | null>(null);
	const display = $derived(counting && counting.to === value ? counting.text : shown);
	const toMs = (t: string) => (/ms\s*$/.test(t) ? 1 : 1000) * parseFloat(t);
	onMount(() => {
		if (typeof value !== 'number') return;
		const cs = getComputedStyle(valueEl!);
		const dur = toMs(cs.getPropertyValue('--_load')) * Number(cs.getPropertyValue('--tr-motion-distance'));
		if (!(dur > 0)) return;
		// the stagger (#294): the count-up waits for the tile's rise to start (the tile's animation-delay, 0s unless a theme staggers)
		const delay = toMs(getComputedStyle(valueEl!.closest('.tile')!).animationDelay);
		const to = value;
		const fmt = format ?? fmtValue;
		const dec = (String(to).split('.')[1] ?? '').length;
		let clock: Animation;
		try {
			clock = valueEl!.animate(null, { duration: dur, delay, fill: 'backwards', easing: cs.getPropertyValue('--_load-ease').trim() });
		} catch {
			clock = valueEl!.animate(null, { duration: dur, delay, fill: 'backwards', easing: 'ease-out' }); // an easing the Web Animations API does not take
		}
		let raf = 0;
		const step = () => {
			counting = { to, text: fmt(Number((to * (clock.effect!.getComputedTiming().progress ?? 1)).toFixed(dec))) };
			raf = requestAnimationFrame(step);
		};
		const done = () => { cancelAnimationFrame(raf); counting = null; };
		clock.finished.then(done, done);
		step();
		return () => clock.cancel();
	});
	const dir = $derived(delta == null || delta === 0 ? 'flat' : delta > 0 ? 'up' : 'down');
	const tone = $derived(dir === 'flat' ? 'neutral' : dir === deltaGoodDirection ? 'good' : 'bad');
	const signed = (d: number) => `${d > 0 ? '+' : d < 0 ? '−' : ''}${fmtValue(Math.abs(d))}%`;
	// built in script: interpolating in markup would add an unreachable `?? ''` branch
	const deltaClass = $derived(`delta ${tone}`);
	const summary = $derived(
		[
			L.value(label, String(shown)),
			delta == null ? '' : dir === 'flat' ? L.noChange(deltaLabel) : L.change(dir === 'up', fmtValue(Math.abs(delta)), deltaLabel, tone === 'good'),
			spark && spark.length > 1 ? L.trend(spark.length, fmtValue(spark[0]), fmtValue(spark.at(-1)!)) : ''
		]
			.filter(Boolean)
			.join(' ')
	);
</script>

<div class="host" class:auto={size === 'auto'}>
<div class="tile" class:sm={size === 'sm'} class:featured role="group" aria-label={summary}>
	<div class="label" aria-hidden="true">{label}</div>
	<div class="row" aria-hidden="true">
		<div class="value" bind:this={valueEl}>{display}</div>
		{#if spark && spark.length > 1}<Sparkline values={spark} {label} color={featured ? 'currentColor' : undefined} />{/if}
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
	/* the opt-in stagger (#294): a tile's place among its siblings (capped at the 8th) times --tr-stagger-step delays its rise and count-up */
	.host:nth-child(2) { --_i: 1; }
	.host:nth-child(3) { --_i: 2; }
	.host:nth-child(4) { --_i: 3; }
	.host:nth-child(5) { --_i: 4; }
	.host:nth-child(6) { --_i: 5; }
	.host:nth-child(7) { --_i: 6; }
	.host:nth-child(n + 8) { --_i: 7; }
	.host.auto { display: block; container-type: inline-size; height: 100%; min-width: 0; }
	.auto .tile { box-sizing: border-box; height: 100%; padding: clamp(8px, 4cqi, 20px) clamp(12px, 5cqi, 24px); gap: clamp(2px, 1.5cqi, 8px); }
	.auto .value { font-size: var(--trc-stat-value-size, clamp(20px, 11cqi, 56px)); }
	.tile { display: flex; flex-direction: column; gap: 4px; padding: 12px 16px; background: var(--tr-stat-tile-bg, var(--tr-surface-container-low)); border: 1px solid var(--tr-stat-tile-border-color, var(--tr-outline-variant)); border-radius: var(--tr-radius-card, var(--tr-radius-md)); box-shadow: var(--tr-stat-tile-shadow, none); color: var(--tr-on-surface); font-family: var(--tr-font-sans); }
	/* the opt-in entry rise (--tr-rise-dur, 0s unless a theme sets it): a fade and a short rise that always ends on the tile at rest; none
	   under reduced motion (× --tr-motion-distance), and none inside a container that rises itself (a Dashboard widget) */
	.tile {
		animation: tr-stat-rise calc(var(--tr-rise-dur, 0s) * var(--tr-motion-distance)) var(--tr-load-ease, var(--tr-ease)) calc(var(--tr-stagger-step, 0s) * var(--_i, 0) * var(--tr-motion-distance)) backwards;
	}
	:global([data-tr-rise]) .tile { animation-name: none; }
	@keyframes tr-stat-rise { from { opacity: 0; translate: 0 calc(14px * var(--tr-motion-distance)); } }
	.tile.featured {
		background-color: var(--tr-stat-featured-bg, var(--tr-primary-container)); background-image: var(--tr-stat-featured-image, none);
		border-color: var(--tr-stat-featured-border-color, transparent); box-shadow: var(--tr-stat-featured-shadow, none); color: var(--tr-stat-featured-color, var(--tr-on-primary-container));
	}
	.featured .label, .featured .vs, .featured .delta.good, .featured .delta.bad, .featured .delta.neutral { color: inherit; }
	.tile.featured:not(.sm) .value { font-size: var(--tr-stat-featured-value-size, var(--trc-stat-value-size, 28px)); }
	.auto .tile.featured .value { font-size: var(--tr-stat-featured-value-size, var(--trc-stat-value-size, clamp(20px, 11cqi, 56px))); }
	.tile.sm { padding: 8px 12px; gap: 2px; }
	.tile.sm .value { font-size: var(--trc-stat-value-size, var(--tr-text-xl)); }
	.label { color: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); font-weight: 600; }
	.row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 12px; }
	.value { --_load: var(--tr-load-dur, 0s); --_load-ease: var(--tr-load-ease, var(--tr-ease)); font-size: var(--trc-stat-value-size, 28px); font-family: var(--tr-font-display, inherit); font-weight: var(--tr-display-weight, 700); font-variation-settings: var(--tr-display-axes, normal); line-height: 1.2; font-variant-numeric: tabular-nums; }
	.delta { display: inline-flex; align-items: center; gap: 4px; font-size: var(--tr-text-sm); font-variant-numeric: tabular-nums; }
	.delta.good { color: var(--tr-success); }
	.delta.bad { color: var(--tr-danger); }
	.delta.neutral { color: var(--tr-on-surface-variant); }
	.vs { color: var(--tr-on-surface-variant); }
</style>
