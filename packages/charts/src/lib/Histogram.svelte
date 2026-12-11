<script module lang="ts">
	import { FRAME_DEFAULTS, type ChartFrameLabels } from './ChartFrame.svelte';

	export type HistogramLabels = ChartFrameLabels & {
		/** Name of the chart in its accessible name when there is no `title`. */
		name: string;
		/** Accessible name of the chart: its title (or `name`) and the keyboard instructions. */
		keys: (name: string) => string;
		/** Tooltip line: the bin's share of all values, `share` a whole percentage. */
		shareOf: (share: number, total: number) => string;
		/** Header of the range column in the table view. */
		range: string;
		/** Header of the count column in the table view. */
		count: string;
		/** Header of the percentage column in the table view. */
		share: string;
	};
	const DEFAULTS: HistogramLabels = {
		...FRAME_DEFAULTS,
		name: 'Histogram',
		keys: (name) => `${name}. Arrow keys move between bins, Enter selects a bin, Escape clears the selection.`,
		shareOf: (share, total) => `${share}% of ${total}`,
		range: 'Range',
		count: 'Count',
		share: 'Share'
	};
</script>

<script lang="ts">
	import { startDrag } from '@ruckc/truss-ui';
	import ChartFrame from './ChartFrame.svelte';
	import { useLabels } from './labels.js';
	import { watchFill } from './fill.js';
	import Tooltip from './Tooltip.svelte';
	import type { ChartSelection } from './types.js';
	import { themeNumber } from './themevar.js';
	import { axisProbe, ESTIMATE, everyAxis, type Measure, type RotateOption, type TickContext } from './axis-ticks.js';
	import { activate, barPath, fmtAxis, fmtValue, linear, niceTicks, seriesColor, str } from './util.js';

	let {
		values,
		bins = 'auto',
		domain,
		title,
		subtitle,
		height = 240,
		color = seriesColor(0),
		xFormat = fmtValue,
		range = $bindable(null),
		onbrush,
		onselect,
		minLabelGap = 10,
		maxTicks,
		tickFormat,
		ticks: tickValues,
		rotateLabels = false,
		labels
	}: {
		values: number[];
		/** Approximate bin count, or 'auto' (Sturges). Edges snap to nice numbers. */
		bins?: number | 'auto';
		domain?: [number, number];
		title?: string;
		subtitle?: string;
		/**
		 * Plot height in px (default 240), or `'fill'` to size to the container's height. `'fill'` measures the
		 * parent with a ResizeObserver, so the parent needs a definite height (e.g. `height: 360px`, or a grid/flex
		 * track with a fixed size). A parent with `height: auto` collapses to the 120px minimum.
		 */
		height?: number | 'fill';
		color?: string;
		xFormat?: (n: number) => string;
		/** Brushed selection [from, to] on the value axis (snaps to bin edges). Drag to select, click to clear. */
		range?: [number, number] | null;
		onbrush?: (range: [number, number] | null) => void;
		/** Called with the bin (`index`, `x0` / `x1` = its range, `x` = `x0`, `value` = its count) when a bin is clicked (a click without drag, which still clears the brush) or Enter / Space is pressed on the bin reached with the arrow keys (Enter still brushes it too). Also makes the table view's ranges buttons. Sets a pointer cursor on the plot. */
		onselect?: (d: ChartSelection) => void;
		/** Least space (px) between two x-axis labels; the bin edges labelled thin out (every Nth) until they keep it. Default 10. */
		minLabelGap?: number;
		/** Most x-axis labels to show (after the fit by width). */
		maxTicks?: number;
		/** Text of an x-axis label (a bin edge); `ctx.interval` is `{ kind: 'category', every }`, every Nth edge labelled. Default: `xFormat`. */
		tickFormat?: (x: number, ctx: TickContext) => string;
		/** Exact x-axis ticks (values on the axis), drawn as given instead of the automatic choice. */
		ticks?: number[];
		/** Opt-in fallback: `true` draws the x labels at -45°; `'auto'` only when level labels would have to thin out. Default `false`. */
		rotateLabels?: RotateOption;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<HistogramLabels>;
	} = $props();

	const L = useLabels('Histogram', DEFAULTS, () => labels);
	/** The x-axis label measure: an estimate until the probe in the svg is mounted, then the real font. */
	let measure = $state<Measure>(ESTIMATE);

	let hover = $state<number | null>(null);
	/** Corner radius of a bar's data end: the --tr-chart-bar-radius hook (a square-bar theme sets 0), read at the plot. */
	let barRadius = $state(4);
	let drag = $state<{ a: number; b: number } | null>(null);
	let stop: (() => void) | undefined; // the running brush, abandoned if the chart unmounts mid-drag
	$effect(() => () => stop?.());

	const clean = $derived(values.filter((v) => Number.isFinite(v)));
	const want = $derived(bins === 'auto' ? Math.min(60, Math.max(5, Math.ceil(Math.log2(Math.max(clean.length, 1)) + 1))) : bins);
	const ext = $derived<[number, number]>(domain ?? [Math.min(...clean, 0), Math.max(...clean, 1)]);
	const grid = $derived(niceTicks(ext[0], ext[1], want));
	const edges = $derived(grid.ticks);
	const nb = $derived(Math.max(1, edges.length - 1));
	const step = $derived((grid.max - grid.min) / nb);
	const counts = $derived.by(() => {
		const c = new Array(nb).fill(0);
		for (const v of clean) {
			if (v < grid.min || v > grid.max) continue;
			c[Math.min(nb - 1, Math.floor((v - grid.min) / step))]++;
		}
		return c as number[];
	});
	const yScale = $derived(niceTicks(0, Math.max(...counts, 1), 5));
	const total = $derived(counts.reduce((a, b) => a + b, 0));

	const sel = $derived(drag ? ([Math.min(drag.a, drag.b), Math.max(drag.a, drag.b)] as [number, number]) : range);

	function set(r: [number, number] | null) {
		range = r;
		onbrush?.(r);
	}
	const pick = (i: number) => onselect?.({ index: i, x: edges[i], x0: edges[i], x1: edges[i + 1], value: counts[i] });
	// built in script: interpolating in markup would add unreachable `?? ''` branches
	const share = (c: number) => (total ? Math.round((c / total) * 100) : 0);
	const span = (i: number) => `${str(xFormat(edges[i]))} – ${str(xFormat(edges[i + 1]))}`;
	const snapLo = (v: number) => grid.min + Math.floor((v - grid.min) / step + 1e-9) * step;
	const snapHi = (v: number) => grid.min + Math.ceil((v - grid.min) / step - 1e-9) * step;

	// height='fill': plot = container height minus the frame's own chrome (title, legend, key, padding)
	let wrap = $state<HTMLElement>();
	let fillH = $state(240);
	const fill = $derived(height === 'fill');
	const H = $derived(height === 'fill' ? fillH : height);
	$effect(() => {
		if (!fill || !wrap) return;
		return watchFill(wrap, (h) => (fillH = h));
	});
</script>

{#snippet chart()}
<ChartFrame {title} {subtitle} labels={{ chart: L.chart, table: L.table, legend: L.legend }}>
	{#snippet plot(w)}
		{@const height = H}
		{@const X = linear(grid.min, grid.max, 46, w - 12)}
		{@const ax = everyAxis(edges, { pos: X, measure, lo: 0, hi: w, gap: minLabelGap, maxTicks, rotate: rotateLabels, ticks: tickValues, startEvery: edges.length > 12 ? Math.ceil(edges.length / 8) : 1, format: (v, c) => str(tickFormat ? tickFormat(v, c) : xFormat(v)) })}
		{@const m = { top: 12, right: 12, bottom: Math.max(28, ax.extent), left: 46 }}
		{@const Y = linear(yScale.min, yScale.max, height - m.bottom, m.top)}
		{@const bw = Math.max(2, (X(grid.min + step) - X(grid.min)) - 2)}
		{@const toVal = (px: number) => grid.min + ((px - m.left) / (w - m.left - m.right)) * (grid.max - grid.min)}

		<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
		<svg
			data-plot width={w} {height} role="group" tabindex="0"
			{@attach themeNumber('--tr-chart-bar-radius', (v) => (barRadius = v ?? 4))}
			aria-label={L.keys(title ?? L.name)}
			onpointerleave={() => (hover = null)}
			onblur={() => (hover = null)}
			onkeydown={(e) => {
				if (e.key === 'ArrowRight') hover = Math.min(nb - 1, (hover ?? -1) + 1);
				else if (e.key === 'ArrowLeft') hover = Math.max(0, (hover ?? nb) - 1);
				else if (e.key === ' ' && onselect && hover != null) pick(hover);
				else if (e.key === 'Enter' && hover != null) { if (onselect) pick(hover); set(e.shiftKey && range ? [Math.min(range[0], edges[hover]), Math.max(range[1], edges[hover + 1])] : [edges[hover], edges[hover + 1]]); }
				else if (e.key === 'Escape') set(null);
				else return;
				e.preventDefault();
			}}
		>
			{#each yScale.ticks as t}
				<line class="grid" x1={m.left} x2={w - m.right} y1={Y(t)} y2={Y(t)} />
				<text class="tick" x={m.left - 8} y={Y(t)} text-anchor="end" dominant-baseline="middle">{fmtAxis(t)}</text>
			{/each}
			{#each ax.ticks as t}
				{#if ax.rotated}
					<text class="tick xt" data-v={t.value} x={t.x} y={height - m.bottom + 12} text-anchor="end" transform="rotate(-45 {t.x} {height - m.bottom + 12})">{t.text}</text>
				{:else}
					<text class="tick xt" data-v={t.value} x={t.x} y={height - 8} text-anchor="middle">{t.text}</text>
				{/if}
			{/each}
			<text class="xprobe" visibility="hidden" aria-hidden="true" {@attach axisProbe((v) => (measure = v))}></text>

			{#each counts as c, i}
				<path class="bar" d={barPath(X(edges[i]) + 1, Y(0), Y(c), bw, barRadius)} fill={color} data-dim={!!sel && !(edges[i + 1] > sel[0] && edges[i] < sel[1])} data-hover={hover === i} />
			{/each}
			<path class="axisline" d="M{m.left},{m.top}V{height - m.bottom}H{w - m.right}" />

			{#if sel}
				<rect class="brush" x={X(sel[0])} y={m.top} width={Math.max(0, X(sel[1]) - X(sel[0]))} height={height - m.top - m.bottom} />
				<line class="edge" x1={X(sel[0])} x2={X(sel[0])} y1={m.top} y2={height - m.bottom} />
				<line class="edge" x1={X(sel[1])} x2={X(sel[1])} y1={m.top} y2={height - m.bottom} />
			{/if}

			<!-- hit layer: hover for tooltip, drag to brush -->
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<rect
				class="hit" class:act={!!onselect} x={m.left} y={m.top} width={w - m.left - m.right} height={height - m.top - m.bottom}
				onpointermove={(e) => {
					const px = e.clientX - e.currentTarget.getBoundingClientRect().left + m.left;
					hover = Math.min(nb - 1, Math.max(0, Math.floor((toVal(px) - grid.min) / step)));
				}}
				onpointerdown={(e) => {
					if (stop) return; // a second finger does not start a second brush
					const rect = e.currentTarget;
					const at = (ev: PointerEvent) => toVal(ev.clientX - rect.getBoundingClientRect().left + m.left);
					const v = at(e);
					stop = startDrag(e, {
						cursor: 'col-resize',
						move: (ev) => { drag = { a: v, b: Math.min(grid.max, Math.max(grid.min, at(ev))) }; },
						end: (_, cancelled) => {
							stop = undefined;
							const d = drag;
							drag = null;
							if (!d || cancelled) return;
							const lo = Math.min(d.a, d.b), hi = Math.max(d.a, d.b);
							const click = Math.abs(X(hi) - X(lo)) < 4;
							if (click) pick(Math.min(nb - 1, Math.max(0, Math.floor((d.a - grid.min) / step))));
							set(click ? null : [snapLo(lo), snapHi(hi)]);
						}
					});
					if (stop) drag = { a: v, b: v };
				}}
			/>
		</svg>

		{#if hover != null && !drag}
			<Tooltip x={X(edges[hover] + step / 2)} y={Y(counts[hover]) - 4} width={w}>
				<div class="head">{span(hover)}</div>
				<div class="row"><b>{counts[hover]}</b><span class="name">{L.shareOf(share(counts[hover]), total)}</span></div>
			</Tooltip>
		{/if}
	{/snippet}

	{#snippet table()}
		<table>
			<thead><tr><th>{L.range}</th><th>{L.count}</th><th>{L.share}</th></tr></thead>
			<tbody>
				{#each counts as c, i}
					<tr><td>{#if onselect}<button type="button" class="act" onclick={() => pick(i)}>{span(i)}</button>{:else}{span(i)}{/if}</td><td>{c}</td><td>{`${share(c)}%`}</td></tr>
				{/each}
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
	svg { display: block; outline: none; overflow: visible; }
	svg:focus-visible { border-radius: var(--tr-radius-sm); box-shadow: var(--tr-focus-ring); }
	.grid { stroke: var(--tr-chart-grid-color, var(--tr-outline-variant)); stroke-opacity: var(--tr-chart-grid-opacity, 0.6); stroke-dasharray: var(--tr-chart-grid-dash, none); }
	/* the axis lines (left and bottom edge of the plot): none in classic, ink in a theme that draws them */
	.axisline { fill: none; stroke: var(--tr-chart-axis-color, none); stroke-width: var(--tr-chart-axis-width, 1); shape-rendering: crispEdges; pointer-events: none; }
	.tick, .xprobe { fill: var(--tr-chart-tick-color, var(--tr-on-surface-variant)); font-family: var(--tr-chart-tick-font, inherit); font-size: var(--tr-text-xs); font-variant-numeric: tabular-nums; }
	.bar { transition: opacity var(--tr-dur-fast) var(--tr-ease), filter var(--tr-dur-fast) var(--tr-ease); }
	.bar[data-hover='true'] { filter: brightness(1.12) saturate(1.1); }
	.bar[data-dim='true'] { opacity: 0.3; }
	.brush { fill: var(--tr-primary); fill-opacity: 0.1; pointer-events: none; }
	.edge { stroke: var(--tr-primary); stroke-width: 1.5; pointer-events: none; }
	.hit { fill: transparent; cursor: crosshair; touch-action: none; }
	.hit.act { cursor: pointer; }
	.head { color: var(--tr-on-surface-variant); margin-bottom: 4px; }
	.row { display: flex; align-items: baseline; gap: 8px; }
	.row b { color: var(--tr-on-surface); font-variant-numeric: tabular-nums; }
	.name { color: var(--tr-on-surface-variant); }
</style>
