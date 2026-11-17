<script module lang="ts">
	// Test-only page (#221): reading the device store while this module loads in the browser makes `device.settled` true before
	// the page hydrates, as when a page awaits data first. The server never settles, so its markup is the desktop path.
	import { device } from '#lib';
	if (typeof window !== 'undefined') void device.settled;
</script>

<script lang="ts">
	import { onMount } from 'svelte';
	import { DesktopOnly } from '#lib';
	onMount(() => (document.documentElement.dataset.hydrated = 'true'));
</script>

<DesktopOnly what="The editor" data-testid="gate">
	<p data-testid="editor">EDITOR</p>
</DesktopOnly>
