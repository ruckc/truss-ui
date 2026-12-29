<script lang="ts">
	import { AppShell, Button, CommandPalette, Dialog, MenuButton, NavList, Sidebar, registerCommand, toasts } from '#lib';
	import type { AppShellLabels, MenuEntry } from '#lib';
	import { hs } from './state.svelte';

	/** #342: an AppShell in a fixed-height box, with every slot wired to something a test can find. */
	let {
		signedIn = true,
		avatar = false,
		avatarUrl = undefined,
		avatarReferrerpolicy = undefined,
		avatarCrossorigin = undefined,
		items = true,
		install = false,
		actions = true,
		mark = true,
		name = 'string',
		signedOut = false,
		signInHref = '/auth/google',
		currentPath = undefined,
		signOutAction = '/auth/logout',
		onsignout = 'none',
		hosts = true,
		footer = false,
		parts = false,
		persistPrefs = undefined,
		navToggle = false,
		startSlot = false,
		navRow = false,
		menu = false,
		menuCollapseBelow = undefined,
		menuHiddenBelow = undefined,
		center = false,
		section = 'home',
		sidebar = false,
		sidebarItems = false,
		sidebarCollapsible = true,
		sidebarCollapsed = false,
		peekOnHover = undefined,
		peekDelays = undefined,
		labels = undefined,
		accountText = undefined,
		asideFlush = undefined,
		asideNarrow = undefined,
		asideCloseOnEscape = undefined,
		asideReturnFocus = undefined,
		asideStart = true,
		openers = false,
		asideLabel = undefined,
		asideMaximized = false,
		breakpoint = undefined,
		tall = false
	}: {
		/** #360: Shell's aside props, forwarded. `parts` supplies the aside; `asideFlush` makes it a chat (log + composer); `tall` makes main scroll. */
		asideFlush?: boolean;
		asideNarrow?: 'drawer' | 'panel' | 'sheet';
		asideLabel?: string;
		/** #386. `'function'` returns the link in `actions`; `asideStart` is the initial asideOpen. */
		asideCloseOnEscape?: boolean;
		asideReturnFocus?: boolean | 'function' | 'nothing';
		asideStart?: boolean;
		/** A dialog, a menu and a command palette in main that each open the aside and close. */
		openers?: boolean;
		asideMaximized?: boolean;
		breakpoint?: number;
		tall?: boolean;
		/** #349: the sidebar is a real item-based Sidebar (bound to `sidebarCollapsed`); `sidebarCollapsible` is its `collapsible`. */
		sidebarItems?: boolean;
		sidebarCollapsible?: boolean;
		/** #347 */
		sidebarCollapsed?: boolean;
		peekOnHover?: boolean;
		peekDelays?: { open?: number; close?: number };
		/** #395: a `labels.account` that uses the initials itself, or ignores them. */
		accountText?: 'initials-first' | 'name-only';
		/** #380: a NavList `variant="tab"` under the bar (`section` is the current one), and Navbar's menu and center. */
		navRow?: boolean;
		menu?: boolean;
		menuCollapseBelow?: number;
		menuHiddenBelow?: number;
		/** `dropdown`: with a list of the app's own hanging from the bar. `search`: a search button (#416). */
		center?: boolean | 'dropdown' | 'search';
		section?: string;
		signedIn?: boolean;
		avatar?: boolean;
		/** #395: a picture of your choice (one that does not load, say). */
		avatarUrl?: string;
		/** #431: the picture's referrerpolicy and crossorigin. */
		avatarReferrerpolicy?: ReferrerPolicy;
		avatarCrossorigin?: 'anonymous' | 'use-credentials';
		items?: boolean;
		install?: boolean;
		actions?: boolean;
		mark?: boolean;
		name?: 'string' | 'snippet' | 'none';
		signedOut?: boolean;
		/** `null` leaves it unset. */
		signInHref?: string | null;
		currentPath?: string;
		/** `null` leaves it unset. */
		signOutAction?: string | null;
		/** `none`; `async` resolves after 300 ms; `throw` rejects; `sync` returns at once. */
		onsignout?: 'none' | 'async' | 'throw' | 'sync';
		hosts?: boolean;
		footer?: boolean;
		/** A sidebar (with a collapse toggle) and an aside, to check that Shell's bindable state comes back out. */
		parts?: boolean;
		persistPrefs?: boolean | string;
		/** #346 */
		navToggle?: boolean | 'always';
		startSlot?: boolean;
		/** A sidebar without the aside. */
		sidebar?: boolean;
		labels?: Partial<AppShellLabels>;
	} = $props();

	// a stand-in for a PWA install prompt: `install()` records the call and the prompt is gone
	// svelte-ignore state_referenced_locally
	let can = $state(install);
	const prompt = { get canInstall() { return can; }, install: () => { hs.event('install', []); can = false; } };

	const user = $derived(signedIn ? { name: 'Jane Doe', email: 'jane@example.com', avatarUrl: avatarUrl ?? (avatar ? 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==' : null), avatarReferrerpolicy, avatarCrossorigin } : null);
	let theme = $state<'system' | 'light' | 'dark'>('system');
	let density = $state<'compact' | 'default' | 'comfortable'>();
	// svelte-ignore state_referenced_locally
	let collapsed = $state(sidebarCollapsed);
	let sbOpen = $state(false);
	// svelte-ignore state_referenced_locally
	let asOpen = $state(asideStart);
	// svelte-ignore state_referenced_locally
	let asMax = $state(asideMaximized);
	let asW = $state(320);
	let asH = $state<number>();
	let dlg = $state(false);
	let palette = $state(false);
	$effect(() => (openers ? registerCommand({ id: 'show-chat', label: 'Show chat', run: () => { asOpen = true; } }) : undefined));
	const SECTIONS = [['home', 'home'], ['projects', 'folder'], ['calendar', 'calendar'], ['documents', 'file'], ['people', 'user'], ['reports', 'chart'], ['settings', 'cog']] as const;
	const accountItems: MenuEntry[] | undefined = $derived(items ? [{ label: 'Settings', icon: 'cog', href: '#settings' }, { label: 'Connected apps', icon: 'key', onselect: () => hs.event('apps', []) }] : undefined);
	const signout = $derived(
		onsignout === 'async'
			? () => new Promise<void>((r) => { hs.event('signout-start', []); setTimeout(() => { hs.event('signout-done', []); r(); }, 300); })
			: onsignout === 'throw'
				? () => Promise.reject(new Error('cache clear failed'))
				: onsignout === 'sync'
					? () => void hs.event('signout-done', [])
					: undefined
	);
</script>

<div style="height: 420px; position: relative; overflow: hidden; contain: layout paint;">
	<AppShell
		{user}
		{accountItems}
		{persistPrefs}
		bind:theme
		bind:density
		bind:sidebarCollapsed={collapsed}
		bind:sidebarOpen={sbOpen}
		bind:asideOpen={asOpen}
		bind:asideMaximized={asMax}
		bind:asideWidth={asW}
		bind:asideHeight={asH}
		{asideFlush}
		{asideNarrow}
		{asideCloseOnEscape}
		asideReturnFocus={asideReturnFocus === 'function' ? () => document.querySelector<HTMLElement>('[data-testid="connect-link"]') : asideReturnFocus === 'nothing' ? () => null : asideReturnFocus}
		{asideLabel}
		{breakpoint}
		sidebar={sidebarItems ? itemsSnip : parts || sidebar ? sidebarSnip : undefined}
		{navToggle}
		{peekOnHover}
		{peekDelays}
		start={startSlot ? startSnip : undefined}
		navRow={navRow ? navRowSnip : undefined}
		menu={menu ? menuSnip : undefined}
		{menuCollapseBelow}
		{menuHiddenBelow}
		center={center ? centerSnip : undefined}
		aside={parts ? asideSnip : undefined}
		installPrompt={prompt}
		signInHref={signInHref ?? undefined}
		{currentPath}
		signOutAction={signOutAction ?? undefined}
		onsignout={signout}
		{hosts}
		labels={accountText ? { ...labels, account: (n, i) => (accountText === 'name-only' ? `Compte : ${n}` : `${i}, account menu for ${n}`) } : labels}
		mark={mark ? markSnip : undefined}
		name={name === 'string' ? 'Ruck Tasks' : name === 'snippet' ? nameSnip : undefined}
		actions={actions ? actionsSnip : undefined}
		signedOut={signedOut ? signedOutSnip : undefined}
		footer={footer ? footerSnip : undefined}
	>
		<p data-testid="content">Main content</p>
		<p data-testid="bound">{theme}|{density}|{collapsed}|{sbOpen}|{asOpen}</p>
		<button type="button" data-testid="toast" onclick={() => toasts.push('Saved')}>Toast</button>
		{#if parts}<p data-testid="aside-bound">{asMax}|{asW}|{asH ?? ''}</p><button type="button" data-testid="main-toggle-aside" onclick={() => (asOpen = !asOpen)}>Toggle aside</button>{/if}
		{#if openers}
			<Button data-testid="open-dialog" onclick={() => (dlg = true)}>Open dialog</Button>
			<MenuButton label="More" data-testid="open-menu" items={[{ label: 'Show chat', onselect: () => { asOpen = true; } }]} />
			<Button data-testid="open-palette" onclick={() => (palette = true)}>Commands</Button>
			<Dialog bind:open={dlg} title="Pick"><Button data-testid="dialog-show" onclick={() => { dlg = false; asOpen = true; }}>Show chat</Button></Dialog>
			<CommandPalette bind:open={palette} />
		{/if}
		{#if tall}<div style="height:2000px"></div><button type="button" data-testid="main-last">Last</button>{/if}
	</AppShell>
</div>

<!-- alone (no name) the mark names the home link -->
{#snippet markSnip()}<svg data-testid="mark" width="20" height="20" viewBox="0 0 20 20" {...name === 'none' ? { role: 'img', 'aria-label': 'Ruck Tasks' } : { 'aria-hidden': 'true' }}><circle cx="10" cy="10" r="8" fill="currentColor" /></svg>{/snippet}
{#snippet nameSnip()}<em data-testid="name-snippet">Ruck Maps</em>{/snippet}
{#snippet actionsSnip({ narrow }: { narrow: boolean })}
	<Button href="#connect" variant="minimal" size="sm" icon="sparkles" collapseLabelBelow data-testid="connect-link" data-narrow={narrow}>Connect an agent</Button>
{/snippet}
{#snippet signedOutSnip()}<Button href="#join" size="sm" data-testid="custom-sign-in">Join us</Button>{/snippet}
{#snippet footerSnip()}<span data-testid="footer">Status</span>{/snippet}
{#snippet sidebarSnip(api: { toggleSidebar: () => void; collapsed: boolean; peeking: boolean })}<button type="button" data-testid="toggle-sidebar" data-peeking={api.peeking} onclick={api.toggleSidebar}>{api.collapsed ? 'T' : 'Toggle'}</button>{#if api.collapsed && peekOnHover}<button type="button" data-testid="rail-only">R</button>{/if}{/snippet}
{#snippet itemsSnip()}<Sidebar items={[{ heading: 'Main' }, { id: 'home', label: 'Home', icon: 'home' }, { id: 'docs', label: 'Docs', icon: 'file' }]} bind:collapsed collapsible={sidebarCollapsible} />{/snippet}
{#snippet asideSnip()}
	<button type="button" data-testid="maximize" aria-pressed={asMax} onclick={() => (asMax = !asMax)}>Maximize</button>
	<button type="button" data-testid="close-aside" onclick={() => (asOpen = false)}>Close</button>
	{#if asideFlush}
		<div data-testid="chat" style="display:flex;flex-direction:column;flex:1;min-height:0">
			<div data-testid="log" style="flex:1;min-height:0;overflow:auto">{#each Array.from({ length: 80 }, (_, i) => i) as i (i)}<div style="height:24px">Line {i}</div>{/each}</div>
			<input data-testid="composer" aria-label="Composer" />
		</div>
	{:else}<p>Details</p>{/if}
{/snippet}
{#snippet navRowSnip()}<NavList label="Sections" variant="tab" collapseLabelBelow={420} items={SECTIONS.map(([id, icon]) => ({ label: id[0].toUpperCase() + id.slice(1), href: `#${id}`, icon, current: id === section }))} />{/snippet}
{#snippet menuSnip()}<NavList label="Main" items={[{ label: 'Work', href: '#work', current: true }, { label: 'Team', href: '#team' }]} />{/snippet}
{#snippet centerSnip()}{#if center === 'search'}<Button variant="outlined" size="sm" icon="search" data-testid="center-search">Search…</Button>{:else}<span data-testid="center-slot" style="position:relative">Search{#if center === 'dropdown'}<span data-testid="app-dropdown" style="position:absolute;inset-block-start:100%;inset-inline-start:0;width:120px;height:120px;background:var(--tr-surface)">Results</span>{/if}</span>{/if}{/snippet}
{#snippet startSnip()}<span data-testid="start-slot">Crumb</span>{/snippet}
