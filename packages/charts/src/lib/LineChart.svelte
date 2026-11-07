<script lang="ts">
	import ChartFrame from './ChartFrame.svelte';
	import Tooltip from './Tooltip.svelte';
	import type { Series, Band, ReferenceLine } from './types.js';
	import { fmtAxis, fmtValue, fmtX, isPos, linear, logLinear, logTicks, niceTicks, seriesColor, str, spreadLabels, MAX_SERIES } from './util.js';

	let {
		x,
		series,
		title,
		subtitle,
		height = 240,
		area = false,
		stacked = false,
		zeroBaseline = false,
		directLabels = true,
		yFormat = fmtValue,
		xFormat,
		band,
		referenceLines = [],
		xScale = 'linear',
		yScale: yScaleKind = 'linear'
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
		/** Name labels at line ends when ≤ 4 series. */
		directLabels?: boolean;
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
	} = $props();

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
	const bandLabel = $derived(band?.label ?? 'Band');
	const refs = $derived(referenceLines.filter((r) => !yLog || isPos(r.value)));
	const xSpan = $derived(Math.max(...xs) - Math.min(...xs));
	const fx = (v: number) => (xFormat ? xFormat(isDate ? new Date(v) : v) : fmtX(v, xSpan, isDate));
	const refsText = $derived(refs.map((r) => `${r.label ?? 'Reference'} at ${yFormat(r.value)}`).join(', '));
	const rangeText = (b: { lo: number; hi: number }) => `${yFormat(b.lo)} – ${yFormat(b.hi)}`;

	let wrap = $state<HTMLElement>();
	let fillH = $state(240);
	const fill = $derived(height === 'fill');
	const H = $derived(height === 'fill' ? fillH : height);
	$effect(() => {
		if (!fill || !wrap) return;
		const el = wrap;
		const measure = () => {
			const fig = el.querySelector('figure'), svg = el.querySelector('svg[role=group]');
			if (!fig || !svg) return;
			fillH = Math.max(120, Math.floor(el.clientHeight - (fig.getBoundingClientRect().height - svg.getBoundingClientRect().height)));
		};
		const ro = new ResizeObserver(measure);
		ro.observe(el);
		measure();
		return () => ro.disconnect();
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
	const labelled = $derived(directLabels && all.length > 1 && all.length <= 4);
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
<ChartFrame {title} {subtitle} {items} ontoggle={toggle}>
	{#snippet plot(w)}
		{@const height = H}
		{@const m = { top: 12, right: labelled ? 92 : 14, bottom: 26, left: 46 }}
		{@const X = (xLog ? logLinear : linear)(Math.min(...xs), Math.max(...xs), m.left, w - m.right)}
		{@const Y = (yLog ? logLinear : linear)(yDom.min, yDom.max, height - m.bottom, m.top)}
		{@const xTicks = xLog ? logTicks(Math.min(...xs), Math.max(...xs)).ticks.filter((t) => t >= Math.min(...xs) && t <= Math.max(...xs)) : xs.length <= 8 ? xs : niceTicks(Math.min(...xs), Math.max(...xs), Math.max(2, Math.floor(w / 100))).ticks.filter((t) => t >= Math.min(...xs) && t <= Math.max(...xs))}
		{@const ends = vis.map((s, si) => { const k = s.values.findLastIndex((v) => v != null); return k < 0 ? null : { s, y: Y(bands[si][k]!.hi) }; }).filter((e) => !!e)}
		{@const labelY = spreadLabels(ends.map((e) => e.y), 14, m.top + 4, height - m.bottom)}

		<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
		<svg
			width={w} {height} role="group" tabindex="0"
			aria-label="{title ?? 'Line chart'}. Use left and right arrow keys to read values.{refsText && ` Reference lines: ${refsText}.`}"
			onpointermove={(e) => {
				const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
				let best = 0;
				for (let i = 1; i < xs.length; i++) if (Math.abs(X(xs[i]) - px) < Math.abs(X(xs[best]) - px)) best = i;
				hover = best;
			}}
			onpointerleave={() => (hover = null)}
			onblur={() => (hover = null)}
			onkeydown={(e) => {
				if (e.key === 'ArrowRight') hover = Math.min(xs.length - 1, (hover ?? -1) + 1);
				else if (e.key === 'ArrowLeft') hover = Math.max(0, (hover ?? xs.length) - 1);
				else if (e.key === 'Escape') hover = null;
				else return;
				e.preventDefault();
			}}
		>
			{#each yDom.ticks as t}
				<line class="grid" x1={m.left} x2={w - m.right} y1={Y(t)} y2={Y(t)} />
				<text class="tick" x={m.left - 8} y={Y(t)} text-anchor="end" dominant-baseline="middle">{fmtAxis(t)}</text>
			{/each}
			{#each xTicks as t}
				<text class="tick" x={X(t)} y={height - 8} text-anchor="middle">{fx(t)}</text>
			{/each}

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
				<path class="line" stroke={s.color} d={segments(s.values).map((seg) => seg.map((i, k) => `${k ? 'L' : 'M'}${X(xs[i]).toFixed(1)},${Y(bands[si][i]!.hi).toFixed(1)}`).join(' ')).join(' ')} />
			{/each}

			{#each refs as r}
				<line class="ref" x1={m.left} x2={w - m.right} y1={Y(r.value)} y2={Y(r.value)} />
				{#if r.label}<text class="reflabel" x={m.left + 4} y={Y(r.value) - 4}>{r.label}</text>{/if}
			{/each}

			{#each ends as e, k}
				{#if labelled}<text class="direct" x={w - m.right + 8} y={labelY[k]} dominant-baseline="middle">{e.s.name}</text>{/if}
			{/each}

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
					<div class="row"><span class="line-key" style:background={s.color}></span><b>{s.values[hover] == null ? '—' : yFormat(s.values[hover]!)}</b><span class="name">{tipName(s.name, hover, si)}</span></div>
				{/each}
				{#if bandAt(hover)}
					<div class="row"><span class="band-key" style:background={bandColor}></span><b>{rangeText(bandAt(hover)!)}</b><span class="name">{bandLabel}</span></div>
				{/if}
			</Tooltip>
		{/if}
	{/snippet}

	{#snippet table()}
		<table>
			<thead><tr><th>{isDate ? 'Date' : 'X'}</th>{#each all as s}<th>{s.name}</th>{/each}{#if bandData}<th>{bandLabel}</th>{/if}</tr></thead>
			<tbody>
				{#each xs as v, i}
					<tr><td>{fx(v)}</td>{#each all as s}<td>{cellText(s, i)}</td>{/each}{#if bandData}<td>{bandAt(i) ? rangeText(bandAt(i)!) : '—'}</td>{/if}</tr>
				{/each}
			</tbody>
			{#if refs.length}
				<tfoot>
					{#each refs as r}<tr><th scope="row">{r.label ?? 'Reference'}</th><td colspan={all.length + (bandData ? 1 : 0)}>{yFormat(r.value)}</td></tr>{/each}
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
	svg:focus-visible { border-radius: var(--tr-radius-sm); box-shadow: var(--tr-focus-ring); }
	.grid { stroke: var(--tr-outline-variant); stroke-opacity: 0.6; stroke-width: 1; }
	.tick { fill: var(--tr-on-surface-variant); font-size: var(--tr-text-xs); font-variant-numeric: tabular-nums; }
	.line { fill: none; stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
	.area { fill-opacity: 0.14; }
	.area.stack { fill-opacity: 0.55; }
	.band { fill-opacity: 0.18; stroke: none; }
	.ref { stroke: var(--tr-on-surface); stroke-width: 1.5; stroke-dasharray: 6 3; }
	.reflabel { fill: var(--tr-on-surface); font-size: var(--tr-text-xs); font-weight: 600; }
	.band-key { width: 12px; height: 8px; border-radius: 2px; flex: none; opacity: 0.4; }
	.fillwrap { height: 100%; min-height: 0; overflow: hidden; }
	.direct { fill: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); font-weight: 600; }
	.cross { stroke: var(--tr-outline); stroke-width: 1; stroke-dasharray: 3 3; }
	.dot { stroke: var(--tr-surface-container-low); stroke-width: 2; }
	.head { color: var(--tr-on-surface-variant); margin-bottom: 4px; }
	.row { display: flex; align-items: center; gap: 8px; line-height: 1.5; }
	.row b { color: var(--tr-on-surface); font-variant-numeric: tabular-nums; min-width: 44px; text-align: right; }
	.name { color: var(--tr-on-surface-variant); }
	.line-key { width: 12px; height: 2px; border-radius: 1px; flex: none; }
</style>
