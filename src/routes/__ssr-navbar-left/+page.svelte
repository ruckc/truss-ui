<script lang="ts">
	// Test-only page (see tests/navbar-left-231.spec.ts): a server-rendered Navbar with menuPosition="left", to check the first paint without JavaScript.
	import { Navbar } from '#lib';
</script>

<Navbar collapseBelow={700} menuPosition="left">
	{#snippet brand()}Acme{/snippet}
	{#snippet menu()}<nav aria-label="Site"><a href="#alpha">Alpha</a></nav>{/snippet}
</Navbar>
<main>Content</main>
