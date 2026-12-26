<script module lang="ts">
	import { FRAME_DEFAULTS, type ChartFrameLabels } from './ChartFrame.svelte';

	export type DonutChartLabels = ChartFrameLabels & {
		/** Name of the chart in its accessible name when there is no `title`. */
		name: string;
		/** Accessible name of the chart: its title (or `name`) and the hint that a table view exists. */
		tableHint: (name: string) => string;
		/** Text in the centre when `centerLabel` is not set (the total of the visible slices). */
		total: string;
		/** Name of the slice that folds the slices past the eighth. */
		other: string;
		/** Header of the slice-name column in the table view. */
		slice: string;
		/** Header of the value column in the table view. */
		value: string;
		/** Header of the percentage column in the table view. */
		share: string;
	};
	const DEFAULTS: DonutChartLabels = {
		...FRAME_DEFAULTS,
		name: 'Donut chart',
		tableHint: (name) => `${name}. A table view is available.`,
		total: 'Total',
		other: 'Other',
		slice: 'Slice',
		value: 'Value',
		share: 'Share'
	};
</script>

<script lang="ts">
	import { safeColor } from '@ruckc/truss-ui';
	import ChartFrame from './ChartFrame.svelte';
	import { useLabels } from './labels.js';
	import { watchFill } from './fill.js';
	import type { ChartSelection } from './types.js';
	import { activate, fmtValue, seriesColor, str, MAX_SERIES } from './util.js';

	let {
		slices,
		title,
		subtitle,
		size = 200,
		height,
		format = fmtValue,
		centerLabel,
		onselect,
		labels
	}: {
		/**
		 * The slices. `color` overrides a slice's palette slot: a CSS colour or `var(--…)` that passes `safeColor` (from `@ruckc/truss-ui`; anything else
		 * is ignored), used for the slice and its legend swatch. Custom colours bypass the validated palette, so contrast is yours to keep.
		 */
		slices: { name: string; value: number; color?: string }[];
		title?: string;
		subtitle?: string;
		/** Donut diameter in px (default 200). Capped to the available width when `height` is `'fill'`. */
		size?: number;
		/**
		 * Overrides `size`: a number sets the diameter in px, or `'fill'` sizes the donut to the container's height
		 * (and never wider than the container). `'fill'` measures the parent with a ResizeObserver, so the parent
		 * needs a definite height (e.g. `height: 360px`, or a grid/flex track with a fixed size). A parent with
		 * `height: auto` collapses to the 120px minimum.
		 */
		height?: number | 'fill';
		format?: (n: number) => string;
		/** Text under the figure in the centre when no slice is hovered (default: "Total"). */
		centerLabel?: string;
		/** Called with the slice (`category` = its name, `index` into `slices`, `value`) when it is clicked or activated with Enter / Space (slices are focusable). Also makes the table view's slice names buttons. Sets a pointer cursor on the slices. */
		onselect?: (d: ChartSelection) => void;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<DonutChartLabels>;
	} = $props();

	const L = useLabels('DonutChart', DEFAULTS, () => labels);

	let hidden = $state<string[]>([]);
	let active = $state<string | null>(null);

	// Past 8 slices, the tail folds into a muted "Other" — never a generated hue.
	const base = $derived.by(() => {
		const sorted = slices.map((s, i) => ({ ...s, i }));
		const colour = (s: { color?: string; i: number }) => safeColor(s.color) ?? seriesColor(s.i);
		if (sorted.length <= MAX_SERIES) return sorted.map((s) => ({ ...s, color: colour(s) }));
		const head = sorted.slice(0, MAX_SERIES - 1).map((s) => ({ ...s, color: colour(s) }));
		const rest = sorted.slice(MAX_SERIES - 1).reduce((a, s) => a + s.value, 0);
		return [...head, { name: L.other, value: rest, i: MAX_SERIES - 1, color: 'var(--tr-outline)' }];
	});
	const vis = $derived(base.filter((s) => !hidden.includes(s.name)));
	const total = $derived(vis.reduce((a, s) => a + s.value, 0));
	const items = $derived(base.map((s) => ({ name: s.name, color: s.color, hidden: hidden.includes(s.name) })));
	const toggle = (n: string) => (hidden = hidden.includes(n) ? hidden.filter((h) => h !== n) : [...hidden, n]);

	// height='fill': the svg = container height minus the frame's own chrome (title, legend, padding)
	let wrap = $state<HTMLElement>();
	let fillH = $state(200);
	const fill = $derived(height === 'fill');
	$effect(() => {
		if (!fill || !wrap) return;
		return watchFill(wrap, (h) => (fillH = h));
	});
	const diameter = (w: number) => (height === 'fill' ? Math.max(120, Math.min(fillH, w)) : (height ?? size));

	// geometry for a diameter of `size` px; built per render because 'fill' also depends on the available width
	const arcsFor = (size: number) => {
		const r = size / 2 - 6;
		const th = Math.max(14, size * 0.14);
		let a0 = -Math.PI / 2;
		return vis.map((s) => {
			const sweep = total ? (s.value / total) * Math.PI * 2 : 0;
			const a1 = a0 + sweep;
			const large = sweep > Math.PI ? 1 : 0;
			const R = r, ri = r - th;
			const pt = (rad: number, a: number) => `${size / 2 + rad * Math.cos(a)},${size / 2 + rad * Math.sin(a)}`;
			const d = sweep >= Math.PI * 2 - 1e-6
				? `M${pt(R, a0)}A${R},${R} 0 1 1 ${pt(R, a0 + Math.PI)}A${R},${R} 0 1 1 ${pt(R, a0)}M${pt(ri, a0)}A${ri},${ri} 0 1 0 ${pt(ri, a0 + Math.PI)}A${ri},${ri} 0 1 0 ${pt(ri, a0)}Z`
				: `M${pt(R, a0)}A${R},${R} 0 ${large} 1 ${pt(R, a1)}L${pt(ri, a1)}A${ri},${ri} 0 ${large} 0 ${pt(ri, a0)}Z`;
			a0 = a1;
			return { ...s, d };
		});
};
	const pick = (s: { name: string; value: number; i: number }) => onselect?.({ index: s.i, category: s.name, value: s.value });
	const focus = $derived(vis.find((s) => s.name === active));
	/** Share of the visible total; 0 (not NaN) when everything visible is 0. */
	const pct = (v: number) => (total ? Math.round((v / total) * 100) : 0);
	// built in script: interpolating in markup would add unreachable `?? ''` branches
	const sliceLabel = (a: { name: string; value: number }) => `${a.name}: ${str(format(a.value))} (${pct(a.value)}%)`;
</script>

{#snippet chart()}
<ChartFrame {title} {subtitle} {items} ontoggle={toggle} labels={{ chart: L.chart, table: L.table, legend: L.legend }}>
	{#snippet plot(w)}
		{const size = $derived(diameter(w))}
		{const arcs = $derived(arcsFor(size))}
		<div class="wrap">
			<svg data-plot width={size} height={size} role="img" aria-label={L.tableHint(title ?? L.name)}>
				{#each arcs as a (a.name)}
					<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
					<path
						role={onselect ? 'button' : 'img'} d={a.d} fill={a.color} fill-rule="evenodd" class={['slice', { act: !!onselect }]} data-dim={active != null && active !== a.name} tabindex="0"
						aria-label={sliceLabel(a)}
						onpointerenter={() => (active = a.name)} onpointerleave={() => (active = null)}
						onfocus={() => (active = a.name)} onblur={() => (active = null)}
						onclick={onselect && (() => pick(a))}
						onkeydown={onselect && activate(() => pick(a))}
					/>
				{/each}
				<text class="big" x={size / 2} y={size / 2 - 2} text-anchor="middle">{format(focus?.value ?? total)}</text>
				<text class="small" x={size / 2} y={size / 2 + 16} text-anchor="middle">
					{focus ? `${focus.name} · ${pct(focus.value)}%` : (centerLabel ?? L.total)}
				</text>
			</svg>
		</div>
	{/snippet}

	{#snippet table()}
		<table>
			<thead><tr><th>{L.slice}</th><th>{L.value}</th><th>{L.share}</th></tr></thead>
			<tbody>
				{#each base as s}<tr><td>{#if onselect}<button type="button" class="act" onclick={() => pick(s)}>{s.name}</button>{:else}{s.name}{/if}</td><td>{format(s.value)}</td><td>{`${Math.round((s.value / (base.reduce((a, q) => a + q.value, 0) || 1)) * 100)}%`}</td></tr>{/each}
			</tbody>
		</table>
	{/snippet}
</ChartFrame>
{/snippet}

{#if fill}
	<div class="fillwrap" bind:this={wrap}>{@render chart()}</div>
{:else}
	{@render chart()}
{/if}

<style>
	.fillwrap { height: 100%; min-height: 0; overflow: hidden; }
	.wrap { display: flex; justify-content: center; padding: 8px 0; }
	/* 2px surface gap between adjacent fills */
	.slice { stroke: var(--tr-surface-container-low); stroke-width: 2; outline: none; transition: opacity var(--tr-dur-fast) var(--tr-ease); }
	.slice.act { cursor: pointer; }
	.slice[data-dim='true'] { opacity: 0.4; }
	.slice:focus-visible { stroke: var(--tr-on-surface); }
	.big { fill: var(--tr-on-surface); font-size: 22px; font-weight: 700; font-variant-numeric: tabular-nums; }
	.small { fill: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); }
</style>
