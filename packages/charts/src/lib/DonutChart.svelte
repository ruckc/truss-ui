<script lang="ts">
	import ChartFrame from './ChartFrame.svelte';
	import { fmtValue, seriesColor, str, MAX_SERIES } from './util.js';

	let {
		slices,
		title,
		subtitle,
		size = 200,
		format = fmtValue,
		centerLabel = 'Total'
	}: {
		slices: { name: string; value: number }[];
		title?: string;
		subtitle?: string;
		size?: number;
		format?: (n: number) => string;
		centerLabel?: string;
	} = $props();

	let hidden = $state<string[]>([]);
	let active = $state<string | null>(null);

	// Past 8 slices, the tail folds into a muted "Other" — never a generated hue.
	const base = $derived.by(() => {
		const sorted = slices.map((s, i) => ({ ...s, i }));
		if (sorted.length <= MAX_SERIES) return sorted.map((s) => ({ ...s, color: seriesColor(s.i) }));
		const head = sorted.slice(0, MAX_SERIES - 1).map((s) => ({ ...s, color: seriesColor(s.i) }));
		const rest = sorted.slice(MAX_SERIES - 1).reduce((a, s) => a + s.value, 0);
		return [...head, { name: 'Other', value: rest, i: MAX_SERIES - 1, color: 'var(--tr-outline)' }];
	});
	const vis = $derived(base.filter((s) => !hidden.includes(s.name)));
	const total = $derived(vis.reduce((a, s) => a + s.value, 0));
	const items = $derived(base.map((s) => ({ name: s.name, color: s.color, hidden: hidden.includes(s.name) })));
	const toggle = (n: string) => (hidden = hidden.includes(n) ? hidden.filter((h) => h !== n) : [...hidden, n]);

	const r = $derived(size / 2 - 6);
	const th = $derived(Math.max(14, size * 0.14));
	const arcs = $derived.by(() => {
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
	});
	const focus = $derived(vis.find((s) => s.name === active));
	/** Share of the visible total; 0 (not NaN) when everything visible is 0. */
	const pct = (v: number) => (total ? Math.round((v / total) * 100) : 0);
	// built in script: interpolating in markup would add unreachable `?? ''` branches
	const sliceLabel = (a: { name: string; value: number }) => `${a.name}: ${str(format(a.value))} (${pct(a.value)}%)`;
</script>

<ChartFrame {title} {subtitle} {items} ontoggle={toggle}>
	{#snippet plot()}
		<div class="wrap">
			<svg width={size} height={size} role="img" aria-label="{title ?? 'Donut chart'}. A table view is available.">
				{#each arcs as a (a.name)}
					<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
					<path
						role="img" d={a.d} fill={a.color} fill-rule="evenodd" class="slice" data-dim={active != null && active !== a.name} tabindex="0"
						aria-label={sliceLabel(a)}
						onpointerenter={() => (active = a.name)} onpointerleave={() => (active = null)}
						onfocus={() => (active = a.name)} onblur={() => (active = null)}
					/>
				{/each}
				<text class="big" x={size / 2} y={size / 2 - 2} text-anchor="middle">{format(focus?.value ?? total)}</text>
				<text class="small" x={size / 2} y={size / 2 + 16} text-anchor="middle">
					{focus ? `${focus.name} · ${pct(focus.value)}%` : centerLabel}
				</text>
			</svg>
		</div>
	{/snippet}

	{#snippet table()}
		<table>
			<thead><tr><th>Slice</th><th>Value</th><th>Share</th></tr></thead>
			<tbody>
				{#each base as s}<tr><td>{s.name}</td><td>{format(s.value)}</td><td>{`${Math.round((s.value / (base.reduce((a, q) => a + q.value, 0) || 1)) * 100)}%`}</td></tr>{/each}
			</tbody>
		</table>
	{/snippet}
</ChartFrame>

<style>
	.wrap { display: flex; justify-content: center; padding: 8px 0; }
	/* 2px surface gap between adjacent fills */
	.slice { stroke: var(--tr-surface-container-low); stroke-width: 2; outline: none; transition: opacity var(--tr-dur-fast) var(--tr-ease); }
	.slice[data-dim='true'] { opacity: 0.4; }
	.slice:focus-visible { stroke: var(--tr-on-surface); }
	.big { fill: var(--tr-on-surface); font-size: 22px; font-weight: 700; font-variant-numeric: tabular-nums; }
	.small { fill: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); }
</style>
