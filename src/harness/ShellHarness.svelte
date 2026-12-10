<script lang="ts">
	import { Shell, Navbar, Sidebar, Button, Link, Icon, Dialog } from '#lib';
	import type { ComponentProps } from 'svelte';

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
		storageKey = undefined,
		asideFlush = false,
		asideHeight = undefined,
		tall = false,
		bare = false,
		links = 0,
		persistPrefs = undefined,
		touchTargets = false,
		labels = undefined,
		peekOnHover = undefined,
		peekDelays = undefined,
		sidebarSide = undefined,
		hrefs = false,
		custom = false,
		groups = false,
		asideMaximized = false,
		prose = false,
		dialog = false,
		rtl = false
	}: {/** #360 */ asideMaximized?: boolean; /** #360: long reflowing text in main */ prose?: boolean; /** #360: a modal Dialog declared in main, opened from the aside */ dialog?: boolean; /** #360: dir=rtl around the shell */ rtl?: boolean; /** #350: custom sidebar content laid out with the .tr-sidebar-* utilities */ custom?: boolean; /** #350: a group (closed) and a second heading */ groups?: boolean; peekOnHover?: boolean; peekDelays?: { open?: number; close?: number }; sidebarSide?: 'left' | 'start'; hrefs?: boolean; labels?: ComponentProps<typeof Shell>['labels'];persistPrefs?: boolean | string; touchTargets?: boolean; bare?: boolean; links?: number;asideFlush?: boolean; asideHeight?: number; tall?: boolean; asideNarrow?: 'drawer' | 'panel' | 'sheet'; storageKey?: string; breakpoint?: number; asideLabel?: string;  header?: boolean; sidebar?: boolean; aside?: boolean; footer?: boolean; sidebarCollapsed?: boolean; asideOpen?: boolean; theme?: 'system' | 'light' | 'dark'; narrow?: boolean; density?: 'compact' | 'default' | 'comfortable' } = $props();

	// svelte-ignore state_referenced_locally
	let collapsed = $state(sidebarCollapsed);
	// svelte-ignore state_referenced_locally
	let open = $state(asideOpen);
	// svelte-ignore state_referenced_locally
	let th = $state(theme);
	// svelte-ignore state_referenced_locally
	let ah = $state<number | undefined>(asideHeight);
	// svelte-ignore state_referenced_locally
	let dens = $state(density);
	let active = $state('home');
	// svelte-ignore state_referenced_locally
	let maxd = $state(asideMaximized);
	let dlg = $state(false);
	let dlgClicks = $state(0);
	// svelte-ignore state_referenced_locally
	const items = [{ heading: 'Main' }, { id: 'home', label: 'Home', icon: 'home' as const, href: hrefs ? '#home' : undefined }, { id: 'docs', label: 'Docs', icon: 'file' as const, href: hrefs ? '#docs' : undefined }, ...(groups ? [{ id: 'grp', label: 'Projects', icon: 'folder' as const, children: [{ id: 'p1', label: 'Alpha' }] }, { heading: 'More' }, { id: 'cog', label: 'Settings', icon: 'cog' as const }] : [])];
</script>

<div dir={rtl ? 'rtl' : undefined} style="{bare ? "display: contents;" : tall ? "position: fixed; inset: 0; z-index: 10; background: var(--tr-surface);" : "height: 520px; position: relative;"} overflow: hidden; contain: layout paint;">
	<Shell
		bind:sidebarCollapsed={collapsed} bind:asideOpen={open} bind:theme={th} bind:density={dens} bind:asideHeight={ah} bind:asideMaximized={maxd} {persistPrefs} {touchTargets} {asideFlush} {asideNarrow} {storageKey} {labels} {peekOnHover} {peekDelays} {sidebarSide}
		breakpoint={breakpoint ?? (narrow ? 99999 : 1)} {asideLabel}
		header={header ? hdr : undefined} sidebar={sidebar ? sb : undefined} aside={aside ? asd : undefined} footer={footer ? ftr : undefined}
	>
		<p data-testid="content">Main content</p>
		<button type="button" data-testid="open-aside" onclick={() => (open = true)}>Open aside</button>
		<span data-testid="aside-state">{open}</span>
		<span data-testid="aside-height">{ah}</span>
		<span data-testid="aside-max">{maxd}</span>
		{#if prose}{#each Array.from({ length: 60 }, (_, i) => i) as i (i)}<p data-testid="prose-{i}">Paragraph {i}: the quick brown fox jumps over the lazy dog, again and again, so that this line wraps differently at every width it is given and the page grows when it narrows.</p>{/each}{/if}
		{#if dialog}<Dialog bind:open={dlg} title="Confirm from page"><p>Declared in main.</p><button type="button" data-testid="dlg-ok" onclick={() => { dlgClicks++; dlg = false; }}>OK</button>{#snippet footer()}<span data-testid="dlg-clicks">{dlgClicks}</span>{/snippet}</Dialog><span data-testid="dlg-count">{dlgClicks}</span>{/if}
		<span data-testid="pref-theme">{th}</span><span data-testid="pref-density">{dens}</span>
		<button type="button" data-testid="set-density" onclick={() => (dens = 'compact')}>Compact</button>
		{#if links}<div style="height:2000px"></div>{#each Array.from({ length: links }, (_, i) => i) as i (i)}<p><Link href="https://example.com/{i}" external>Ext {i}</Link></p>{/each}{/if}
		{#if tall}<div style="height:2000px"></div><button type="button" data-testid="main-last">Last</button>{/if}
	</Shell>
</div>

{#snippet hdr(api: any)}
	<Navbar sticky={false}>
		{#snippet start()}<Button variant="minimal" intent="neutral" icon="menu" aria-label="Toggle navigation" onclick={api.toggleSidebar} />{/snippet}
		{#snippet end()}<span hidden data-testid="api-max">{api.asideMaximized}</span>{#if !api.narrow}<Button variant="minimal" intent="neutral" icon="expand" aria-label="Maximize aside" aria-pressed={maxd} onclick={() => (maxd = !maxd)} />{/if}<Button variant="minimal" intent="neutral" icon="info" aria-label="Toggle aside" onclick={() => (open = !open)} /><Button variant="minimal" intent="neutral" icon="cog" aria-label="Toggle theme" onclick={api.toggleTheme} />{/snippet}
	</Navbar>
{/snippet}
{#snippet sb(api: any)}<span hidden data-testid="sb-api" data-narrow={api.narrow} data-collapsed={api.collapsed} data-peeking={api.peeking}></span>{#if custom}<div class={['custom-nav', api.collapsed && 'tr-sidebar-rail']} data-testid="custom-nav" style:inline-size={api.collapsed ? undefined : '232px'}>
	{#each items as it}{#if 'id' in it}<button type="button" class="tr-sidebar-row" data-peek-id={it.id} aria-label={api.collapsed ? it.label : undefined} style="border:0;background:none;color:inherit;font:inherit"><span class="tr-sidebar-icon"><Icon name={it.icon} size={20} /></span>{#if !api.collapsed}<span>{it.label}</span>{/if}</button>{/if}{/each}
</div>{:else}<Sidebar {items} bind:active bind:collapsed />{/if}{/snippet}
{#snippet asd(api: any)}
	{#if dialog}<button type="button" data-testid="open-dlg" onclick={() => (dlg = true)}>Open page dialog</button>{/if}
	{#if asideFlush}
		<div data-testid="chat" style="display:flex;flex-direction:column;flex:1;min-height:0">
			<div data-testid="log" style="flex:1;min-height:0;overflow:auto">{#each Array.from({ length: 80 }, (_, i) => i) as i (i)}<div style="height:24px">Line {i}</div>{/each}</div>
			<input data-testid="composer" aria-label="Composer" />
		</div>
	{:else}<p data-testid="aside-content">Aside content</p>{/if}
{/snippet}
{#snippet ftr()}<span data-testid="footer-content">Status bar</span>{/snippet}
