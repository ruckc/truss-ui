<script lang="ts">
	// Test-only page (see tests/bottomnav-181.spec.ts): a server-rendered Navbar with menuHiddenBelow and a BottomNav, to check the first paint without JavaScript.
	import { Navbar, BottomNav } from '#lib';
</script>

<Navbar menuHiddenBelow={true}>
	{#snippet brand()}Acme{/snippet}
	{#snippet menu()}<nav aria-label="Site"><a href="#gamma">Gamma</a></nav>{/snippet}
</Navbar>
<main>Content</main>
<BottomNav items={[{ label: 'Home', href: '#home', icon: 'home', current: true }, { label: 'Docs', href: '#docs', icon: 'book' }]} />
