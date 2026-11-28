<script lang="ts">
	import { linear, seriesColor } from './util.js';

	let {
		values,
		width = 120,
		height = 28,
		color = seriesColor(0),
		label = 'Trend'
	}: { values: (number | null)[]; width?: number; height?: number; color?: string; label?: string } = $props();

	const pts = $derived(values.map((v, i) => ({ v, i })).filter((p) => p.v != null) as { v: number; i: number }[]);
	const X = $derived(linear(0, Math.max(values.length - 1, 1), 3, width - 3));
	const Y = $derived(linear(Math.min(...pts.map((p) => p.v)), Math.max(...pts.map((p) => p.v)), height - 4, 4));
	const last = $derived(pts.at(-1));
	// built in script: template-string interpolation in markup would add unreachable `?? ''` branches
	// a `null` label is printed as nothing (the caller opted out), which is a real branch here
	const ariaLabel = $derived(`${label ?? ''}: ${pts.map((p) => p.v).join(', ')}`);
</script>

<svg {width} {height} role="img" aria-label={ariaLabel}>
	<path pathLength="1" d={pts.map((p, k) => `${k ? 'L' : 'M'}${X(p.i).toFixed(1)},${Y(p.v).toFixed(1)}`).join(' ')} fill="none" stroke={color} stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
	{#if last}<circle cx={X(last.i)} cy={Y(last.v)} r="3.5" fill={color} stroke="var(--tr-surface-container-low)" stroke-width="2" />{/if}
</svg>

<style>
	svg { display: inline-block; vertical-align: middle; overflow: visible; }
	/* the opt-in load orchestration (--tr-load-dur): the trend line draws in along its length; see LineChart */
	path { animation: tr-draw calc(var(--tr-load-dur, 0s) * var(--tr-motion-distance)) var(--tr-load-ease, var(--tr-ease)) backwards; }
	@keyframes tr-draw { from { stroke-dasharray: 1; stroke-dashoffset: 1; } to { stroke-dasharray: 1; stroke-dashoffset: 0; } }
</style>
