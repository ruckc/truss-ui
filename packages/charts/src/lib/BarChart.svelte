<script module lang="ts">
	import { FRAME_DEFAULTS, type ChartFrameLabels } from './ChartFrame.svelte';

	export type BarChartLabels = ChartFrameLabels & {
		/** Name of the chart in its accessible name when there is no `title`. */
		name: string;
		/** Accessible name of the chart: its title (or `name`) and the hint that a table view exists. */
		tableHint: (name: string) => string;
		/** Header of the category column in the table view. */
		category: string;
		/** Header of the extra-text column in the table view (`details`). */
		details: string;
		/** Row header of a reference line that has no label. */
		reference: string;
	};
	const DEFAULTS: BarChartLabels = {
		...FRAME_DEFAULTS,
		name: 'Bar chart',
		tableHint: (name) => `${name}. A table view is available.`,
		category: 'Category',
		details: 'Details',
		reference: 'Reference'
	};
</script>

<script lang="ts">
	import ChartFrame from './ChartFrame.svelte';
	import { useLabels } from './labels.js';
	import { cssvars } from './cssvars.js';
	import { themeNumber } from './themevar.js';
	import { watchFill } from './fill.js';
	import Tooltip from './Tooltip.svelte';
	import { safeColor } from '@ruckc/truss-ui';
	import type { ChartSelection, Series } from './types.js';
	import { axisProbe, ESTIMATE, everyAxis, formatDateFull, hasTimeOfDay, piecewise, timeAxis, type AxisLayout, type Measure, type RotateOption, type TickContext } from './axis-ticks.js';
	import { activate, fmtAxis, fmtValue, linear, str, niceTicks, seriesColor, MAX_SERIES } from './util.js';

	let {
		categories,
		series,
		title,
		subtitle,
		height = 240,
		stacked = false,
		horizontal = false,
		showValues = false,
		reference,
		details,
		yFormat: yFormatProp,
		onselect,
		minLabelGap = 10,
		maxTicks,
		tickFormat,
		ticks: tickValues,
		rotateLabels = false,
		locale = 'en-US',
		labels
	}: {
		/**
		 * The category names, or Dates in time order (e.g. 48 hourly buckets): Date categories get a time axis whose ticks sit on
		 * nice boundaries (every 3 hours, midnight, …) and show their full date and time in the tooltip, table and accessible names.
		 */
		categories: string[] | Date[];
		/** Up to 8 series (fixed-order palette). Negative values are allowed everywhere, including stacked bars. */
		series: Series[];
		title?: string;
		subtitle?: string;
		/**
		 * Plot height in px (default 240), or `'fill'` to size to the container's height. `'fill'` measures the
		 * parent with a ResizeObserver, so the parent needs a definite height (e.g. `height: 360px`, or a grid/flex
		 * track with a fixed size). A parent with `height: auto` collapses to the 120px minimum. Horizontal charts still grow to fit their categories.
		 */
		height?: number | 'fill';
		/** `true` stacks values (positives up/right of zero, negatives down/left); `'percent'` normalises each category to 100%. */
		stacked?: boolean | 'percent';
		/** Bars run left→right with categories down the side — better for long labels and many categories. */
		horizontal?: boolean;
		/** Label the end of each bar (the stack total when stacked). */
		showValues?: boolean;
		/** One or more labelled reference lines (a target, a limit, an average) drawn across the plot at a value on the value axis. They extend the axis domain so they are always visible. */
		reference?: Ref | Ref[];
		/** Extra text per category (same order as `categories`), shown under the category name in the tooltip and as a Details column in the table view. */
		details?: string[];
		/** Formats values for the value-axis ticks, labels, tooltip and table. Default: compact ticks (1.2K), plain numbers elsewhere. */
		yFormat?: (n: number) => string;
		/** Called with the bar's `category`, `series`, category `index` and raw `value` when a bar is clicked or activated with Enter / Space (bars are focusable). Also makes the table view's value cells buttons. Sets a pointer cursor on the bars. */
		onselect?: (d: ChartSelection) => void;
		/** Least space (px) between two category-axis labels; labels thin out (every Nth category) until they keep it. Default 10. */
		minLabelGap?: number;
		/** Most category-axis labels to show (after the fit by width). */
		maxTicks?: number;
		/**
		 * Text of a category-axis label (vertical bars). `ctx.interval` is the density the axis chose: `{ kind: 'category', every }`
		 * for names, `{ kind: 'time', unit, step, name }` for Date categories (e.g. `'3h'`, `'1d'`). Tooltips and the table keep the full name.
		 */
		tickFormat?: (category: string | Date, ctx: TickContext) => string;
		/** Exact category-axis labels to show (category names, or Dates for Date categories) instead of the automatic choice. */
		ticks?: (string | Date)[];
		/** Opt-in fallback: `true` draws the category labels at -45° (the plot gives up bottom room for them); `'auto'` only when level labels would have to thin out. Default `false`. */
		rotateLabels?: RotateOption;
		/** Locale of the date texts of Date categories. Default `'en-US'`. */
		locale?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<BarChartLabels>;
	} = $props();

	const L = useLabels('BarChart', DEFAULTS, () => labels);

	const times = $derived(categories.map((c) => +c));
	const isTime = $derived(categories[0] instanceof Date);
	/** The full text of each category: its name, or its date (with the time of day when the data has one). */
	const cats = $derived.by(() => {
		if (!isTime) return categories as string[];
		const span = Math.max(...times) - Math.min(...times);
		return times.map((t) => formatDateFull(t, span, hasTimeOfDay(times), locale));
	});
	/** The category-axis label measure: an estimate until the probe in the svg is mounted, then the real font. */
	let measure = $state<Measure>(ESTIMATE);
	/** Category-axis labels for plot width `w`: every Nth name, or time ticks for Date categories, thinned until they fit (#351). */
	const xAxis = (catPos: (c: number) => number, w: number): AxisLayout<number> => {
		const o = { measure, lo: 0, hi: w, gap: minLabelGap, maxTicks, rotate: rotateLabels };
		if (isTime) {
			// tick positions interpolate between the bars, in time order whatever the order of the categories
			const order = times.map((_, i) => i).sort((a, b) => times[a] - times[b]);
			const format = tickFormat && ((t: number, c: TickContext) => str(tickFormat(new Date(t), c)));
			return timeAxis(Math.min(...times), Math.max(...times), { ...o, pos: piecewise(order.map((i) => times[i]), order.map(catPos)), ticks: tickValues?.map((t) => +t), format, locale, minStep: Math.min(...times.slice(1).map((t, i) => Math.abs(t - times[i]))) });
		}
		const forced = tickValues?.map((t) => cats.indexOf(t as string)).filter((i) => i >= 0);
		return everyAxis(cats.map((_, i) => i), { ...o, pos: catPos, ticks: forced, format: (i, c) => (tickFormat ? str(tickFormat(cats[i], c)) : cats[i]) });
	};

	type Ref = { value: number; label?: string };
	const yFormat = $derived(yFormatProp ?? fmtValue);
	const yTick = $derived(yFormatProp ?? fmtAxis);

	let hidden = $state<string[]>([]);
	type Tip = { x: number; y: number; cat: string; name: string; value: number; color: string; share?: number; detail?: string };
	let tip = $state<Tip | null>(null);

	const all = $derived(series.slice(0, MAX_SERIES).map((s, i) => ({ ...s, i, color: safeColor(s.color) ?? seriesColor(i) })));
	const vis = $derived(all.filter((s) => !hidden.includes(s.name)));
	const items = $derived(all.map((s) => ({ name: s.name, color: s.color, hidden: hidden.includes(s.name) })));
	const toggle = (n: string) => (hidden = hidden.includes(n) ? hidden.filter((h) => h !== n) : [...hidden, n]);
	const percent = $derived(stacked === 'percent');
	const isStack = $derived(!!stacked);

	/** One drawn segment: [lo, hi] on the value axis, per category and series. */
	type Seg = { c: number; k: number; lo: number; hi: number; v: number; sign: 1 | -1; outer: boolean; inner: boolean };
	const segs = $derived.by(() => {
		const out: Seg[] = [];
		categories.forEach((_, c) => {
			if (!isStack) {
				vis.forEach((s, k) => {
					const v = s.values[c] ?? 0;
					out.push({ c, k, lo: Math.min(0, v), hi: Math.max(0, v), v, sign: v < 0 ? -1 : 1, outer: true, inner: false });
				});
				return;
			}
			const total = percent ? vis.reduce((a, s) => a + Math.abs(s.values[c] ?? 0), 0) || 1 : 1;
			let pos = 0, neg = 0;
			const posIdx = vis.map((s, k) => ((s.values[c] ?? 0) > 0 ? k : -1)).filter((k) => k >= 0);
			const negIdx = vis.map((s, k) => ((s.values[c] ?? 0) < 0 ? k : -1)).filter((k) => k >= 0);
			vis.forEach((s, k) => {
				const raw = s.values[c] ?? 0;
				if (raw === 0) return;
				const v = percent ? (raw / total) * 100 : raw;
				if (v > 0) { out.push({ c, k, lo: pos, hi: pos + v, v: raw, sign: 1, outer: k === posIdx.at(-1), inner: k !== posIdx[0] }); pos += v; }
				else { out.push({ c, k, lo: neg + v, hi: neg, v: raw, sign: -1, outer: k === negIdx.at(-1), inner: k !== negIdx[0] }); neg += v; }
			});
		});
		return out;
	});
	const refs = $derived<Ref[]>([reference ?? []].flat());
	const scale = $derived.by(() => {
		let lo = 0, hi = 0;
		for (const s of segs) { lo = Math.min(lo, s.lo); hi = Math.max(hi, s.hi); }
		const rv = refs.map((r) => r.value);
		if (percent && lo === 0) hi = 100;
		lo = Math.min(lo, ...rv); hi = Math.max(hi, ...rv);
		return niceTicks(lo, hi || 1, 5);
	});
	const totals = $derived(
		categories.map((_, c) => vis.reduce((a, s) => a + (s.values[c] ?? 0), 0))
	);

	/** Rounded rectangle with only the chosen corners rounded. */
	function rr(x: number, y: number, w: number, h: number, r: number, c: { tl?: boolean; tr?: boolean; br?: boolean; bl?: boolean }) {
		if (w <= 0 || h <= 0) return '';
		const k = Math.min(r, w / 2, h / 2);
		const tl = c.tl ? k : 0, tr = c.tr ? k : 0, br = c.br ? k : 0, bl = c.bl ? k : 0;
		return `M${x + tl},${y}H${x + w - tr}${tr ? `Q${x + w},${y} ${x + w},${y + tr}` : ''}V${y + h - br}${br ? `Q${x + w},${y + h} ${x + w - br},${y + h}` : ''}H${x + bl}${bl ? `Q${x},${y + h} ${x},${y + h - bl}` : ''}V${y + tl}${tl ? `Q${x},${y} ${x + tl},${y}` : ''}Z`;
	}

	// reference-line values: shown as a share on 100% stacked charts
	const fmt = $derived((n: number) => (percent ? `${fmtValue(n)}%` : yFormat(n)));
	const refText = (r: Ref) => (r.label ? `${r.label} · ${fmt(r.value)}` : fmt(r.value));
	const tipFor = (s: Seg, ser: { name: string; color: string }, x: number, y: number): Tip => ({
		x, y, cat: cats[s.c], name: ser.name, value: s.v, color: ser.color,
		share: percent ? Math.abs(s.hi - s.lo) : undefined, detail: details?.[s.c]
	});
	// built in script: interpolating these in markup would add unreachable `?? ''` branches
	const barLabel = (cat: string, name: string, v: number, share: number) => `${cat}, ${name}: ${str(yFormat(v))}${percent ? ` (${fmtValue(share)}%)` : ''}`;
	const tipName = (t: Tip) => `${t.name}${t.share != null ? ` · ${fmtValue(t.share)}%` : ''}`;

	const pick = (c: number, name: string, v: number) => onselect?.({ index: c, category: cats[c], ...(isTime ? { x: categories[c] as Date } : {}), series: name, value: v });

	/** Corner radius of a bar's data end: the --tr-chart-bar-radius hook (a square-bar theme sets 0), read at the plot. */
	let barRadius = $state(4);
	const GAP = 1; // each side of a shared edge yields a 2px surface gap
	const labelWidth = $derived(Math.min(168, Math.max(48, Math.max(0, ...cats.map((c) => c.length)) * 6.4 + 14)));
	const trunc = (s: string, px: number) => (s.length * 6.4 > px ? `${s.slice(0, Math.max(1, Math.floor(px / 6.4) - 1))}…` : s);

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
<ChartFrame {title} {subtitle} {items} ontoggle={toggle} labels={{ chart: L.chart, table: L.table, legend: L.legend }}>
	{#snippet plot(w)}
		{const height = $derived(H)}
		{const m0 = $derived(horizontal ? { top: refs.length ? 24 : 10, right: showValues ? 56 : 14, bottom: 26, left: labelWidth } : { top: showValues ? 22 : 12, right: 12, bottom: 28, left: 46 })}
		{const bandN = $derived(Math.max(categories.length, 1))}
		{const plotH = $derived(horizontal ? Math.max(height, bandN * (isStack ? 30 : Math.max(1, vis.length) * 16 + 14) + m0.top + m0.bottom) : height)}
		{const band = $derived(horizontal ? (plotH - m0.top - m0.bottom) / bandN : (w - m0.left - m0.right) / bandN)}
		{const ax = $derived(horizontal ? null : xAxis((c) => m0.left + band * c + band / 2, w))}
		{const m = $derived({ ...m0, bottom: Math.max(m0.bottom, ax?.extent ?? 0) })}
		{const V = $derived(horizontal ? linear(scale.min, scale.max, m.left, w - m.right) : linear(scale.min, scale.max, plotH - m.bottom, m.top))}
		{const groupT = $derived(band * (horizontal ? 0.72 : 0.7))}
		{const nb = $derived(Math.max(1, vis.length))}
		{const thick = $derived(isStack ? Math.min(groupT, horizontal ? 28 : 56) : Math.max(4, Math.min(horizontal ? 22 : 40, (groupT - 2 * (nb - 1)) / nb)))}
		{const cluster = $derived(isStack ? thick : thick * nb + 2 * (nb - 1))}
		{const catPos = $derived((c: number) => (horizontal ? m.top : m.left) + band * c + band / 2)}

		<svg data-plot width={w} height={plotH} role="img" aria-label={L.tableHint(title ?? L.name)} onpointerleave={() => (tip = null)} {@attach themeNumber('--tr-chart-bar-radius', (v) => (barRadius = v ?? 4))}>
			{#each scale.ticks as t}
				{#if horizontal}
					<line class="grid" x1={V(t)} x2={V(t)} y1={m.top} y2={plotH - m.bottom} data-zero={t === 0} />
					<text class="tick" x={V(t)} y={plotH - 8} text-anchor="middle">{percent ? `${t}%` : yTick(t)}</text>
				{:else}
					<line class="grid" x1={m.left} x2={w - m.right} y1={V(t)} y2={V(t)} data-zero={t === 0} />
					<text class="tick" x={m.left - 8} y={V(t)} text-anchor="end" dominant-baseline="middle">{percent ? `${t}%` : yTick(t)}</text>
				{/if}
			{/each}

			{#if ax}
				{#each ax.ticks as t}
					{#if ax.rotated}
						<text class="tick xt" data-v={t.value} x={t.x} y={plotH - m.bottom + 12} text-anchor="end" transform="rotate(-45 {t.x} {plotH - m.bottom + 12})">{t.text}</text>
					{:else}
						<text class="tick xt" data-v={t.value} x={t.x} y={plotH - 8} text-anchor="middle">{t.text}</text>
					{/if}
				{/each}
				<text class="xprobe" visibility="hidden" aria-hidden="true" {@attach axisProbe((v) => (measure = v))}></text>
			{:else}
				{#each cats as cat, c}
					<text class="tick cat" x={m.left - 8} y={catPos(c)} text-anchor="end" dominant-baseline="middle">{trunc(cat, m.left - 14)}<title>{cat}</title></text>
				{/each}
			{/if}

			{#each segs as s (`${s.c}:${s.k}`)}
				{const ser = $derived(vis[s.k])}
				{const off = $derived(isStack ? 0 : s.k * (thick + 2))}
				{const start = $derived(catPos(s.c) - cluster / 2 + off)}
				{const p0 = $derived(V(s.lo))}
				{const p1 = $derived(V(s.hi))}
				<!-- neighbours: toward zero (inner) and away from zero (not the outermost) — each gives up 1px so the gap is 2px -->
				{const gapLo = $derived(isStack && (s.sign === 1 ? s.inner : !s.outer))}
				{const gapHi = $derived(isStack && (s.sign === 1 ? !s.outer : s.inner))}
				{const a = $derived(Math.min(p0, p1) + (horizontal ? (gapLo ? GAP : 0) : gapHi ? GAP : 0))}
				{const bEnd = $derived(Math.max(p0, p1) - (horizontal ? (gapHi ? GAP : 0) : gapLo ? GAP : 0))}
				{const d = $derived(horizontal
					? rr(a, start, bEnd - a, thick, barRadius, s.outer ? (s.sign === 1 ? { tr: true, br: true } : { tl: true, bl: true }) : {})
					: rr(start, a, thick, bEnd - a, barRadius, s.outer ? (s.sign === 1 ? { tl: true, tr: true } : { bl: true, br: true }) : {}))}
				{const tx = $derived(horizontal ? (s.sign === 1 ? Math.max(p0, p1) : Math.min(p0, p1)) : start + thick / 2)}
				{const ty = $derived(horizontal ? start + thick / 2 : s.sign === 1 ? Math.min(p0, p1) : Math.max(p0, p1))}
				{#if d}
					<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
					<path
						class={['bar', { act: !!onselect }]} fill={ser.color} role={onselect ? 'button' : 'img'} tabindex="0" data-cat={cats[s.c]} data-series={ser.name}
						aria-label={barLabel(cats[s.c], ser.name, s.v, Math.abs(s.hi - s.lo))}
						{d}
						onpointermove={() => (tip = tipFor(s, ser, tx, ty))}
						onfocus={() => (tip = tipFor(s, ser, tx, ty))}
						onblur={() => (tip = null)}
						onclick={onselect && (() => pick(s.c, ser.name, s.v))}
						onkeydown={onselect && activate(() => pick(s.c, ser.name, s.v))}
					/>
				{/if}
			{/each}

			<path class="axisline" d="M{m.left},{m.top}V{plotH - m.bottom}H{w - m.right}" />

			{#each refs as r}
				{#if horizontal}
					<line class="ref" x1={V(r.value)} x2={V(r.value)} y1={m.top} y2={plotH - m.bottom} />
					<text class="ref-label" x={V(r.value)} y={m.top - 6} text-anchor="middle">{refText(r)}</text>
				{:else}
					<line class="ref" x1={m.left} x2={w - m.right} y1={V(r.value)} y2={V(r.value)} />
					<text class="ref-label" x={w - m.right} y={V(r.value) - 5} text-anchor="end">{refText(r)}</text>
				{/if}
			{/each}

			{#if showValues && !percent}
				{#each cats as cat, c}
					{#if isStack || vis.length}
						{#each isStack ? [{ v: totals[c], k: 0 }] : vis.map((s, k) => ({ v: s.values[c] ?? 0, k })) as lab}
							{const end = $derived(isStack ? V(lab.v >= 0 ? Math.max(0, ...segs.filter((x) => x.c === c).map((x) => x.hi)) : Math.min(0, ...segs.filter((x) => x.c === c).map((x) => x.lo))) : V(lab.v))}
							{const pos = $derived(catPos(c) - cluster / 2 + (isStack ? 0 : lab.k * (thick + 2)) + thick / 2)}
							{#if horizontal}
								<text class="val" x={end + (lab.v >= 0 ? 6 : -6)} y={pos} text-anchor={lab.v >= 0 ? 'start' : 'end'} dominant-baseline="middle">{yFormat(lab.v)}</text>
							{:else}
								<text class="val" x={pos} y={end + (lab.v >= 0 ? -6 : 14)} text-anchor="middle">{yFormat(lab.v)}</text>
							{/if}
						{/each}
					{/if}
				{/each}
			{/if}
		</svg>

		{#if tip}
			<Tooltip x={tip.x} y={tip.y} width={w}>
				<div class="head">{tip.cat}</div>
				{#if tip.detail}<div class="detail">{tip.detail}</div>{/if}
				<div class="row"><span class="line-key" {@attach cssvars(() => ({ background: tip!.color }))}></span><b>{yFormat(tip.value)}</b><span class="name">{tipName(tip)}</span></div>
			</Tooltip>
		{/if}
	{/snippet}

	{#snippet table()}
		<table>
			<thead><tr><th>{L.category}</th>{#each all as s}<th>{s.name}</th>{/each}{#if details}<th>{L.details}</th>{/if}</tr></thead>
			<tbody>
				{#each cats as c, i}
					<tr><td>{c}</td>{#each all as s}<td>{#if s.values[i] == null}—{:else if onselect}<button type="button" class="act" onclick={() => pick(i, s.name, s.values[i]!)}>{yFormat(s.values[i]!)}</button>{:else}{yFormat(s.values[i]!)}{/if}</td>{/each}{#if details}<td>{details[i] ?? ''}</td>{/if}</tr>
				{/each}
			</tbody>
			{#if refs.length}
				<tfoot>
					{#each refs as r}<tr><th scope="row">{r.label ?? L.reference}</th><td colspan={all.length + 1}>{fmt(r.value)}</td></tr>{/each}
				</tfoot>
			{/if}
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
	svg { display: block; overflow: visible; }
	.grid { stroke: var(--tr-chart-grid-color, var(--tr-outline-variant)); stroke-opacity: var(--tr-chart-grid-opacity, 0.6); stroke-dasharray: var(--tr-chart-grid-dash, none); }
	.grid[data-zero='true'] { stroke-opacity: 1; }
	/* the axis lines (left and bottom edge of the plot): none in classic, ink in a theme that draws them */
	.axisline { fill: none; stroke: var(--tr-chart-axis-color, none); stroke-width: var(--tr-chart-axis-width, 1); shape-rendering: crispEdges; pointer-events: none; }
	.tick, .xprobe { fill: var(--tr-chart-tick-color, var(--tr-on-surface-variant)); font-family: var(--tr-chart-tick-font, inherit); font-size: var(--tr-text-xs); font-variant-numeric: tabular-nums; }
	.val { fill: var(--tr-on-surface-variant); font-size: var(--tr-text-xs); font-weight: 600; font-variant-numeric: tabular-nums; }
	.bar { outline: none; transition: filter var(--tr-dur-fast) var(--tr-ease); }
	.bar.act { cursor: pointer; }
	.bar:hover, .bar:focus-visible { filter: brightness(1.12) saturate(1.1); }
	.bar:focus-visible { stroke: var(--tr-on-surface); stroke-width: 2; }
	.ref { stroke: var(--tr-on-surface); stroke-width: 1.5; stroke-dasharray: 5 4; pointer-events: none; }
	.ref-label { fill: var(--tr-on-surface); font-size: var(--tr-text-xs); font-weight: 600; font-variant-numeric: tabular-nums; paint-order: stroke; stroke: var(--tr-surface); stroke-width: 3px; stroke-linejoin: round; pointer-events: none; }
	.head { color: var(--tr-on-surface-variant); margin-bottom: 4px; }
	.detail { color: var(--tr-on-surface-variant); margin: -2px 0 4px; max-width: 220px; white-space: normal; }
	.row { display: flex; align-items: center; gap: 8px; line-height: 1.5; }
	.row b { color: var(--tr-on-surface); font-variant-numeric: tabular-nums; }
	.name { color: var(--tr-on-surface-variant); }
	.line-key { width: 12px; height: 8px; border-radius: 2px; flex: none; }
</style>
