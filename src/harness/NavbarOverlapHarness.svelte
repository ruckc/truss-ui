<script lang="ts">
	import { Navbar, NavList, Button, Badge } from '#lib';

	/** #297: several nav items plus an actions slot (a Button with a count badge); the nav must yield before it touches the actions. */
	let { collapseBelow = 560, menuAlign = 'center' }: { collapseBelow?: number; menuAlign?: 'center' | 'end' } = $props();
	const items = ['Dashboard', 'Orders', 'Products', 'Customers', 'Reports'].map((label) => ({ label, href: `#${label.toLowerCase()}` }));
</script>

<Navbar {collapseBelow} {menuAlign}>
	{#snippet brand()}Acme{/snippet}
	{#snippet menu()}<NavList label="Site" {items} />{/snippet}
	{#snippet end()}
		<span data-testid="actions" style="display:inline-flex;gap:8px;align-items:center">
			<Button variant="minimal" intent="neutral" icon="bell">Alerts <Badge>12</Badge></Button>
		</span>
	{/snippet}
</Navbar>
