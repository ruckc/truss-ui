<script lang="ts">
	import { Masonry } from '#lib';

	let {
		count = 12,
		columns = undefined,
		minColumnWidth = 200,
		gap = 3,
		keyed = false
	}: { count?: number; columns?: number | undefined; minColumnWidth?: number; gap?: 1 | 2 | 3 | 4 | 5 | 6; keyed?: boolean } = $props();

	let tall = $state<number[]>([]);
	let reversed = $state(false);
	export function grow(i: number) { tall = [...tall, i]; }
	export function reverse() { reversed = !reversed; }
	const base = $derived(Array.from({ length: count }, (_, i) => i));
	const items = $derived(reversed ? [...base].reverse() : base);
	// heights 60, 120, 90, 150, 70...
	const h = (n: number) => [60, 120, 90, 150, 70][n % 5] + (tall.includes(n) ? 100 : 0);
</script>

<Masonry {items} {columns} {minColumnWidth} {gap} aria-label="Gallery" itemKey={keyed ? (n: number) => n : undefined} data-testid="mas">
	{#snippet item(n: number, i: number)}
		<div class="card" style:height="{h(n)}px" data-n={n} data-i={i}>Card {n}</div>
	{/snippet}
</Masonry>

<style>
	.card { box-sizing: border-box; padding: 8px; border-radius: var(--tr-radius-md); background: var(--tr-surface-container); color: var(--tr-on-surface); border: 1px solid var(--tr-outline-variant); }
</style>
