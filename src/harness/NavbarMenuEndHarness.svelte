<script lang="ts">
	import { Navbar, MenuButton } from '#lib';

	/** #155: a MenuButton in Navbar's `end` snippet, with a collapsing menu, must stay visible above the breakpoint. */
	let { collapseBelow = 700 }: { collapseBelow?: number } = $props();
</script>

<Navbar {collapseBelow}>
	{#snippet menu()}<nav aria-label="Site"><a href="#a">A</a></nav>{/snippet}
	{#snippet end()}
		<MenuButton label="Account" items={[{ label: 'Profile', onselect: () => {} }, { label: 'Sign out', onselect: () => {} }]} />
	{/snippet}
</Navbar>
