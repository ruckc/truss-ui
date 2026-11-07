<script lang="ts">
	import ChartFrame from './ChartFrame.svelte';
	import Tooltip from './Tooltip.svelte';
	import type { Series } from './types.js';
	import { fmtAxis, fmtValue, linear, str, niceTicks, seriesColor, MAX_SERIES } from './util.js';

	let {
		categories,
		series,
		title,
		subtitle,
		height = 240,
		stacked = false,
		horizontal = false,
		showValues = false,
		yFormat = fmtValue
	}: {
		categories: string[];
		/** Up to 8 series (fixed-order palette). Negative values are allowed everywhere, including stacked bars. */
		series: Series[];
		title?: string;
		subtitle?: string;
		/** Plot height in px (horizontal charts grow to fit their categories). */
		height?: number;
		/** `true` stacks values (positives up/right of zero, negatives down/left); `'percent'` normalises each category to 100%. */
		stacked?: boolean | 'percent';
		/** Bars run left→right with categories down the side — better for long labels and many categories. */
		horizontal?: boolean;
		/** Label the end of each bar (the stack total when stacked). */
		showValues?: boolean;
		yFormat?: (n: number) => string;
	} = $props();

	let hidden = $state<string[]>([]);
	type Tip = { x: number; y: number; cat: string; name: string; value: number; color: string; share?: number };
	let tip = $state<Tip | null>(null);

	const all = $derived(series.slice(0, MAX_SERIES).map((s, i) => ({ ...s, i, color: s.color ?? seriesColor(i) })));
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
	const scale = $derived.by(() => {
		let lo = 0, hi = 0;
		for (const s of segs) { lo = Math.min(lo, s.lo); hi = Math.max(hi, s.hi); }
		if (percent && lo === 0) hi = 100;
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

	// built in script: interpolating these in markup would add unreachable `?? ''` branches
	const barLabel = (cat: string, name: string, v: number, share: number) => `${cat}, ${name}: ${str(yFormat(v))}${percent ? ` (${fmtValue(share)}%)` : ''}`;
	const tipName = (t: Tip) => `${t.name}${t.share != null ? ` · ${fmtValue(t.share)}%` : ''}`;

	const GAP = 1; // each side of a shared edge yields a 2px surface gap
	const labelWidth = $derived(Math.min(168, Math.max(48, Math.max(0, ...categories.map((c) => c.length)) * 6.4 + 14)));
	const trunc = (s: string, px: number) => (s.length * 6.4 > px ? `${s.slice(0, Math.max(1, Math.floor(px / 6.4) - 1))}…` : s);
</script>

<ChartFrame {title} {subtitle} {items} ontoggle={toggle}>
	{#snippet plot(w)}
		{@const m = horizontal ? { top: 10, right: showValues ? 56 : 14, bottom: 26, left: labelWidth } : { top: showValues ? 22 : 12, right: 12, bottom: 28, left: 46 }}
		{@const bandN = Math.max(categories.length, 1)}
		{@const plotH = horizontal ? Math.max(height, bandN * (isStack ? 30 : Math.max(1, vis.length) * 16 + 14) + m.top + m.bottom) : height}
		{@const V = horizontal ? linear(scale.min, scale.max, m.left, w - m.right) : linear(scale.min, scale.max, plotH - m.bottom, m.top)}
		{@const band = horizontal ? (plotH - m.top - m.bottom) / bandN : (w - m.left - m.right) / bandN}
		{@const groupT = band * (horizontal ? 0.72 : 0.7)}
		{@const nb = Math.max(1, vis.length)}
		{@const thick = isStack ? Math.min(groupT, horizontal ? 28 : 56) : Math.max(4, Math.min(horizontal ? 22 : 40, (groupT - 2 * (nb - 1)) / nb))}
		{@const cluster = isStack ? thick : thick * nb + 2 * (nb - 1)}
		{@const catPos = (c: number) => (horizontal ? m.top : m.left) + band * c + band / 2}

		<svg width={w} height={plotH} role="img" aria-label="{title ?? 'Bar chart'}. A table view is available." onpointerleave={() => (tip = null)}>
			{#each scale.ticks as t}
				{#if horizontal}
					<line class="grid" x1={V(t)} x2={V(t)} y1={m.top} y2={plotH - m.bottom} data-zero={t === 0} />
					<text class="tick" x={V(t)} y={plotH - 8} text-anchor="middle">{percent ? `${t}%` : fmtAxis(t)}</text>
				{:else}
					<line class="grid" x1={m.left} x2={w - m.right} y1={V(t)} y2={V(t)} data-zero={t === 0} />
					<text class="tick" x={m.left - 8} y={V(t)} text-anchor="end" dominant-baseline="middle">{percent ? `${t}%` : fmtAxis(t)}</text>
				{/if}
			{/each}

			{#each categories as cat, c}
				{#if horizontal}
					<text class="tick cat" x={m.left - 8} y={catPos(c)} text-anchor="end" dominant-baseline="middle">{trunc(cat, m.left - 14)}<title>{cat}</title></text>
				{:else}
					<text class="tick" x={catPos(c)} y={plotH - 8} text-anchor="middle">{cat}</text>
				{/if}
			{/each}

			{#each segs as s (`${s.c}:${s.k}`)}
				{@const ser = vis[s.k]}
				{@const off = isStack ? 0 : s.k * (thick + 2)}
				{@const start = catPos(s.c) - cluster / 2 + off}
				{@const p0 = V(s.lo)}
				{@const p1 = V(s.hi)}
				<!-- neighbours: toward zero (inner) and away from zero (not the outermost) — each gives up 1px so the gap is 2px -->
				{@const gapLo = isStack && (s.sign === 1 ? s.inner : !s.outer)}
				{@const gapHi = isStack && (s.sign === 1 ? !s.outer : s.inner)}
				{@const a = Math.min(p0, p1) + (horizontal ? (gapLo ? GAP : 0) : gapHi ? GAP : 0)}
				{@const bEnd = Math.max(p0, p1) - (horizontal ? (gapHi ? GAP : 0) : gapLo ? GAP : 0)}
				{@const d = horizontal
					? rr(a, start, bEnd - a, thick, 4, s.outer ? (s.sign === 1 ? { tr: true, br: true } : { tl: true, bl: true }) : {})
					: rr(start, a, thick, bEnd - a, 4, s.outer ? (s.sign === 1 ? { tl: true, tr: true } : { bl: true, br: true }) : {})}
				{@const tx = horizontal ? (s.sign === 1 ? Math.max(p0, p1) : Math.min(p0, p1)) : start + thick / 2}
				{@const ty = horizontal ? start + thick / 2 : s.sign === 1 ? Math.min(p0, p1) : Math.max(p0, p1)}
				{#if d}
					<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
					<path
						class="bar" fill={ser.color} role="img" tabindex="0" data-cat={categories[s.c]} data-series={ser.name}
						aria-label={barLabel(categories[s.c], ser.name, s.v, Math.abs(s.hi - s.lo))}
						{d}
						onpointermove={() => (tip = { x: tx, y: ty, cat: categories[s.c], name: ser.name, value: s.v, color: ser.color, share: percent ? Math.abs(s.hi - s.lo) : undefined })}
						onfocus={() => (tip = { x: tx, y: ty, cat: categories[s.c], name: ser.name, value: s.v, color: ser.color, share: percent ? Math.abs(s.hi - s.lo) : undefined })}
						onblur={() => (tip = null)}
					/>
				{/if}
			{/each}

			{#if showValues && !percent}
				{#each categories as cat, c}
					{#if isStack || vis.length}
						{#each isStack ? [{ v: totals[c], k: 0 }] : vis.map((s, k) => ({ v: s.values[c] ?? 0, k })) as lab}
							{@const end = isStack ? V(lab.v >= 0 ? Math.max(0, ...segs.filter((x) => x.c === c).map((x) => x.hi)) : Math.min(0, ...segs.filter((x) => x.c === c).map((x) => x.lo))) : V(lab.v)}
							{@const pos = catPos(c) - cluster / 2 + (isStack ? 0 : lab.k * (thick + 2)) + thick / 2}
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
				<div class="row"><span class="line-key" style:background={tip.color}></span><b>{yFormat(tip.value)}</b><span class="name">{tipName(tip)}</span></div>
			</Tooltip>
		{/if}
	{/snippet}

	{#snippet table()}
		<table>
			<thead><tr><th>Category</th>{#each all as s}<th>{s.name}</th>{/each}</tr></thead>
			<tbody>
				{#each categories as c, i}
					<tr><td>{c}</td>{#each all as s}<td>{s.values[i] == null ? '—' : yFormat(s.values[i]!)}</td>{/each}</tr>
				{/each}
			</tbody>
		</table>
	{/snippet}
</ChartFrame>

<style>
	svg { display: block; overflow: visible; }
	.grid { stroke: var(--tr-outline-variant); stroke-opacity: 0.6; }
	.grid[data-zero='true'] { stroke-opacity: 1; }
	.tick { fill: var(--tr-on-surface-variant); font-size: var(--tr-text-xs); font-variant-numeric: tabular-nums; }
	.val { fill: var(--tr-on-surface-variant); font-size: var(--tr-text-xs); font-weight: 600; font-variant-numeric: tabular-nums; }
	.bar { outline: none; transition: filter var(--tr-dur-fast) var(--tr-ease); }
	.bar:hover, .bar:focus-visible { filter: brightness(1.12) saturate(1.1); }
	.bar:focus-visible { stroke: var(--tr-on-surface); stroke-width: 2; }
	.head { color: var(--tr-on-surface-variant); margin-bottom: 4px; }
	.row { display: flex; align-items: center; gap: 8px; line-height: 1.5; }
	.row b { color: var(--tr-on-surface); font-variant-numeric: tabular-nums; }
	.name { color: var(--tr-on-surface-variant); }
	.line-key { width: 12px; height: 8px; border-radius: 2px; flex: none; }
</style>
