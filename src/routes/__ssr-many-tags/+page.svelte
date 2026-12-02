<script lang="ts">
	// Test-only page (see tests/perf-many-tags-341.spec.ts): ?n= server-rendered rows of coloured Tags in an ItemList, hydrated.
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { Tag, ItemList } from '#lib';

	const n = Number(page.url.searchParams.get('n') ?? 1000);
	const plain = page.url.searchParams.has('plain');
	const SHARED = ['#e11d48', '#0ea5e9', '#7c3aed', '#16a34a'];
	const hex = (i: number) => '#' + (((i * 2654435761) >>> 8) & 0xffffff).toString(16).padStart(6, '0');
	const items = Array.from({ length: n }, (_, i) => ({ id: String(i), label: `Location ${i}`, color: plain ? undefined : i % 2 ? hex(i) : SHARED[i % 4] }));
	let gen = $state(0);
	onMount(() => {
		document.documentElement.dataset.hydrated = String(performance.now());
		(window as any).__bump = () => gen++;
	});
</script>

<ItemList {items} href={(it) => `#loc-${it.id}`}>
	{#snippet meta(it)}<Tag color={gen ? hex(Number(it.id) + gen) : it.color} size="sm">Open {gen}</Tag>{/snippet}
</ItemList>
