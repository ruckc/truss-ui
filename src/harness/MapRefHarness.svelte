<script lang="ts">
	import { onMount } from 'svelte';
	import { Map as TrussMap } from '@ruckc/truss-ol';

	let { ...rest }: Record<string, unknown> = $props();
	let m = $state<any>();

	// the component instance's exported methods, for the tests to call
	onMount(() => {
		(window as any).__mapRef = m;
		return () => { delete (window as any).__mapRef; };
	});
</script>

<TrussMap bind:this={m} {...rest} />
