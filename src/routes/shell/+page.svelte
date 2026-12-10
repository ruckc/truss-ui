<script lang="ts">
	import { Shell, Navbar, Sidebar, Button, Breadcrumbs, Card, Tabs, Callout, Badge, Tooltip, Avatar } from '#lib';

	let collapsed = $state(false);
	let asideOpen = $state(true);
	let asideWidth = $state(320);
	let asideMaximized = $state(false);
	let theme = $state<'system' | 'light' | 'dark'>('system');
	let active = $state('inbox');
	const items = [
		{ heading: 'Mail' },
		{ id: 'inbox', label: 'Inbox', icon: 'download' as const, badge: 12 },
		{ id: 'sent', label: 'Sent', icon: 'upload' as const },
		{ id: 'projects', label: 'Projects', icon: 'folder' as const, children: [{ id: 'alpha', label: 'Alpha' }, { id: 'beta', label: 'Beta' }] },
		{ heading: 'Admin' },
		{ id: 'settings', label: 'Settings', icon: 'cog' as const }
	];
</script>

<Shell bind:sidebarCollapsed={collapsed} bind:asideOpen bind:asideWidth bind:asideMaximized bind:theme>
	{#snippet header(api)}
		<Navbar sticky={false}>
			{#snippet start()}
				<Button variant="minimal" intent="neutral" icon="menu" aria-label="Toggle navigation" onclick={api.toggleSidebar} />
				<Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Mail' }, { label: active }]} />
			{/snippet}
			{#snippet end()}
				<Tooltip text="Toggle details panel"><Button variant={asideOpen ? 'tonal' : 'minimal'} intent="neutral" icon="info" aria-label="Details" onclick={() => (asideOpen = !asideOpen)} /></Tooltip>
				<Button variant="minimal" intent="neutral" icon="cog" aria-label="Toggle theme" onclick={api.toggleTheme} />
				<Avatar name="Curtis Ruck" size="sm" status="success" />
			{/snippet}
		</Navbar>
	{/snippet}
	{#snippet sidebar()}<Sidebar {items} bind:active bind:collapsed />{/snippet}
	{#snippet aside(api)}
		<div class="ah">
			<h3 class="h">Details</h3>
			{#if !api.narrow}<Button variant="minimal" intent="neutral" size="sm" icon={asideMaximized ? 'minimize' : 'expand'} aria-label="Maximize details panel" aria-pressed={asideMaximized} onclick={() => (asideMaximized = !asideMaximized)} />{/if}
		</div>
		<Callout intent="primary" title="Selected: {active}">Drag this panel's left edge, or focus it and use ← →, to resize.</Callout>
		<p class="m">Width: {asideWidth}px</p>
	{/snippet}
	{#snippet footer()}<Badge intent="success">Connected</Badge> <span class="sp"></span> Ln 1, Col 1{/snippet}

	<div class="body">
		<h1>Shell</h1>
		<p>Header, collapsible sidebar, resizable aside and status bar. Below 840px the sidebar becomes a drawer and the aside a bottom sheet.</p>
		<Tabs tabs={[{ id: 'a', label: 'Overview' }, { id: 'b', label: 'Activity' }]}>
			{#snippet panel(id)}<Card>Content for <strong>{id}</strong></Card>{/snippet}
		</Tabs>
		{#each Array(20) as _, i}<p class="m">Scrollable content row {i + 1}</p>{/each}
	</div>
</Shell>

<style>
	.body { padding: 20px; max-width: 900px; }
	.ah { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 0 0 8px; }
	.h { margin: 0; font-size: var(--tr-text-lg); }
	.m { color: var(--tr-on-surface-variant); }
	.sp { flex: 1; }
</style>
