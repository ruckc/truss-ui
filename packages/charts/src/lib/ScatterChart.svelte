<script module lang="ts">
	import { FRAME_DEFAULTS, type ChartFrameLabels } from './ChartFrame.svelte';

	export type ScatterChartLabels = ChartFrameLabels & {
		/** Name of the chart in its accessible name when there is no `title`. */
		name: string;
		/** Accessible name of the chart: its title (or `name`), how many points are visible, and the keyboard hint. */
		keys: (name: string, count: number) => string;
		/** Name of a point that has no `label`. */
		point: string;
		/** Header of the group column in the table view. */
		group: string;
		/** Name of the x axis in the readout and tooltip when there is no `xLabel`. */
		x: string;
		/** Name of the y axis in the readout and tooltip when there is no `yLabel`. */
		y: string;
		/** Header of the x column in the table view when there is no `xLabel`. */
		xHeader: string;
		/** Header of the y column in the table view when there is no `yLabel`. */
		yHeader: string;
		/** Name of the size dimension when there is no `sizeLabel`. */
		size: string;
	};
	const DEFAULTS: ScatterChartLabels = {
		...FRAME_DEFAULTS,
		name: 'Scatter chart',
		keys: (name, count) => `${name}, ${count} points. Use arrow keys to move between points.`,
		point: 'Point',
		group: 'Group',
		x: 'x',
		y: 'y',
		xHeader: 'X',
		yHeader: 'Y',
		size: 'Size'
	};
</script>

<script lang="ts">
	import ChartFrame from './ChartFrame.svelte';
	import GeneratedStyle from './GeneratedStyle.svelte';
	import { useLabels } from './labels.js';
	import { watchFill } from './fill.js';
	import Tooltip from './Tooltip.svelte';
	import type { ChartSelection, ScatterPoint } from './types.js';
	import { axisProbe, ESTIMATE, everyAxis, numberAxis, type AxisLayout, type Measure, type RotateOption, type TickContext } from './axis-ticks.js';
	import { fmtAxis, fmtValue, isPos, linear, logLinear, logTicks, niceTicks, seriesColor, str, MAX_SERIES } from './util.js';

	let {
		points,
		title,
		subtitle,
		height = 280,
		xLabel,
		yLabel,
		sizeLabel: sizeLabelProp,
		sizeRange = [8, 24],
		xFormat,
		yFormat,
		sizeFormat = fmtValue,
		xScale: xScaleKind = 'linear',
		yScale: yScaleKind = 'linear',
		onselect,
		minLabelGap = 10,
		maxTicks,
		tickFormat,
		ticks: tickValues,
		rotateLabels = false,
		labels
	}: {
		/** `size` encodes a third value as marker diameter; `group` picks the (fixed-order, max 8) palette colour and legend entry. */
		points: ScatterPoint[];
		title?: string;
		subtitle?: string;
		/**
		 * Plot height in px (default 280), or `'fill'` to size to the container's height. `'fill'` measures the
		 * parent with a ResizeObserver, so the parent needs a definite height (e.g. `height: 360px`, or a grid/flex
		 * track with a fixed size). A parent with `height: auto` collapses to the 120px minimum.
		 */
		height?: number | 'fill';
		xLabel?: string;
		yLabel?: string;
		/** Name of the size dimension in tooltips and the table. */
		sizeLabel?: string;
		/** Marker diameter in px for the smallest and largest `size`. Never drawn below 8px. */
		sizeRange?: [number, number];
		/** Formats x values for axis ticks, tooltip, table and the screen-reader readout. Default: compact ticks (1.2K), plain numbers elsewhere. */
		xFormat?: (n: number) => string;
		/** Formats y values for axis ticks, tooltip, table and the screen-reader readout. Default: compact ticks (1.2K), plain numbers elsewhere. */
		yFormat?: (n: number) => string;
		sizeFormat?: (n: number) => string;
		/** `'log'` plots x on a base-10 log axis with ticks at powers of 10. Points with x <= 0 are dropped (not drawn, not in the tooltip or table). */
		xScale?: 'linear' | 'log';
		/** `'log'` plots y on a base-10 log axis with ticks at powers of 10. Points with y <= 0 are dropped (not drawn, not in the tooltip or table). */
		yScale?: 'linear' | 'log';
		/** Called with the point (`index` into `points`, `x`, `y`, `value` = y, `group`, `label`) when it is clicked (the nearest point within 28px) or Enter / Space is pressed on the point reached with the arrow keys. Also makes the table view's rows buttons. Sets a pointer cursor on the plot. */
		onselect?: (d: ChartSelection) => void;
		/** Least space (px) between two x-axis labels; the x step grows (1, 2, 5 × 10ⁿ) until the measured labels keep it. Default 10. */
		minLabelGap?: number;
		/** Most x-axis ticks to show (after the fit by width). */
		maxTicks?: number;
		/** Text of an x-axis tick; `ctx.interval` is `{ kind: 'number', step }` (or `{ kind: 'category', every }` on a log axis). Default: `xFormat`, else compact numbers. */
		tickFormat?: (x: number, ctx: TickContext) => string;
		/** Exact x-axis ticks, drawn as given instead of the automatic choice. */
		ticks?: number[];
		/** Opt-in fallback: `true` draws the x labels at -45°; `'auto'` only when level labels would have to thin out. Default `false`. */
		rotateLabels?: RotateOption;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<ScatterChartLabels>;
	} = $props();

	const L = useLabels('ScatterChart', DEFAULTS, () => labels);
	const sizeLabel = $derived(sizeLabelProp ?? L.size);

	const xLog = $derived(xScaleKind === 'log');
	const yLog = $derived(yScaleKind === 'log');
	const xTick = $derived(xFormat ?? fmtAxis);
	const yTick = $derived(yFormat ?? fmtAxis);
	const fx = $derived(xFormat ?? fmtValue);
	const fy = $derived(yFormat ?? fmtValue);
	/** A log axis can only place positive values; the others are dropped. */
	const placeable = (p: { x: number; y: number }) => (!xLog || isPos(p.x)) && (!yLog || isPos(p.y));

	let hidden = $state<string[]>([]);
	let active = $state<number | null>(null);

	const groups = $derived([...new Set(points.map((p) => p.group).filter((g): g is string => g != null))].slice(0, MAX_SERIES));
	const slotOf = (g?: string) => Math.max(0, g == null ? 0 : groups.indexOf(g));
	const colorOf = (g?: string) => seriesColor(slotOf(g));
	// one rule per group colour, so a point carries a short class instead of the whole colour (a token with its light and dark values)
	const uid = $props.id();
	const fills = $derived(Array.from({ length: Math.max(1, groups.length) }, (_, k) => `[data-sv="${uid}"] .c${k}{fill:${seriesColor(k)}}`).join(''));
	const items = $derived(groups.map((g) => ({ name: g, color: colorOf(g), hidden: hidden.includes(g) })));
	const toggle = (n: string) => (hidden = hidden.includes(n) ? hidden.filter((h) => h !== n) : [...hidden, n]);
	const hasSize = $derived(points.some((p) => p.size != null));

	/** Visible points in reading order (x, then y); keyboard navigation walks this list. */
	const vis = $derived(
		points
			.map((p, idx) => ({ ...p, idx }))
			.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && placeable(p) && !(p.group != null && hidden.includes(p.group)))
			.sort((a, b) => a.x - b.x || a.y - b.y)
	);
	const sizes = $derived(vis.map((p) => p.size).filter((v): v is number => v != null && Number.isFinite(v)));
	const sMin = $derived(Math.min(...sizes));
	const sMax = $derived(Math.max(...sizes));
	const diameter = (s?: number) => {
		const lo = Math.max(8, sizeRange[0]), hi = Math.max(lo, sizeRange[1]);
		if (s == null || !sizes.length || !Number.isFinite(s)) return lo;
		return lo + (sMax === sMin ? 0.5 : (s - sMin) / (sMax - sMin)) * (hi - lo);
	};

	const axis = (vals: number[], log: boolean, count: number) =>
		vals.length ? (log ? logTicks(Math.min(...vals), Math.max(...vals)) : niceTicks(Math.min(...vals), Math.max(...vals), count)) : log ? logTicks(1, 10) : niceTicks(0, 1, 5);
	const xAx = $derived(axis(vis.map((p) => p.x), xLog, 6));
	const yAx = $derived(axis(vis.map((p) => p.y), yLog, 5));
	/** The x-axis label measure: an estimate until the probe in the svg is mounted, then the real font. */
	let measure = $state<Measure>(ESTIMATE);
	/** The x ticks for plot width `w`: the axis's nice step, grown until the measured labels fit (#351). */
	const xAxis = (X: (v: number) => number, w: number): AxisLayout<number> => {
		const o = { pos: X, measure, lo: 0, hi: w, gap: minLabelGap, maxTicks, rotate: rotateLabels, ticks: tickValues, format: (v: number, c: TickContext) => str(tickFormat ? tickFormat(v, c) : xTick(v)) };
		return xLog ? everyAxis(xAx.ticks, o) : numberAxis(xAx.min, xAx.max, { ...o, startStep: xAx.ticks[1] - xAx.ticks[0] });
	};
	const cur = $derived(active != null ? (vis[active] ?? null) : null);
	const readout = (p: (typeof vis)[number]) =>
		`${p.label ?? L.point}${p.group ? `, ${p.group}` : ''}: ${xLabel ?? L.x} ${fx(p.x)}, ${yLabel ?? L.y} ${fy(p.y)}${p.size != null ? `, ${sizeLabel.toLowerCase()} ${sizeFormat(p.size)}` : ''}`;

	const pick = (p: ScatterPoint, index: number) => onselect?.({ index, x: p.x, y: p.y, value: p.y, group: p.group, label: p.label });

	// height='fill': plot = container height minus the frame's own chrome (title, legend, key, padding)
	let wrap = $state<HTMLElement>();
	let fillH = $state(280);
	const fill = $derived(height === 'fill');
	const H = $derived(height === 'fill' ? fillH : height);
	$effect(() => {
		if (!fill || !wrap) return;
		return watchFill(wrap, (h) => (fillH = h));
	});
</script>

{#snippet chart()}
<ChartFrame {title} {subtitle} {items} ontoggle={toggle} labels={{ chart: L.chart, table: L.table, legend: L.legend }}>
	{#snippet plot(w)}
		{const height = $derived(H)}
		{const left = $derived(yLabel ? 62 : 48)}
		{const X = $derived((xLog ? logLinear : linear)(xAx.min, xAx.max, left, w - 16))}
		{const ax = $derived(xAxis(X, w))}
		{const m = $derived({ top: 14, right: 16, bottom: Math.max(28, ax.extent) + (xLabel ? 16 : 0), left })}
		{const Y = $derived((yLog ? logLinear : linear)(yAx.min, yAx.max, height - m.bottom, m.top))}

		<GeneratedStyle css={fills} />
		<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
		<svg
			data-plot data-sv={uid} width={w} {height} role="group" tabindex="0" class={{ act: !!onselect }}
			aria-label={L.keys(title ?? L.name, vis.length)}
			onpointermove={(e) => {
				const r = e.currentTarget.getBoundingClientRect();
				const px = e.clientX - r.left, py = e.clientY - r.top;
				let best = -1, bd = 28 * 28;
				vis.forEach((p, i) => { const d = (X(p.x) - px) ** 2 + (Y(p.y) - py) ** 2; if (d < bd) { bd = d; best = i; } });
				active = best < 0 ? null : best;
			}}
			onclick={onselect && (() => { if (cur) pick(cur, cur.idx); })}
			onpointerleave={() => (active = null)}
			onblur={() => (active = null)}
			onkeydown={(e) => {
				const n = vis.length;
				if (!n) return;
				if (e.key === 'ArrowRight' || e.key === 'ArrowUp') active = Math.min(n - 1, (active ?? -1) + 1);
				else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') active = Math.max(0, (active ?? n) - 1);
				else if (e.key === 'Home') active = 0;
				else if (e.key === 'End') active = n - 1;
				else if (e.key === 'Escape') active = null;
				else if ((e.key === 'Enter' || e.key === ' ') && onselect && cur) pick(cur, cur.idx);
				else return;
				e.preventDefault();
			}}
		>
			{#each yAx.ticks as t}
				<line class="grid" x1={m.left} x2={w - m.right} y1={Y(t)} y2={Y(t)} />
				<text class="tick" x={m.left - 8} y={Y(t)} text-anchor="end" dominant-baseline="middle">{yTick(t)}</text>
			{/each}
			{#each ax.ticks as t}
				{#if ax.rotated}
					<text class="tick xt" data-v={t.value} x={t.x} y={height - m.bottom + 12} text-anchor="end" transform="rotate(-45 {t.x} {height - m.bottom + 12})">{t.text}</text>
				{:else}
					<text class="tick xt" data-v={t.value} x={t.x} y={height - m.bottom + 16} text-anchor="middle">{t.text}</text>
				{/if}
			{/each}
			<text class="xprobe" visibility="hidden" aria-hidden="true" {@attach axisProbe((v) => (measure = v))}></text>
			{#if xLabel}<text class="axis" x={(m.left + w - m.right) / 2} y={height - 6} text-anchor="middle">{xLabel}</text>{/if}
			{#if yLabel}<text class="axis" transform="translate(12 {(m.top + height - m.bottom) / 2}) rotate(-90)" text-anchor="middle">{yLabel}</text>{/if}

			<path class="axisline" d="M{m.left},{m.top}V{height - m.bottom}H{w - m.right}" />

			{#each vis as p, i (p.idx)}
				<circle class={['pt', `c${slotOf(p.group)}`, { on: i === active }]} cx={X(p.x)} cy={Y(p.y)} r={diameter(p.size) / 2} />
			{/each}
			{#if cur}
				<circle class="focus" cx={X(cur.x)} cy={Y(cur.y)} r={diameter(cur.size) / 2 + 4} />
			{/if}
		</svg>
		<div class="sr" role="status" aria-live="polite">{cur ? readout(cur) : ''}</div>

		{#if cur}
			<Tooltip x={X(cur.x)} y={Y(cur.y)} width={w}>
				<div class="head">{cur.label ?? L.point}{#if cur.group} · {cur.group}{/if}</div>
				<div class="row"><b>{fx(cur.x)}</b><span class="name">{xLabel ?? L.x}</span></div>
				<div class="row"><b>{fy(cur.y)}</b><span class="name">{yLabel ?? L.y}</span></div>
				{#if cur.size != null}<div class="row"><b>{sizeFormat(cur.size)}</b><span class="name">{sizeLabel}</span></div>{/if}
			</Tooltip>
		{/if}
	{/snippet}

	{#snippet table()}
		<table>
			<thead><tr><th>{L.point}</th>{#if groups.length}<th>{L.group}</th>{/if}<th>{xLabel ?? L.xHeader}</th><th>{yLabel ?? L.yHeader}</th>{#if hasSize}<th>{sizeLabel}</th>{/if}</tr></thead>
			<tbody>
				{#each points.map((p, i) => ({ p, i })).filter((r) => placeable(r.p)) as { p, i }}
					<tr><td>{#if onselect}<button type="button" class="act" onclick={() => pick(p, i)}>{p.label ?? '—'}</button>{:else}{p.label ?? '—'}{/if}</td>{#if groups.length}<td>{p.group ?? '—'}</td>{/if}<td>{fx(p.x)}</td><td>{fy(p.y)}</td>{#if hasSize}<td>{p.size == null ? '—' : sizeFormat(p.size)}</td>{/if}</tr>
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
	svg.act { cursor: pointer; }
	svg:focus-visible { border-radius: var(--tr-radius-sm); box-shadow: var(--tr-focus-ring); }
	.grid { stroke: var(--tr-chart-grid-color, var(--tr-outline-variant)); stroke-opacity: var(--tr-chart-grid-opacity, 0.6); stroke-dasharray: var(--tr-chart-grid-dash, none); stroke-width: 1; }
	/* the axis lines (left and bottom edge of the plot): none in classic, ink in a theme that draws them */
	.axisline { fill: none; stroke: var(--tr-chart-axis-color, none); stroke-width: var(--tr-chart-axis-width, 1); shape-rendering: crispEdges; pointer-events: none; }
	.tick, .xprobe { fill: var(--tr-chart-tick-color, var(--tr-on-surface-variant)); font-family: var(--tr-chart-tick-font, inherit); font-size: var(--tr-text-xs); font-variant-numeric: tabular-nums; }
	.axis { fill: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); font-weight: 600; }
	.pt { fill-opacity: 0.85; stroke: var(--tr-surface-container-low); stroke-width: 2; }
	.pt.on { fill-opacity: 1; }
	.focus { fill: none; stroke: var(--tr-on-surface); stroke-width: 2; pointer-events: none; }
	.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
	.head { color: var(--tr-on-surface-variant); margin-bottom: 4px; }
	.row { display: flex; align-items: center; gap: 8px; line-height: 1.5; }
	.row b { color: var(--tr-on-surface); font-variant-numeric: tabular-nums; min-width: 44px; text-align: right; }
	.name { color: var(--tr-on-surface-variant); }
</style>
