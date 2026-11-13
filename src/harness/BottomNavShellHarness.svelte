<script lang="ts">
	import { Shell, Navbar, BottomNav } from '#lib';

	/** A Shell with a BottomNav (via the `bottomNav` snippet), a long page and a status bar, and a Navbar that drops its menu on phones. */
	let { hideMenu = true }: { hideMenu?: boolean } = $props();
	const items = [{ label: 'Home', href: '#home', icon: 'home' as const, current: true }, { label: 'Docs', href: '#docs', icon: 'book' as const }];
</script>

<div style="position: fixed; inset: 0; z-index: 10; background: var(--tr-surface);">
	<Shell>
		{#snippet header()}
			<Navbar sticky={false} menuHiddenBelow={hideMenu ? true : undefined} collapseBelow={hideMenu ? undefined : 640}>
				{#snippet brand()}Acme{/snippet}
				{#snippet menu()}<nav aria-label="Site"><a href="#alpha">Alpha</a></nav>{/snippet}
				{#snippet end()}<span data-testid="nb-end">End</span>{/snippet}
			</Navbar>
		{/snippet}
		{#snippet footer()}<span data-testid="status">Status bar</span>{/snippet}
		{#snippet bottomNav()}<BottomNav {items} />{/snippet}
		<div style="height:2000px">Long page</div>
		<button type="button" data-testid="last">Last</button>
	</Shell>
</div>
