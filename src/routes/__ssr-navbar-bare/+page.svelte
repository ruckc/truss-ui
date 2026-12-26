<script lang="ts">
	// Test-only page (see tests/navbar-shrink-416.spec.ts): a server-rendered Navbar whose brand is a long bare-text name, with a search button in the
	// centre and an icon button at the end, to check that the name is clipped rather than running under the centre, before and after hydration.
	import { onMount } from 'svelte';
	import { Button, Navbar } from '#lib';

	onMount(() => (document.documentElement.dataset.hydrated = 'true'));
</script>

<Navbar data-testid="bar">
	{#snippet brand()}Konstantinopoulou Logistics Workspace{/snippet}
	{#snippet center()}<Button variant="outlined" size="sm" icon="search" data-testid="center-search">Search…</Button>{/snippet}
	{#snippet end()}<Button variant="minimal" intent="neutral" icon="cog" aria-label="Settings" data-testid="end-icon" />{/snippet}
</Navbar>
<main>Content</main>
