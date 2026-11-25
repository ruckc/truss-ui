<script lang="ts">
	// Test-only page (see tests-ssr/labels.test.mjs): the same components under two `setLabels` contexts, one French, one English.
	import Probe from './Probe.svelte';
</script>

<Probe lang="fr" />
<Probe lang="en" />
