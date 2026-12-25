<script lang="ts">
	import RelGraph from './RelGraph.svelte';
	type N = { id: string; name: string };
	type E = { id: string; from: string; to: string; label: string };
	type Data = { v: number; neighbourhood: { nodes: N[]; edges: E[] } };
	let { data, slow, keyed = true }: { data: Data; slow: (v: number) => Promise<number>; keyed?: boolean } = $props();
	let depth = $state('1');
	const neighbourhood = $derived(depth === '1' ? data.neighbourhood : await Promise.resolve(data.neighbourhood));
	// something else on the page that awaits the same data
	const count = $derived(await slow(data.v));
</script>

<p data-testid="count">{count}</p>
{#if keyed}
	{#key neighbourhood}
		<RelGraph nodes={neighbourhood.nodes} edges={neighbourhood.edges} center="n0" />
	{/key}
{:else}
	<RelGraph nodes={neighbourhood.nodes} edges={neighbourhood.edges} center="n0" />
{/if}
