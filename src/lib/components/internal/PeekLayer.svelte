<script lang="ts">
	import { setContext, type Snippet } from 'svelte';

	/** Shell's peek overlay: a Sidebar rendered inside shows its expanded layout whatever its `collapsed` prop says (the rail keeps the real state). */
	let { children }: { children: Snippet } = $props();
	setContext('tr-peek', true);
</script>

{@render children()}
