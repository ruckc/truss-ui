<script lang="ts">
	import '#lib/styles/index.css';
	import '../../packages/charts/src/lib/charts.css';
	import { page } from '$app/state';
	import { Toaster, DialogHost } from '#lib';

	let { children } = $props();
</script>

{@render children()}
<!-- the test harness mounts its own Toaster and DialogHost -->
{#if !page.url.pathname.startsWith('/__harness')}<Toaster /><DialogHost />{/if}
