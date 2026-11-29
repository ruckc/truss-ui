<script lang="ts">
	// Test-only page (see tests/responsive-panel-304.spec.ts): a server-rendered side panel / bottom sheet next to a "map", to check the first paint without JavaScript and that hydration moves nothing.
	import { ResponsivePanel } from '#lib';
</script>

<div class="app">
	<ResponsivePanel label="Layers" snaps={[76, '50%', '90%']} snap={1} width="320px">
		<p>Layer list</p>
	</ResponsivePanel>
	<main class="map">Map</main>
</div>

<style>
	.app { position: fixed; inset: 0; display: flex; }
	.map { flex: 1; min-width: 0; background: #cde; }
</style>
