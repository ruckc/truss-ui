<script lang="ts">
	// renders short, then its content arrives in one burst 800 ms later (data fetched after mount)
	let grown = $state(false);
	$effect(() => {
		const t = setTimeout(() => (grown = true), 800);
		return () => clearTimeout(t);
	});
</script>

<h1 data-testid="page">late</h1>
{#if grown}<div data-testid="grown" style="height: 3000px;">late content</div>{/if}
