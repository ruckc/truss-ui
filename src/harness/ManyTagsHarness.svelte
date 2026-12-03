<script lang="ts">
	import { Tag, ItemList } from '#lib';
	import { hs } from './state.svelte';

	/**
	 * #341: N coloured Tags (half share four colours, half are unique), or an ItemList of N rows with meta tags.
	 * `h.set('gen', n)` recolours and relabels every tag; `h.set('dense', b)` toggles a prop on the list.
	 */
	let { count = 1000, kind = 'tags' }: { count?: number; kind?: 'tags' | 'list' } = $props();
	const SHARED = ['#e11d48', '#0ea5e9', '#7c3aed', '#16a34a'];
	const hex = (n: number) => '#' + (((n * 2654435761) >>> 8) & 0xffffff).toString(16).padStart(6, '0');
	const gen = $derived((hs.vals.gen as number | undefined) ?? 0);
	const colorOf = (i: number) => (i % 2 ? hex(i + gen * 7919) : SHARED[(i + gen) % SHARED.length]);
	const items = $derived(Array.from({ length: count }, (_, i) => ({ id: String(i), label: `Location ${i}` })));
</script>

{#if kind === 'tags'}
	<div class="many">
		{#each items as it, i (it.id)}<Tag color={colorOf(i)} size="sm">{it.label} {gen}</Tag>{/each}
	</div>
{:else}
	<ItemList {items} dense={!!hs.vals.dense} href={(it) => `#loc-${it.id}`}>
		{#snippet meta(it, i)}<Tag color={colorOf(i)} size="sm">Open {gen}</Tag><Tag intent="success" size="sm">Region {i % 7}</Tag>{/snippet}
	</ItemList>
{/if}
