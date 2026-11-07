<script lang="ts">
	import ChartFrame from './ChartFrame.svelte';
	import Tooltip from './Tooltip.svelte';
	import type { Series } from './types.js';
	import { fmtAxis, fmtValue, fmtX, linear, niceTicks, seriesColor, str, spreadLabels, MAX_SERIES } from './util.js';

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
		yFormat = fmtValue
	}: {
		/** Shared x positions: numbers or Dates. */
		x: (number | Date)[];
		/** Max 8 (fixed-order palette, never cycled). Fold extras into "Other" upstream. */
		series: Series[];
		title?: string;
		subtitle?: string;
		height?: number;
		area?: boolean;
		/** Only meaningful with `area`. `true` stacks the series; `'percent'` normalises each x to 100%. Missing values count as 0 in a stack; tooltips and the table show the raw values. */
		stacked?: boolean | 'percent';
		zeroBaseline?: boolean;
		/** Name labels at line ends when ≤ 4 series. */
		directLabels?: boolean;
		yFormat?: (n: number) => string;
	} = $props();

	let hidden = $state<string[]>([]);
	let hover = $state<number | null>(null);

	const all = $derived(series.slice(0, MAX_SERIES).map((s, i) => ({ ...s, i, color: s.color ?? seriesColor(i) })));
	const vis = $derived(all.filter((s) => !hidden.includes(s.name)));
	const isDate = $derived(x[0] instanceof Date);
	const xs = $derived(x.map((v) => +v));
	const isStack = $derived(area && !!stacked);
	const percent = $derived(area && stacked === 'percent');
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

	const yScale = $derived.by(() => {
		let lo = Infinity, hi = -Infinity;
		for (const b of bands) for (const v of b) if (v != null) { lo = Math.min(lo, v.lo, v.hi); hi = Math.max(hi, v.lo, v.hi); }
		if (percent) hi = 100;
		if (!isFinite(lo)) { lo = 0; hi = 1; }
		if (area || zeroBaseline) lo = Math.min(lo, 0);
		return niceTicks(lo, hi, 5);
	});

	function segments(values: (number | null)[]) {
		if (isStack) return [values.map((_, i) => i)];
		const out: number[][] = [];
		let cur: number[] = [];
		values.forEach((v, i) => { if (v == null) { if (cur.length) out.push(cur); cur = []; } else cur.push(i); });
		if (cur.length) out.push(cur);
		return out;
	}
</script>

<ChartFrame {title} {subtitle} {items} ontoggle={toggle}>
	{#snippet plot(w)}
		{@const m = { top: 12, right: labelled ? 92 : 14, bottom: 26, left: 46 }}
		{@const X = linear(Math.min(...xs), Math.max(...xs), m.left, w - m.right)}
		{@const Y = linear(yScale.min, yScale.max, height - m.bottom, m.top)}
		{@const span = Math.max(...xs) - Math.min(...xs)}
		{@const xTicks = xs.length <= 8 ? xs : niceTicks(Math.min(...xs), Math.max(...xs), Math.max(2, Math.floor(w / 100))).ticks.filter((t) => t >= Math.min(...xs) && t <= Math.max(...xs))}
		{@const ends = vis.map((s, si) => { const k = s.values.findLastIndex((v) => v != null); return k < 0 ? null : { s, y: Y(bands[si][k]!.hi) }; }).filter((e) => !!e)}
		{@const labelY = spreadLabels(ends.map((e) => e.y), 14, m.top + 4, height - m.bottom)}

		<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
		<svg
			width={w} {height} role="group" tabindex="0"
			aria-label="{title ?? 'Line chart'}. Use left and right arrow keys to read values."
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
			{#each yScale.ticks as t}
				<line class="grid" x1={m.left} x2={w - m.right} y1={Y(t)} y2={Y(t)} />
				<text class="tick" x={m.left - 8} y={Y(t)} text-anchor="end" dominant-baseline="middle">{fmtAxis(t)}</text>
			{/each}
			{#each xTicks as t}
				<text class="tick" x={X(t)} y={height - 8} text-anchor="middle">{fmtX(t, span, isDate)}</text>
			{/each}

			{#each vis as s, si (s.name)}
				{#if area}
					{#each segments(s.values) as seg}
						<path class="area" class:stack={isStack} fill={s.color}
							d={areaPath(seg, X, Y, si)} />
					{/each}
				{/if}
				<path class="line" stroke={s.color} d={segments(s.values).map((seg) => seg.map((i, k) => `${k ? 'L' : 'M'}${X(xs[i]).toFixed(1)},${Y(bands[si][i]!.hi).toFixed(1)}`).join(' ')).join(' ')} />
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
				<div class="head">{fmtX(xs[hover], span, isDate)}</div>
				{#each vis as s, si}
					<div class="row"><span class="line-key" style:background={s.color}></span><b>{s.values[hover] == null ? '—' : yFormat(s.values[hover]!)}</b><span class="name">{tipName(s.name, hover, si)}</span></div>
				{/each}
			</Tooltip>
		{/if}
	{/snippet}

	{#snippet table()}
		<table>
			<thead><tr><th>{isDate ? 'Date' : 'X'}</th>{#each all as s}<th>{s.name}</th>{/each}</tr></thead>
			<tbody>
				{#each xs as v, i}
					<tr><td>{fmtX(v, Math.max(...xs) - Math.min(...xs), isDate)}</td>{#each all as s}<td>{cellText(s, i)}</td>{/each}</tr>
				{/each}
			</tbody>
		</table>
	{/snippet}
</ChartFrame>

<style>
	svg { display: block; outline: none; overflow: visible; }
	svg:focus-visible { border-radius: var(--tr-radius-sm); box-shadow: var(--tr-focus-ring); }
	.grid { stroke: var(--tr-outline-variant); stroke-opacity: 0.6; stroke-width: 1; }
	.tick { fill: var(--tr-on-surface-variant); font-size: var(--tr-text-xs); font-variant-numeric: tabular-nums; }
	.line { fill: none; stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
	.area { fill-opacity: 0.14; }
	.area.stack { fill-opacity: 0.55; }
	.direct { fill: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); font-weight: 600; }
	.cross { stroke: var(--tr-outline); stroke-width: 1; stroke-dasharray: 3 3; }
	.dot { stroke: var(--tr-surface-container-low); stroke-width: 2; }
	.head { color: var(--tr-on-surface-variant); margin-bottom: 4px; }
	.row { display: flex; align-items: center; gap: 8px; line-height: 1.5; }
	.row b { color: var(--tr-on-surface); font-variant-numeric: tabular-nums; min-width: 44px; text-align: right; }
	.name { color: var(--tr-on-surface-variant); }
	.line-key { width: 12px; height: 2px; border-radius: 1px; flex: none; }
</style>
