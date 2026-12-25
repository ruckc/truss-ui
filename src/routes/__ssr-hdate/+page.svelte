<script lang="ts">
	// Test-only page (see tests/historical-date-input-408.spec.ts): a server-rendered HistoricalDateInput with no `locale`, whose text
	// must be the same on the server and in the first render in the browser, whatever their locales, and the browser's once mounted.
	import { onMount } from 'svelte';
	import { HistoricalDateInput } from '#lib';
	onMount(() => (document.documentElement.dataset.hydrated = 'true'));
</script>

<HistoricalDateInput label="Born" value="1850-03-12" data-testid="hdate" />
