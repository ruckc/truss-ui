<script lang="ts">
	let { name }: { name: string } = $props();
</script>

<h1 data-testid="page">{name}</h1>
{#each [1, 2, 3, 4, 5] as i (i)}<section id="sec-{i}" style="height: 600px;">{name}: section {i}</section>{/each}
