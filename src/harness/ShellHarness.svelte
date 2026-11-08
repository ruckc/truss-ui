<script lang="ts">
	import { Shell, Navbar, Sidebar, Button } from '#lib';

	let {
		header = true,
		sidebar = true,
		aside = true,
		footer = true,
		sidebarCollapsed = false,
		asideOpen = true,
		theme = 'system',
		narrow = false,
		density = undefined,
		breakpoint = undefined,
		asideLabel = undefined,
		asideNarrow = undefined,
		storageKey = undefined
	}: {asideNarrow?: 'drawer' | 'panel'; storageKey?: string; breakpoint?: number; asideLabel?: string;  header?: boolean; sidebar?: boolean; aside?: boolean; footer?: boolean; sidebarCollapsed?: boolean; asideOpen?: boolean; theme?: 'system' | 'light' | 'dark'; narrow?: boolean; density?: 'compact' | 'default' | 'comfortable' } = $props();

	// svelte-ignore state_referenced_locally
	let collapsed = $state(sidebarCollapsed);
	// svelte-ignore state_referenced_locally
	let open = $state(asideOpen);
	// svelte-ignore state_referenced_locally
	let th = $state(theme);
	let active = $state('home');
	const items = [{ heading: 'Main' }, { id: 'home', label: 'Home', icon: 'home' as const }, { id: 'docs', label: 'Docs', icon: 'file' as const }];
</script>

<div style="height: 520px; position: relative; overflow: hidden; contain: layout paint;">
	<Shell
		bind:sidebarCollapsed={collapsed} bind:asideOpen={open} bind:theme={th} {density} {asideNarrow} {storageKey}
		breakpoint={breakpoint ?? (narrow ? 99999 : 1)} {asideLabel}
		header={header ? hdr : undefined} sidebar={sidebar ? sb : undefined} aside={aside ? asd : undefined} footer={footer ? ftr : undefined}
	>
		<p data-testid="content">Main content</p>
		<button type="button" data-testid="open-aside" onclick={() => (open = true)}>Open aside</button>
		<span data-testid="aside-state">{open}</span>
	</Shell>
</div>

{#snippet hdr(api: any)}
	<Navbar sticky={false}>
		{#snippet start()}<Button variant="minimal" intent="neutral" icon="menu" aria-label="Toggle navigation" onclick={api.toggleSidebar} />{/snippet}
		{#snippet end()}<Button variant="minimal" intent="neutral" icon="info" aria-label="Toggle aside" onclick={() => (open = !open)} /><Button variant="minimal" intent="neutral" icon="cog" aria-label="Toggle theme" onclick={api.toggleTheme} />{/snippet}
	</Navbar>
{/snippet}
{#snippet sb(api: any)}<span hidden data-testid="sb-api" data-narrow={api.narrow}></span><Sidebar {items} bind:active bind:collapsed />{/snippet}
{#snippet asd()}<p data-testid="aside-content">Aside content</p>{/snippet}
{#snippet ftr()}<span data-testid="footer-content">Status bar</span>{/snippet}
