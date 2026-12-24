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

<script lang="ts" generics="X extends HistogramX = number">
	import { startDrag } from '@ruckc/truss-ui';
	import ChartFrame from './ChartFrame.svelte';
	import { useLabels } from './labels.js';
	import { watchFill } from './fill.js';
	import Tooltip from './Tooltip.svelte';
	import type { ChartSelection } from './types.js';
	import { themeNumber } from './themevar.js';
	import { axisProbe, ESTIMATE, everyAxis, formatTimeRange, timeAxis, type Calendar, type Measure, type RotateOption, type TickContext } from './axis-ticks.js';
	import { barPath, extent, fmtAxis, fmtValue, linear, niceTicks, seriesColor, str } from './util.js';
	import { binAt, countBins, readBins, readX, snapRange, writer, type Bin, type HistogramBin, type HistogramBinWidth, type HistogramX } from './histogram.js';

	/** What the formatters get: the number, or a Date on a time axis (also when the data holds ISO strings). */
	type Shown = X extends number ? number : Date;

	let {
		values = [],
		bins = 'auto',
		binWidth,
		domain,
		title,
		subtitle,
		height = 240,
		color = seriesColor(0),
		xFormat,
		timeZone = 'local',
		locale = 'en-US',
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
		/** The values to count into bins: numbers, or Dates or ISO 8601 strings for a time axis. Not used when `bins` is a list. */
		values?: readonly X[];
		/**
		 * Approximate bin count, or 'auto' (Sturges): edges snap to nice numbers, or to hours, days, weeks, months or years on a time axis.
		 * Or the bins themselves, counted elsewhere (a database, say): `{ x0, x1?, count }`, with `x0` a number, a Date or an ISO 8601 string.
		 * They may differ in width and leave gaps. A bar's height is always its count, not a density. Without `x1` a bin is one `binWidth`
		 * wide, or runs to the next `x0`, so set `binWidth` when empty bins are left out of the list. Bins with the same `x0` are added up.
		 * `null` (not loaded yet) is an empty list.
		 */
		bins?: number | 'auto' | readonly HistogramBin<X>[] | null;
		/**
		 * Width of a bin: a number in axis units (ms on a time axis) or, on a time axis, `'hour'`, `'day'`, `'week'`, `'month'`, `'year'`
		 * (also `'minute'`, `'second'`), which follow the calendar. For raw `values` it replaces the count in `bins`; a width
		 * that would make more than 2,000 bins is not used, and the chart picks the bins as if it were not set (so they get much wider at once
		 * when the data grows past that). For a list of bins it is the width of those without an `x1`.
		 */
		binWidth?: HistogramBinWidth;
		/**
		 * `[min, max]` of the value axis (defaults to the data extent). Values and bins outside it are left out, also of the total; the axis is
		 * widened to whole bins, so one that lies across an end is drawn in full.
		 */
		domain?: [X, X];
		title?: string;
		subtitle?: string;
		/**
		 * Plot height in px (default 240), or `'fill'` to size to the container's height. `'fill'` measures the
		 * parent with a ResizeObserver, so the parent needs a definite height (e.g. `height: 360px`, or a grid/flex
		 * track with a fixed size). A parent with `height: auto` collapses to the 120px minimum.
		 */
		height?: number | 'fill';
		color?: string;
		/** Text of a bin edge in the axis labels, the tooltip and the table; a time axis passes a Date. Default: the plain number, or the date and time the bin covers. */
		xFormat?: (n: Shown) => string;
		/** The calendar of a time axis: `'local'` (default) or `'UTC'`, for buckets that a server cut at UTC midnights. ISO strings without an offset are read in it. */
		timeZone?: 'local' | 'UTC';
		/** Language of the built-in dates on a time axis (a BCP 47 tag). Default `'en-US'`. */
		locale?: string;
		/**
		 * Brushed selection [from, to] on the value axis (snaps to bin edges; `to` is where the last bin ends). Drag to select, click to clear.
		 * In the units of the data: numbers, Dates, or ISO strings (bare dates when the data has those, else with the time in UTC).
		 */
		range?: [X, X] | null;
		/** Called with the new `range` after a drag, Enter, Escape or a clearing click. */
		onbrush?: (range: [X, X] | null) => void;
		/** Called with the bin (`index`, `x0` / `x1` = its range, `x` = `x0`, `value` = its count; on a time axis `x` is a Date and `x0` / `x1` are epoch ms) when a bin is clicked (a click without drag, which still clears the brush) or Enter / Space is pressed on the bin reached with the arrow keys (Enter still brushes it too). Also makes the table view's ranges buttons. Sets a pointer cursor on the plot. */
		onselect?: (d: ChartSelection) => void;
		/** Least space (px) between two x-axis labels; the bin edges labelled thin out (every Nth) until they keep it. Default 10. */
		minLabelGap?: number;
		/** Most x-axis labels to show (after the fit by width). */
		maxTicks?: number;
		/**
		 * Text of an x-axis label. On a number axis those are bin edges and `ctx.interval` is `{ kind: 'category', every }`, every Nth edge
		 * labelled; on a time axis they are the calendar ticks of `LineChart` (a Date and, say, `{ kind: 'time', unit: 'month', … }`).
		 * Default: `xFormat`, else the number or a date that fits the interval.
		 */
		tickFormat?: (x: Shown, ctx: TickContext) => string;
		/** Exact x-axis ticks (values on the axis), drawn as given instead of the automatic choice. */
		ticks?: readonly X[];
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

	/** Bins that were counted elsewhere. */
	const given = $derived(typeof bins === 'object' ? (bins ?? []) : null);
	/** What tells the kind of axis: the first position the caller passed. */
	const sample = $derived<HistogramX | undefined>(given ? (given[0]?.x0 ?? domain?.[0]) : (values.find((v) => v != null) ?? domain?.[0]));
	const time = $derived(sample instanceof Date || typeof sample === 'string');
	const utc = $derived(timeZone === 'UTC');
	const dom = $derived<[number, number] | undefined>(domain && [readX(domain[0], utc), readX(domain[1], utc)]);
	// week bins keep the weekday they start on, so the week ticks fall on their edges
	const cal = $derived.by<Calendar>(() => {
		if (!given || !time || !given.length) return { utc };
		const [a, b] = readBins(given.slice(0, 2), { time, width: binWidth, cal: { utc } }).bins;
		if (!a || Math.round(((b?.x0 ?? a.x1) - a.x0) / 864e5) !== 7) return { utc };
		const d = new Date(a.x0);
		return { utc, weekStart: utc ? d.getUTCDay() : d.getDay() };
	});
	const grid = $derived(
		given
			? readBins(given, { time, width: binWidth, domain: dom, cal })
			: countBins(values.map((v) => readX(v, utc)).filter((v) => Number.isFinite(v)), { time, bins: bins as number | 'auto', width: binWidth, domain: dom, cal })
	);
	$effect(() => {
		const n = grid.unread;
		if (n && (import.meta as { env?: { DEV?: boolean } }).env?.DEV)
			console.warn(`[truss] Histogram: ${n} of ${given!.length} bins left out. \`x0\` and \`x1\` must be numbers, Dates or ISO 8601 strings with x1 after x0, and \`count\` a number from 0.`);
	});
	const list = $derived(grid.bins);
	const nb = $derived(list.length);
	const eps = $derived((grid.max - grid.min) * 1e-9);
	/** The bin edges in order, each once. */
	const edges = $derived([...new Set(list.flatMap((b) => [b.x0, b.x1]))].sort((a, b) => a - b));
	const narrowest = $derived(extent(list.map((b) => b.x1 - b.x0))[0]);
	const yScale = $derived(niceTicks(0, Math.max(extent(list.map((b) => b.count))[1], 1), 5));
	const total = $derived(list.reduce((a, b) => a + b.count, 0));
	/** The hovered (or reached) bin; the data may have shrunk under it. */
	const at = $derived(hover == null ? undefined : list[hover]);

	const write = $derived(writer(sample, function* () {
		if (given) for (const b of given) { yield b.x0; if (b.x1 != null) yield b.x1; }
		else yield* values;
	}, cal) as (n: number) => X);
	const show = (n: number) => (time ? new Date(n) : n) as Shown;

	const held = $derived(range && ([readX(range[0], utc), readX(range[1], utc)] as [number, number]));
	const sel = $derived(drag ? ([Math.min(drag.a, drag.b), Math.max(drag.a, drag.b)] as [number, number]) : held);

	function set(r: [number, number] | null) {
		const out: [X, X] | null = r && [write(r[0]), write(r[1])];
		range = out;
		onbrush?.(out);
	}
	function pick(i: number) {
		const b = list[i];
		if (b) onselect?.({ index: i, x: time ? new Date(b.x0) : b.x0, x0: b.x0, x1: b.x1, value: b.count });
	}
	// built in script: interpolating in markup would add unreachable `?? ''` branches
	const share = (c: number) => (total ? Math.round((c / total) * 100) : 0);
	const span = (b: Bin) => (time && !xFormat ? formatTimeRange(b.x0, b.x1, locale, cal) : `${edge(b.x0)} – ${edge(b.x1)}`);
	const edge = (n: number) => str(xFormat ? xFormat(show(n)) : fmtValue(n));

	/** The x labels: calendar ticks on a time axis, else bin edges. None without a bin or a `domain` to place them. */
	function xAxis(X: (v: number) => number, w: number) {
		const o = { pos: X, measure, lo: 0, hi: w, gap: minLabelGap, maxTicks, rotate: rotateLabels, ticks: tickValues?.map((t) => readX(t, utc)) };
		const own = tickFormat ?? xFormat;
		const format = own && ((v: number, c: TickContext) => str(own(show(v), c)));
		if (time && (nb || dom)) return timeAxis(grid.min, grid.max, { ...o, format, locale, calendar: cal, minStep: nb ? narrowest : 0 });
		return everyAxis(edges, { ...o, startEvery: edges.length > 12 ? Math.ceil(edges.length / 8) : 1, format: format ?? edge });
	}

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
		{const height = $derived(H)}
		{const X = $derived(linear(grid.min, grid.max, 46, w - 12))}
		{const ax = $derived(xAxis(X, w))}
		{const m = $derived({ top: 12, right: 12, bottom: Math.max(28, ax.extent), left: 46 })}
		{const Y = $derived(linear(yScale.min, yScale.max, height - m.bottom, m.top))}
		{const toVal = $derived((px: number) => grid.min + ((px - m.left) / (w - m.left - m.right)) * (grid.max - grid.min))}

		<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
		<svg
			data-plot width={w} {height} role="group" tabindex="0"
			{@attach themeNumber('--tr-chart-bar-radius', (v) => (barRadius = v ?? 4))}
			aria-label={L.keys(title ?? L.name)}
			onpointerleave={() => (hover = null)}
			onblur={() => (hover = null)}
			onkeydown={(e) => {
				if (e.key === 'ArrowRight' && nb) hover = Math.min(nb - 1, (hover ?? -1) + 1);
				else if (e.key === 'ArrowLeft' && nb) hover = Math.max(0, Math.min(hover ?? nb, nb) - 1);
				else if (e.key === ' ' && onselect && hover != null) pick(hover);
				else if (e.key === 'Enter' && at) { pick(hover!); set(e.shiftKey && held ? [Math.min(held[0], at.x0), Math.max(held[1], at.x1)] : [at.x0, at.x1]); }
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

			{#each list as b, i}
				{const bw = $derived(X(b.x1) - X(b.x0))}
				{const inset = $derived(bw > 4 ? 1 : 0)}
				<path class="bar" d={barPath(X(b.x0) + inset, Y(0), Y(b.count), Math.max(1, bw - 2 * inset), barRadius)} fill={color} data-dim={!!sel && !(b.x1 > sel[0] && b.x0 < sel[1])} data-hover={hover === i} />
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
				class={['hit', { act: !!onselect }]} x={m.left} y={m.top} width={w - m.left - m.right} height={height - m.top - m.bottom}
				onpointermove={(e) => {
					const px = e.clientX - e.currentTarget.getBoundingClientRect().left + m.left;
					const i = binAt(list, Math.min(grid.max - eps, Math.max(grid.min, toVal(px))));
					hover = i < 0 ? null : i;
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
							if (click) pick(binAt(list, Math.min(grid.max - eps, Math.max(grid.min, d.a))));
							set(click ? null : snapRange(list, lo, hi, eps));
						}
					});
					if (stop) drag = { a: v, b: v };
				}}
			/>
		</svg>

		{#if at && !drag}
			<Tooltip x={X((at.x0 + at.x1) / 2)} y={Y(at.count) - 4} width={w}>
				<div class="head">{span(at)}</div>
				<div class="row"><b>{at.count}</b><span class="name">{L.shareOf(share(at.count), total)}</span></div>
			</Tooltip>
		{/if}
	{/snippet}

	{#snippet table()}
		<table>
			<thead><tr><th>{L.range}</th><th>{L.count}</th><th>{L.share}</th></tr></thead>
			<tbody>
				{#each list as b, i}
					<tr><td>{#if onselect}<button type="button" class="act" onclick={() => pick(i)}>{span(b)}</button>{:else}{span(b)}{/if}</td><td>{b.count}</td><td>{`${share(b.count)}%`}</td></tr>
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
