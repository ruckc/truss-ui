<script lang="ts">
	import { page } from '$app/state';
	import { afterNavigate } from '$app/navigation';
	import { Shell, Navbar, Sidebar, Button, Tooltip, Icon, Select, setTrussTheme, readPrefs, writePrefs, shellNavigated } from '@ruckc/truss-ui';
	import { onMount, type ComponentProps } from 'svelte';
	import { docThemes, themeLabel } from '../../docs/themes';

	let { children } = $props();
	// #358: the page scrolls in Shell's main, not the window; this hands SvelteKit's scroll reset/restore over to it
	afterNavigate(shellNavigated);
	let collapsed = $state(false);
	let theme = $state<'system' | 'light' | 'dark'>('system');

	// Truss theme (#288): data-truss-theme on <html>, remembered in the prefs store. Applied after hydration, so the prerendered
	// markup never depends on it (no mismatch); the first paint of a page load is classic until then.
	let trussTheme = $state('classic');
	const themeOptions = docThemes.map((n) => ({ value: n, label: themeLabel(n) }));
	onMount(() => {
		const saved = readPrefs().trussTheme;
		if (saved && docThemes.includes(saved)) trussTheme = saved;
		setTrussTheme(trussTheme === 'classic' ? null : trussTheme);
	});
	function pickTheme(v: string | null | undefined) {
		const name = v && docThemes.includes(v) ? v : 'classic';
		trussTheme = name;
		setTrussTheme(name === 'classic' ? null : name);
		writePrefs({ trussTheme: name === 'classic' ? '' : name });
	}

	// pages are prerendered with a trailing slash; keep the active highlight tolerant of it
	const here = $derived(page.url.pathname.replace(/\/$/, '') || '/');

	const nav: ComponentProps<typeof Sidebar>['items'] = [
		{ heading: 'Truss UI' },
		{ id: '/', label: 'Home', icon: 'home', href: '/' },
		{ heading: 'Documentation' },
		{ id: '/docs/getting-started', label: 'Getting started', icon: 'file', href: '/docs/getting-started/' },
		{ id: '/docs', label: 'Components', icon: 'folder', href: '/docs/' },
		{ id: '/docs/theming', label: 'Theming', icon: 'cog', href: '/docs/theming/' },
		{ id: '/docs/themes', label: 'Themes', icon: 'cog', href: '/docs/themes/' },
		{ id: '/docs/accessibility', label: 'Accessibility', icon: 'info', href: '/docs/accessibility/' },
		{ id: '/docs/content-security-policy', label: 'Content Security Policy', icon: 'lock', href: '/docs/content-security-policy/' },
		{ id: '/docs/localisation', label: 'Localisation', icon: 'globe', href: '/docs/localisation/' },
		{ id: '/docs/packages', label: 'Packages', icon: 'menu', href: '/docs/packages/' },
		{ id: '/docs/forms', label: 'Remote forms', icon: 'edit', href: '/docs/forms/' },
		{ id: '/docs/utilities', label: 'Utilities', icon: 'refresh', href: '/docs/utilities/' },
		{ id: '/docs/testing', label: 'Testing', icon: 'tick', href: '/docs/testing/' },
		{ heading: 'Demos' },
		{ id: '/console', label: 'Console', icon: 'expand', href: '/console/' },
		{ id: '/components', label: 'Gallery', icon: 'cog', href: '/components/' },
		{ id: '/forms', label: 'Forms', icon: 'edit', href: '/forms/' },
		{ id: '/kit', label: 'Kit', icon: 'folder', href: '/kit/' },
		{ id: '/layout', label: 'Layout & data', icon: 'menu', href: '/layout/' },
		{ id: '/table', label: 'Data table', icon: 'filter', href: '/table/' },
		{ id: '/charts', label: 'Charts', icon: 'sort-asc', href: '/charts/' },
		{ id: '/graph', label: 'Graph', icon: 'refresh', href: '/graph/' },
		{ id: '/map', label: 'Map', icon: 'search', href: '/map/' },
		{ id: '/code', label: 'Code', icon: 'code', href: '/code/' },
		{ id: '/shell', label: 'Shell', icon: 'expand', href: '/shell/' }
	];
	const active = $derived(here.startsWith('/docs/') && !nav.some((n) => 'id' in n && n.id === here) ? '/docs' : here);
</script>

<Shell bind:sidebarCollapsed={collapsed} bind:theme>
	{#snippet header(api)}
		<Navbar>
			{#snippet start()}
				<Button variant="minimal" intent="neutral" icon="menu" aria-label="Toggle navigation" onclick={api.toggleSidebar} />
				<a class="brand" href="/">◆ Truss UI</a>
			{/snippet}
			{#snippet end()}
				<Select options={themeOptions} value={trussTheme} onchange={(v: string | null | undefined) => pickTheme(v)} size="sm" searchable={false} aria-label="Theme" fieldClass="theme-pick" />
				<Tooltip text={api.theme === 'dark' ? 'Switch to light' : 'Switch to dark'}>
					<Button variant="minimal" intent="neutral" icon="cog" aria-label="Toggle theme" onclick={api.toggleTheme} />
				</Tooltip>
			{/snippet}
		</Navbar>
	{/snippet}
	{#snippet sidebar(api)}
		<Sidebar items={nav} {active} bind:collapsed />
	{/snippet}
	{#snippet footer()}
		<Icon name="info" /> {here} <span class="sp"></span> Truss UI · MIT
	{/snippet}
	{@render children()}
</Shell>

<style>
	.brand { font-size: var(--tr-text-lg); font-weight: 700; color: var(--tr-primary); text-decoration: none; }
	.sp { flex: 1; }
	:global(.theme-pick) { width: 9.5rem; }
</style>
