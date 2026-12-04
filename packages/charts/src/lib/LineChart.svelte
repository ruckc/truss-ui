<script module lang="ts">
	import { FRAME_DEFAULTS, type ChartFrameLabels } from './ChartFrame.svelte';

	export type LineChartLabels = ChartFrameLabels & {
		/** Name of the chart in its accessible name when there is no `title`. */
		name: string;
		/** Accessible name of the chart: its title (or `name`), the keyboard hint, and `lines` (the reference lines, from `referenceLine`, joined by commas; empty when there are none). */
		keys: (name: string, lines: string) => string;
		/** One reference line in that accessible name: its label and the value it marks. */
		referenceLine: (label: string, value: string) => string;
		/** Name of a reference line that has no label (accessible name and table row header). */
		reference: string;
		/** Name of the shaded band when `band.label` is not set. */
		band: string;
		/** Header of the x column in the table view when x is a date. */
		date: string;
		/** Header of the x column in the table view when x is a number. */
		x: string;
	};
	const DEFAULTS: LineChartLabels = {
		...FRAME_DEFAULTS,
		name: 'Line chart',
		keys: (name, lines) => `${name}. Use left and right arrow keys to read values.${lines && ` Reference lines: ${lines}.`}`,
		referenceLine: (label, value) => `${label} at ${value}`,
		reference: 'Reference',
		band: 'Band',
		date: 'Date',
		x: 'X'
	};
</script>

<script lang="ts">
	import ChartFrame from './ChartFrame.svelte';
	import { useLabels } from './labels.js';
	import { cssvars } from './cssvars.js';
	import Tooltip from './Tooltip.svelte';
	import { watchFill } from './fill.js';
	import type { Series, Band, ReferenceLine, ChartSelection } from './types.js';
	import { axisProbe, ESTIMATE, everyAxis, numberAxis, timeAxis, type AxisLayout, type Measure, type RotateOption, type TickContext } from './axis-ticks.js';
	import { fmtAxis, fmtValue, fmtX, isPos, linear, logLinear, logTicks, niceTicks, seriesColor, str, spreadLabels, labelGap, labelsFit, isDisplaced, estimateLabelWidth, MAX_SERIES } from './util.js';

	let {
		x,
		series,
		title,
		subtitle,
		height = 240,
		area = false,
		stacked = false,
		zeroBaseline = false,
		directLabels = 'auto',
		yFormat: yFormatProp,
		xFormat,
		band,
		referenceLines = [],
		xScale = 'linear',
		yScale: yScaleKind = 'linear',
		onselect,
		minLabelGap = 10,
		maxTicks,
		tickFormat,
		ticks: xTickValues,
		rotateLabels = false,
		locale = 'en-US',
		labels
	}: {
		/** Shared x positions: numbers or Dates. */
		x: (number | Date)[];
		/** Max 8 (fixed-order palette, never cycled). Fold extras into "Other" upstream. */
		series: Series[];
		title?: string;
		subtitle?: string;
		/**
		 * Plot height in px (default 240), or `'fill'` to size to the container's height. `'fill'` measures the
		 * parent with a ResizeObserver, so the parent needs a definite height (e.g. `height: 360px`, or a grid/flex
		 * track with a fixed size). A parent with `height: auto` collapses to the 120px minimum.
		 */
		height?: number | 'fill';
		area?: boolean;
		/** Only meaningful with `area`. `true` stacks the series; `'percent'` normalises each x to 100%. Missing values count as 0 in a stack; tooltips and the table show the raw values. */
		stacked?: boolean | 'percent';
		/** Ensures 0 is inside the y-domain. It does not draw a line at 0: add `referenceLines={[{ value: 0 }]}` for that. */
		zeroBaseline?: boolean;
		/**
		 * Name labels at the line ends (2 to 4 series; never for 1 or more than 4). `'auto'` (default) spaces the labels
		 * by their rendered line height, reserves a right margin as wide as the widest label, draws a leader line for
		 * any label moved away from its line end, and falls back to the legend alone when the labels cannot fit the
		 * plot height or would take too much of the width. `true` always draws them (no fallback). `false` is
		 * legend-only. The label text uses a text token; a series-colour marker links it to its line.
		 */
		directLabels?: boolean | 'auto';
		/** Formats y values for axis ticks, tooltip, table and reference lines. Default: compact ticks (1.2K), plain numbers elsewhere. */
		yFormat?: (n: number) => string;
		/** Formats x values (a Date when `x` holds Dates) for axis ticks, tooltip and table. Default: number or date-aware short format. */
		xFormat?: (x: number | Date) => string;
		/**
		 * A chart-level shaded envelope drawn behind the lines (e.g. a confidence or min/max range). `lo` and `hi` align
		 * with `x` by index; `null` in either leaves a gap. It widens the y-domain, appears in the tooltip and table as
		 * `lo – hi` under `label` (default "Band"), and uses `color` (default: the first series' colour).
		 * Ignored when `stacked` is on.
		 */
		band?: Band;
		/** Emphasised, labelled horizontal lines. Their values widen the y-domain; they are also announced in the chart's accessible name and listed under the table view. */
		referenceLines?: ReferenceLine[];
		/**
		 * `'log'` plots x on a base-10 log axis with ticks at powers of 10. Points with x <= 0 are dropped (not drawn,
		 * not in the tooltip or table). Ignored for Date x values.
		 */
		xScale?: 'linear' | 'log';
		/**
		 * `'log'` plots y on a base-10 log axis with ticks at powers of 10. Values <= 0 (including band and
		 * reference values) are treated as missing and shown as an em dash; area fills run down to the axis
		 * minimum. `stacked` is ignored (series draw independently).
		 */
		yScale?: 'linear' | 'log';
		/** Called with the nearest `x` / `index`, the `series` and its raw `value` when the plot is clicked (the series nearest the pointer) or Enter / Space is pressed on a position reached with the arrow keys (the first visible series with a value). Also makes the table view's value cells buttons. Sets a pointer cursor on the plot. */
		onselect?: (d: ChartSelection) => void;
		/** Least space (px) between two x-axis labels; ticks thin out until their measured labels keep it. Default 10. */
		minLabelGap?: number;
		/** Most x-axis ticks to show (after the fit by width). */
		maxTicks?: number;
		/**
		 * Text of an x-axis tick (a Date when `x` holds Dates). `ctx.interval` is the density the axis chose (for dates
		 * `{ kind: 'time', unit, step, name }`, e.g. `name: '3h'` or `'1d'`), so the text can follow it: "14:00" at hour steps,
		 * "Dec 4" at day steps. Also `index`, `first` and `boundary` (a new day below 1-day steps). Wins over `xFormat` on the axis;
		 * tooltips and the table keep `xFormat` (the full value of every point).
		 */
		tickFormat?: (x: number | Date, ctx: TickContext) => string;
		/** Exact x-axis ticks (numbers or Dates), drawn as given instead of the automatic choice. */
		ticks?: (number | Date)[];
		/** Opt-in fallback: `true` draws the x labels at -45° (more of them fit; the plot gives up bottom room for them); `'auto'` only when level labels would have to thin out. Default `false`. */
		rotateLabels?: RotateOption;
		/** Locale of the default date texts (axis, tooltip, table). Default `'en-US'`. */
		locale?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<LineChartLabels>;
	} = $props();

	const L = useLabels('LineChart', DEFAULTS, () => labels);

	const yFormat = $derived(yFormatProp ?? fmtValue);
	const yTick = $derived(yFormatProp ?? fmtAxis);

	let hidden = $state<string[]>([]);
	let hover = $state<number | null>(null);

	const isDate = $derived(x[0] instanceof Date);
	const xLog = $derived(xScale === 'log' && !isDate);
	const yLog = $derived(yScaleKind === 'log');
	/** Indices of x kept after dropping non-positive x on a log axis. */
	const ix = $derived(x.map((_, i) => i).filter((i) => !xLog || +x[i] > 0));
	const clean = (v: number | null | undefined) => (v == null || (yLog && !isPos(v)) ? null : v);
	const pick = (vals: (number | null)[]) => ix.map((i) => clean(vals[i]));
	const all = $derived(series.slice(0, MAX_SERIES).map((s, i) => ({ ...s, i, color: s.color ?? seriesColor(i), values: pick(s.values) })));
	const vis = $derived(all.filter((s) => !hidden.includes(s.name)));
	const xs = $derived(ix.map((i) => +x[i]));
	const isStack = $derived(area && !!stacked && !yLog);
	const percent = $derived(isStack && stacked === 'percent');
	const bandData = $derived(band && !isStack ? { lo: pick(band.lo), hi: pick(band.hi) } : null);
	const bandAt = (i: number) => { const lo = bandData?.lo[i], hi = bandData?.hi[i]; return lo != null && hi != null ? { lo, hi } : null; };
	const bandColor = $derived(band?.color ?? all[0]?.color ?? 'var(--tr-outline)');
	const bandLabel = $derived(band?.label ?? L.band);
	const refs = $derived(referenceLines.filter((r) => !yLog || isPos(r.value)));
	const xSpan = $derived(Math.max(...xs) - Math.min(...xs));
	/** Smallest gap between neighbouring x values: below a day, dates show their time of day in the tooltip and table. */
	const xStep = $derived(xs.reduce((a, v, i) => (i ? Math.min(a, Math.abs(v - xs[i - 1])) : a), Infinity));
	const fx = (v: number) => (xFormat ? xFormat(isDate ? new Date(v) : v) : fmtX(v, xSpan, isDate, xSpan <= 1728e5 || xStep < 864e5, locale));
	/** The x-axis label measure: an estimate until the probe in the svg is mounted, then the real font. */
	let measure = $state<Measure>(ESTIMATE);
	const asX = (v: number) => (isDate ? new Date(v) : v);
	/** The x ticks and their labels for plot width `w` and x scale `X`: thinned until the measured labels fit (#351). */
	const xAxis = (X: (v: number) => number, w: number): AxisLayout<number> => {
		if (!xs.length) return { interval: null, ticks: [], rotated: false, extent: 0 };
		const lo = Math.min(...xs), hi = Math.max(...xs);
		const format = tickFormat ? (v: number, c: TickContext) => str(tickFormat(asX(v), c)) : xFormat ? (v: number) => str(xFormat(asX(v))) : undefined;
		const o = { pos: X, measure, lo: 0, hi: w, gap: minLabelGap, maxTicks, rotate: rotateLabels, ticks: xTickValues?.map((t) => +t) };
		if (isDate) return timeAxis(lo, hi, { ...o, format, locale, minStep: xStep });
		const fmt = format ?? fmtValue;
		if (xLog) return everyAxis(logTicks(lo, hi).ticks.filter((t) => t >= lo && t <= hi), { ...o, format: fmt });
		if (xs.length <= 8) return everyAxis(xs, { ...o, format: fmt });
		const start = niceTicks(lo, hi, Math.max(2, Math.floor(w / 100))).ticks;
		return numberAxis(lo, hi, { ...o, format: fmt, startStep: start[1] - start[0] });
	};
	const refsText = $derived(refs.map((r) => L.referenceLine(r.label ?? L.reference, yFormat(r.value))).join(', '));
	const rangeText = (b: { lo: number; hi: number }) => `${yFormat(b.lo)} – ${yFormat(b.hi)}`;

	let wrap = $state<HTMLElement>();
	let fillH = $state(240);
	const fill = $derived(height === 'fill');
	const H = $derived(height === 'fill' ? fillH : height);
	$effect(() => {
		if (!fill || !wrap) return;
		return watchFill(wrap, 'svg[role=group]', (h) => (fillH = h));
	});
	/** Per visible series: [lo, hi] band at each x (stacked), else lo = 0, hi = value. */
	const bands = $derived.by(() => {
		if (!isStack) return vis.map((s) => s.values.map((v) => (v == null ? null : { lo: 0, hi: v })));
		const out = vis.map((s) => s.values.map(() => ({ lo: 0, hi: 0 })));
		xs.forEach((_, i) => {
			const total = percent ? vis.reduce((a, s) => a + Math.abs(s.values[i] ?? 0), 0) || 1 : 1;
			let acc = 0;
			vis.forEach((s, k) => {
				const v = percent ? (Math.abs(s.values[i] ?? 0) / total) * 100 : (s.values[i] ?? 0);
				out[k][i] = { lo: acc, hi: acc + v };
				acc += v;
			});
		});
		return out;
	});
	// only read in percent mode, which is always stacked: every band is then filled in
	const share = (i: number, k: number) => { const b = bands[k][i]!; return b.hi - b.lo; };
	// built in script: interpolating in markup would add unreachable `?? ''` branches
	const areaPath = (seg: number[], X: (v: number) => number, Y: (v: number) => number, k: number) =>
		`M${seg.map((i) => `${X(xs[i])},${Y(bands[k][i]!.hi)}`).join(' L')} L${seg.toReversed().map((i) => `${X(xs[i])},${Y(bands[k][i]!.lo)}`).join(' L')}Z`;
	const tipName = (name: string, i: number, k: number) => `${name}${percent && vis[k].values[i] != null ? ` · ${fmtValue(share(i, k))}%` : ''}`;
	const cellText = (s: (typeof all)[number], i: number) =>
		`${s.values[i] == null ? '—' : str(yFormat(s.values[i]!))}${percent && s.values[i] != null && !hidden.includes(s.name) ? ` (${fmtValue(share(i, vis.indexOf(s)))}%)` : ''}`;
	/** Direct labels are possible: not switched off, and 2 to 4 series. */
	const cand = $derived(directLabels !== false && all.length > 1 && all.length <= 4);
	let svgEl = $state<SVGSVGElement>();
	/** Rendered label metrics; null until measured (server render, first client paint), when estimates stand in. */
	let meas = $state<{ lh: number; w: Record<string, number> } | null>(null);
	$effect(() => {
		if (!cand || !svgEl) return;
		const el = svgEl, names = all.map((s) => s.name);
		let live = true;
		const measure = () => {
			// fonts.ready can settle after the probes have left (the labels re-laid out): nothing to measure then
			const probes = live ? [...el.querySelectorAll<SVGTextElement>('text.dprobe')] : [];
			if (probes.length < names.length) return;
			const cs = getComputedStyle(probes[0]);
			meas = { lh: parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.4, w: Object.fromEntries(names.map((n, i) => [n, probes[i].getComputedTextLength()])) };
		};
		measure();
		document.fonts.ready.then(measure);
		return () => (live = false);
	});
	/** Reports position `i` (into the kept x) for the series called `name`. */
	const choose = (i: number, name: string) => {
		const v = all.find((s) => s.name === name)?.values[i];
		if (v != null) onselect?.({ index: ix[i], x: x[ix[i]], series: name, value: v });
	};
	const items = $derived(all.map((s) => ({ name: s.name, color: s.color, hidden: hidden.includes(s.name) })));
	const toggle = (n: string) => (hidden = hidden.includes(n) ? hidden.filter((h) => h !== n) : [...hidden, n]);

	const yDom = $derived.by(() => {
		let lo = Infinity, hi = -Infinity;
		const add = (v: number) => { if (!yLog || v > 0) { lo = Math.min(lo, v); hi = Math.max(hi, v); } };
		for (const b of bands) for (const v of b) if (v != null) { add(v.lo); add(v.hi); }
		for (let i = 0; i < xs.length; i++) { const b = bandAt(i); if (b) { add(b.lo); add(b.hi); } }
		for (const r of refs) add(r.value);
		if (percent) hi = 100;
		if (!isFinite(lo)) { lo = yLog ? 1 : 0; hi = yLog ? 10 : 1; }
		if (!yLog && (area || zeroBaseline)) lo = Math.min(lo, 0);
		return yLog ? logTicks(lo, hi) : niceTicks(lo, hi, 5);
	});

	function segments(values: (number | null)[], forceGaps = false) {
		if (isStack && !forceGaps) return [values.map((_, i) => i)];
		const out: number[][] = [];
		let cur: number[] = [];
		values.forEach((v, i) => { if (v == null) { if (cur.length) out.push(cur); cur = []; } else cur.push(i); });
		if (cur.length) out.push(cur);
		return out;
	}
</script>

{#snippet chart()}
<ChartFrame {title} {subtitle} {items} ontoggle={toggle} labels={{ chart: L.chart, table: L.table, legend: L.legend }}>
	{#snippet plot(w)}
		{@const height = H}
		{@const endAt = vis.map((s, si) => ({ s, si, xi: s.values.findLastIndex((v) => v != null) })).filter((e) => e.xi >= 0)}
		{@const lh = meas?.lh ?? 20}
		{@const gap = labelGap(lh)}
		{@const widest = Math.max(0, ...endAt.map((e) => meas?.w[e.s.name] ?? estimateLabelWidth(e.s.name)))}
		{@const gutter = 24 + Math.ceil(widest) + 6}
		{@const show = cand && (directLabels === true || (labelsFit(endAt.length, gap, 12 + lh / 2, height - 26 - lh / 2) && gutter <= w * 0.4))}
		{@const right = show ? gutter : 14}
		{@const X = (xLog ? logLinear : linear)(Math.min(...xs), Math.max(...xs), 46, w - right)}
		{@const ax = xAxis(X, w)}
		{@const m = { top: 12, right, bottom: Math.max(26, ax.extent), left: 46 }}
		{@const Y = (yLog ? logLinear : linear)(yDom.min, yDom.max, height - m.bottom, 12)}
		{@const ends = endAt.map((e) => ({ s: e.s, xi: e.xi, y: Y(bands[e.si][e.xi]!.hi) }))}
		{@const labelLo = 12 + lh / 2}
		{@const labelHi = height - m.bottom - lh / 2}
		{@const labelY = spreadLabels(ends.map((e) => e.y), gap, labelLo, labelHi)}

		<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
		<svg
			bind:this={svgEl} width={w} {height} role="group" tabindex="0" class:act={!!onselect}
			aria-label={L.keys(title ?? L.name, refsText)}
			onpointermove={(e) => {
				const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
				let best = 0;
				for (let i = 1; i < xs.length; i++) if (Math.abs(X(xs[i]) - px) < Math.abs(X(xs[best]) - px)) best = i;
				hover = best;
			}}
			onclick={onselect && ((e) => {
				const r = e.currentTarget.getBoundingClientRect();
				const px = e.clientX - r.left, py = e.clientY - r.top;
				let best = 0;
				for (let i = 1; i < xs.length; i++) if (Math.abs(X(xs[i]) - px) < Math.abs(X(xs[best]) - px)) best = i;
				let k = -1;
				vis.forEach((s, si) => { if (bands[si][best] != null && (k < 0 || Math.abs(Y(bands[si][best]!.hi) - py) < Math.abs(Y(bands[k][best]!.hi) - py))) k = si; });
				if (k >= 0) choose(best, vis[k].name);
			})}
			onpointerleave={() => (hover = null)}
			onblur={() => (hover = null)}
			onkeydown={(e) => {
				if (e.key === 'ArrowRight') hover = Math.min(xs.length - 1, (hover ?? -1) + 1);
				else if (e.key === 'ArrowLeft') hover = Math.max(0, (hover ?? xs.length) - 1);
				else if (e.key === 'Escape') hover = null;
				else if ((e.key === 'Enter' || e.key === ' ') && onselect && hover != null) { const s = vis.find((q) => q.values[hover!] != null); if (s) choose(hover, s.name); }
				else return;
				e.preventDefault();
			}}
		>
			{#each yDom.ticks as t}
				<line class="grid" x1={m.left} x2={w - m.right} y1={Y(t)} y2={Y(t)} />
				<text class="tick" x={m.left - 8} y={Y(t)} text-anchor="end" dominant-baseline="middle">{yTick(t)}</text>
			{/each}
			{#each ax.ticks as t}
				{#if ax.rotated}
					<text class="tick xt" data-v={t.value} x={t.x} y={height - m.bottom + 12} text-anchor="end" transform="rotate(-45 {t.x} {height - m.bottom + 12})">{t.text}</text>
				{:else}
					<text class="tick xt" data-v={t.value} x={t.x} y={height - 8} text-anchor="middle">{t.text}</text>
				{/if}
			{/each}
			<text class="xprobe" visibility="hidden" aria-hidden="true" {@attach axisProbe((v) => (measure = v))}></text>

			{#if bandData}
				{#each segments(bandData.lo.map((_, i) => (bandAt(i) ? 0 : null)), true) as seg}
					<path class="band" fill={bandColor} d="M{seg.map((i) => `${X(xs[i])},${Y(bandAt(i)!.hi)}`).join(' L')} L{seg.toReversed().map((i) => `${X(xs[i])},${Y(bandAt(i)!.lo)}`).join(' L')}Z" />
				{/each}
			{/if}

			{#each vis as s, si (s.name)}
				{#if area}
					{#each segments(s.values) as seg}
						<path class="area" class:stack={isStack} fill={s.color}
							d={areaPath(seg, X, Y, si)} />
					{/each}
				{/if}
				<path class="line" pathLength="1" stroke={s.color} color={s.color} d={segments(s.values).map((seg) => seg.map((i, k) => `${k ? 'L' : 'M'}${X(xs[i]).toFixed(1)},${Y(bands[si][i]!.hi).toFixed(1)}`).join(' ')).join(' ')} />
			{/each}
			<path class="axisline" d="M{m.left},{m.top}V{height - m.bottom}H{w - m.right}" />

			{#each refs as r}
				<line class="ref" x1={m.left} x2={w - m.right} y1={Y(r.value)} y2={Y(r.value)} />
				{#if r.label}<text class="reflabel" x={m.left + 4} y={Y(r.value) - 4}>{r.label}</text>{/if}
			{/each}

			{#if cand}
				<g class="probes" visibility="hidden" aria-hidden="true">{#each all as s}<text class="dprobe" x="0" y="0">{s.name}</text>{/each}</g>
			{/if}
			{#if show}
				{#each ends as e, k}
					{#if isDisplaced(e.y, labelY[k], lh / 3)}
						<line class="leader" stroke={e.s.color} x1={X(xs[e.xi]) + 2} y1={e.y} x2={w - m.right + 12} y2={labelY[k]} />
					{/if}
					<circle class="dkey" fill={e.s.color} cx={w - m.right + 16} cy={labelY[k]} r="3.5" />
					<text class="direct" x={w - m.right + 24} y={labelY[k]} dominant-baseline="middle">{e.s.name}</text>
				{/each}
			{/if}

			{#if hover != null}
				<line class="cross" x1={X(xs[hover])} x2={X(xs[hover])} y1={m.top} y2={height - m.bottom} />
				{#each vis as s, si}
					{#if bands[si][hover] != null}<circle class="dot" cx={X(xs[hover])} cy={Y(bands[si][hover]!.hi)} r="4" fill={s.color} />{/if}
				{/each}
			{/if}
		</svg>

		{#if hover != null}
			<Tooltip x={X(xs[hover])} y={height / 2} width={w}>
				<div class="head">{fx(xs[hover])}</div>
				{#each vis as s, si}
					<div class="row"><span class="line-key" {@attach cssvars(() => ({ background: s.color }))}></span><b>{s.values[hover] == null ? '—' : yFormat(s.values[hover]!)}</b><span class="name">{tipName(s.name, hover, si)}</span></div>
				{/each}
				{#if bandAt(hover)}
					<div class="row"><span class="band-key" {@attach cssvars(() => ({ background: bandColor }))}></span><b>{rangeText(bandAt(hover)!)}</b><span class="name">{bandLabel}</span></div>
				{/if}
			</Tooltip>
		{/if}
	{/snippet}

	{#snippet table()}
		<table>
			<thead><tr><th>{isDate ? L.date : L.x}</th>{#each all as s}<th>{s.name}</th>{/each}{#if bandData}<th>{bandLabel}</th>{/if}</tr></thead>
			<tbody>
				{#each xs as v, i}
					<tr><td>{fx(v)}</td>{#each all as s}<td>{#if onselect && s.values[i] != null}<button type="button" class="act" onclick={() => choose(i, s.name)}>{cellText(s, i)}</button>{:else}{cellText(s, i)}{/if}</td>{/each}{#if bandData}<td>{bandAt(i) ? rangeText(bandAt(i)!) : '—'}</td>{/if}</tr>
				{/each}
			</tbody>
			{#if refs.length}
				<tfoot>
					{#each refs as r}<tr><th scope="row">{r.label ?? L.reference}</th><td colspan={all.length + (bandData ? 1 : 0)}>{yFormat(r.value)}</td></tr>{/each}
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
	svg { display: block; outline: none; overflow: visible; }
	svg.act { cursor: pointer; }
	svg:focus-visible { border-radius: var(--tr-radius-sm); box-shadow: var(--tr-focus-ring); }
	.grid { stroke: var(--tr-chart-grid-color, var(--tr-outline-variant)); stroke-opacity: var(--tr-chart-grid-opacity, 0.6); stroke-dasharray: var(--tr-chart-grid-dash, none); stroke-width: 1; }
	/* the axis lines (left and bottom edge of the plot): none in classic, ink in a theme that draws them */
	.axisline { fill: none; stroke: var(--tr-chart-axis-color, none); stroke-width: var(--tr-chart-axis-width, 1); shape-rendering: crispEdges; pointer-events: none; }
	.tick, .xprobe { fill: var(--tr-chart-tick-color, var(--tr-on-surface-variant)); font-family: var(--tr-chart-tick-font, inherit); font-size: var(--tr-text-xs); font-variant-numeric: tabular-nums; }
	.line { fill: none; stroke-width: var(--tr-chart-line-width, 2); stroke-linejoin: round; stroke-linecap: round; filter: var(--tr-chart-line-glow, none); }
	/* an unstacked area: its tint, and an optional fade toward the baseline (a mask image, e.g. linear-gradient(#000, transparent)) */
	.area { fill-opacity: var(--tr-chart-area-opacity, 0.14); -webkit-mask-image: var(--tr-chart-area-fade, none); mask-image: var(--tr-chart-area-fade, none); }
	.area.stack { fill-opacity: 0.55; -webkit-mask-image: none; mask-image: none; }
	/* the load orchestration a theme can opt into (--tr-load-dur, 0s by default; no travel under reduced motion): the lines draw in
	   along their length (pathLength 1) and the areas rise from the baseline. Nothing stays applied once it ends. */
	.line, .area { animation-duration: calc(var(--tr-load-dur, 0s) * var(--tr-motion-distance)); animation-timing-function: var(--tr-load-ease, var(--tr-ease)); animation-fill-mode: backwards; }
	.line { animation-name: tr-draw; }
	.area { animation-name: tr-rise; transform-box: fill-box; transform-origin: 50% 100%; }
	@keyframes tr-draw { from { stroke-dasharray: 1; stroke-dashoffset: 1; } to { stroke-dasharray: 1; stroke-dashoffset: 0; } }
	@keyframes tr-rise { from { opacity: 0; transform: scaleY(0.6); } }
	.band { fill-opacity: 0.18; stroke: none; }
	.ref { stroke: var(--tr-on-surface); stroke-width: 1.5; stroke-dasharray: 6 3; }
	.reflabel { fill: var(--tr-on-surface); font-size: var(--tr-text-xs); font-weight: 600; }
	.band-key { width: 12px; height: 8px; border-radius: 2px; flex: none; opacity: 0.4; }
	.fillwrap { height: 100%; min-height: 0; overflow: hidden; }
	.leader { stroke-width: 1; stroke-opacity: 0.7; }
	.direct, .dprobe { fill: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); font-weight: 600; }
	.cross { stroke: var(--tr-outline); stroke-width: 1; stroke-dasharray: 3 3; }
	.dot { stroke: var(--tr-surface-container-low); stroke-width: 2; }
	.head { color: var(--tr-on-surface-variant); margin-bottom: 4px; }
	.row { display: flex; align-items: center; gap: 8px; line-height: 1.5; }
	.row b { color: var(--tr-on-surface); font-variant-numeric: tabular-nums; min-width: 44px; text-align: right; }
	.name { color: var(--tr-on-surface-variant); }
	.line-key { width: 12px; height: 2px; border-radius: 1px; flex: none; }
</style>
