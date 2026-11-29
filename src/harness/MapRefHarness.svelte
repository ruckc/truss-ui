<script lang="ts">
	import { onMount } from 'svelte';
	import { Map as TrussMap } from '@ruckc/truss-ol';

	let { ...rest }: Record<string, unknown> = $props();
	let m = $state<any>();

	// the component instance's exported methods, for the tests to call; and a snippet for openPopup (#303)
	onMount(() => {
		(window as any).__mapRef = m;
		(window as any).__mapSnippet = popupBody;
		return () => { delete (window as any).__mapRef; delete (window as any).__mapSnippet; };
	});
</script>

{#snippet popupBody()}
	<p data-testid="snippet-body">What's here: 0.0000, 0.0000</p>
	<button type="button" data-testid="snippet-action">Directions to here</button>
{/snippet}

<TrussMap bind:this={m} {...rest} />
