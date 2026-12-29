<script module lang="ts">
	export type AppShellLabels = {
		/** Text of the default sign-in link (signed out). */
		signIn: string;
		/** The account menu's Sign out entry. */
		signOut: string;
		/** The "Install app" entry in the account menu, and the install button shown to signed-out visitors. */
		install: string;
		/** Accessible name of the account menu itself (the list of entries). */
		menu: string;
		/**
		 * Accessible name of the account menu's trigger (the avatar button), given the user's name and the initials the avatar shows ("JD"; empty while it shows a picture).
		 * A name must contain the text visible on the button, so that speech input can activate it (WCAG 2.5.3): a result without the initials gets them in front
		 * ("JD, Account: Jane Doe"). Put them in yourself to choose the wording.
		 */
		account: (name: string, initials: string) => string;
		/** Accessible name of the button that opens the collapsed `menu`, and the title of its drawer. */
		mainMenu: string;
		/** Accessible name of the navigation toggle (`navToggle`), the hamburger that opens the sidebar drawer. */
		navigation: string;
		/** Accessible name of the navigation toggle with `navToggle="always"` above the breakpoint, while the docked sidebar is expanded. */
		collapseNavigation: string;
		/** Accessible name of the navigation toggle with `navToggle="always"` above the breakpoint, while the docked sidebar is collapsed. */
		expandNavigation: string;
	};
	const DEFAULTS: AppShellLabels = {
		signIn: 'Sign in',
		signOut: 'Sign out',
		install: 'Install app',
		menu: 'Account menu',
		account: (name) => `Account: ${name}`,
		mainMenu: 'Menu',
		navigation: 'Navigation menu',
		collapseNavigation: 'Collapse navigation',
		expandNavigation: 'Expand navigation'
	};

	/**
	 * The signed-in user, as the account menu shows them. `avatarReferrerpolicy` and `avatarCrossorigin` go to the picture's `<img>` (the trigger's and the
	 * menu header's) as `referrerpolicy` and `crossorigin`: `avatarReferrerpolicy: 'no-referrer'` for Google sign-in pictures, which can answer 403
	 * depending on the `Referer`.
	 */
	export type AppShellUser = { name: string; email: string; avatarUrl?: string | null; avatarReferrerpolicy?: ReferrerPolicy; avatarCrossorigin?: 'anonymous' | 'use-credentials' };
	/** Anything that can install the app (a PWA's `beforeinstallprompt` wrapper, e.g. `createPwa()`). Read reactively: a `$state` field updates the menu. */
	/** What `installPrompt` needs: `createPwa()` fits as is. `install` may return anything (its result is not used; a promise is awaited). */
	export type AppShellInstallPrompt = { readonly canInstall: boolean; install(): unknown };

	/** `href` with `redirect=<path>` appended (after `?`, or `&` when it already has a query). */
	function withRedirect(href: string, path: string): string {
		return `${href}${href.includes('?') ? '&' : '?'}redirect=${encodeURIComponent(path)}`;
	}
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { useLabels } from '../labels.js';
	import { initialsOf } from '../initials.js';
	import { settle } from '../settle.js';
	import { device } from '../device.svelte.js';
	import type { MenuEntry } from '../types.js';
	import Shell, { type ShellApi } from './Shell.svelte';
	import type { PeekDelays } from '../peek.svelte.js';
	import Navbar from './Navbar.svelte';
	import MenuButton from './MenuButton.svelte';
	import Avatar from './Avatar.svelte';
	import Button from './Button.svelte';
	import GeneratedStyle from './GeneratedStyle.svelte';
	import Toaster from './Toaster.svelte';
	import DialogHost from './DialogHost.svelte';

	let {
		user = null,
		brandHref = '/',
		mark,
		name,
		signInHref,
		currentPath,
		signOutAction,
		onsignout,
		installPrompt,
		accountItems = [],
		actions,
		signedOut,
		hosts = true,
		children,
		sidebar,
		aside,
		footer,
		bottomNav,
		theme = $bindable('system'),
		density = $bindable(),
		persistPrefs = false,
		touchTargets = false,
		breakpoint = 840,
		navToggle = false,
		start,
		menu,
		menuCollapseBelow,
		menuHiddenBelow,
		center,
		navRow,
		sidebarCollapsed = $bindable(false),
		peekOnHover = false,
		peekDelays,
		sidebarOpen = $bindable(false),
		asideOpen = $bindable(true),
		scrollRestoration = true,
		asideMaximized = $bindable(false),
		asideWidth = $bindable(320),
		asideHeight = $bindable(),
		asideFlush,
		asideNarrow,
		asideCloseOnEscape,
		asideReturnFocus,
		asideLabel,
		asideStorageKey,
		labels
	}: {
		/** The signed-in user, or `null` (signed out: the sign-in link, or `signedOut`, replaces the account menu). */
		user?: AppShellUser | null;
		/** The brand's home link. */
		brandHref?: string;
		/** The brand's mark (logo), before the name. Without a `name` the mark is the home link's only content, so it must carry the name itself (`role="img"` with an `aria-label`, or an `<img alt>`). */
		mark?: Snippet;
		/** The product name next to the mark, as text or a snippet. Without `mark` and `name` there is no brand link. On a narrow bar it truncates with an ellipsis (the link keeps the whole name as its accessible name). */
		name?: string | Snippet;
		/**
		 * Where "Sign in" goes; `redirect=<path + search>` is appended so the visitor comes back to the same page. Without it (and without `signedOut`) nothing is shown signed out.
		 * The path is `currentPath` when given (the server render and hydration then agree), else `location`, read once mounted (the server and the first client render use the bare href)
		 * and again when the link is clicked.
		 */
		signInHref?: string;
		/** The current path and search for the sign-in redirect. In SvelteKit pass `currentPath={page.url.pathname + page.url.search}`, so the server-rendered link already carries it. */
		currentPath?: string;
		/** Where Sign out POSTs (a real form submit from a hidden form, CSRF-safe and independent of client routing). Without it and without `onsignout` the menu has no Sign out entry. */
		signOutAction?: string;
		/** Runs first when Sign out is chosen (clear caches, say); awaited, then the form is submitted. A rejection is logged and signing out goes on. */
		onsignout?: () => void | Promise<void>;
		/** Adds "Install app" to the account menu (and a button for signed-out visitors) while `canInstall` is true. */
		installPrompt?: AppShellInstallPrompt;
		/** Entries between the menu's header (name and email) and Sign out. The shell adds the header, the dividers, "Install app" and "Sign out" around them. */
		accountItems?: MenuEntry[];
		/** Content before the avatar or sign-in link (a call to action). `narrow` is true at or below the app-wide narrow breakpoint (640 px by default, see `configureBreakpoints`); false on the server. */
		actions?: Snippet<[{ narrow: boolean }]>;
		/** Replaces the default sign-in link when there is no `user`. */
		signedOut?: Snippet;
		/**
		 * Render `<Toaster />` and `<DialogHost />` once, after the frame. Set `false` if the app already renders them: a second Toaster shows every toast twice
		 * (only the first announces it), and a second DialogHost opens every `dialogs.*` request twice.
		 */
		hosts?: boolean;
		/** The page, in Shell's scrolling `main`. */
		children: Snippet;
		/** Shell's left navigation (a drawer below `breakpoint`). */
		sidebar?: Snippet<[api: ShellApi & { collapsed: boolean; peeking: boolean }]>;
		/** Shell's right inspector panel. */
		aside?: Snippet<[api: ShellApi]>;
		/** Shell's status bar. */
		footer?: Snippet<[api: ShellApi]>;
		/** Shell's bottom tab bar (a `<BottomNav>`). */
		bottomNav?: Snippet<[api: ShellApi]>;
		/** See Shell. */
		theme?: 'system' | 'light' | 'dark';
		/** See Shell. */
		density?: 'compact' | 'default' | 'comfortable';
		/** See Shell. */
		persistPrefs?: boolean | string;
		/** See Shell. */
		touchTargets?: boolean;
		/** px below which Shell's sidebar becomes a drawer (see Shell). */
		breakpoint?: number;
		/**
		 * Show a hamburger button at the very start of the app bar that opens the `sidebar` drawer, and open that drawer from the start side (left, or right in a right-to-left page).
		 * Off by default, so existing apps are unchanged. It appears only with a `sidebar`, and only in drawer mode (at or below `breakpoint`); above it the sidebar is inline and
		 * the toggle is not shown (collapsing the inline sidebar stays the Sidebar's own button). Visibility is a generated media rule, so the server render has no layout shift.
		 * The button has `aria-expanded`; focus returns to it when the drawer closes.
		 *
		 * `'always'` shows the same button at every width. In drawer mode it behaves as above; at or above `breakpoint` it collapses and expands the docked sidebar
		 * (`sidebarCollapsed`), with `aria-expanded` (true while expanded), `aria-controls` (the sidebar region) and the names `labels.collapseNavigation` / `labels.expandNavigation`.
		 * Which of the two it does is read from Shell's layout when it is pressed. The server renders the docked attributes (it cannot know the viewport); they switch once mounted.
		 */
		navToggle?: boolean | 'always';
		/** Content at the start of the app bar after the navigation toggle and before the brand. */
		start?: Snippet;
		/** Primary navigation in the centre of the app bar (a `<NavList>`), see Navbar's `menu`. Together with `navToggle` a narrow screen shows two menu buttons, one for each; give it `menuHiddenBelow` if the sidebar has the same links. At or below `menuCollapseBelow`, or when the bar is too crowded, it moves into a drawer behind a button (`labels.mainMenu`). */
		menu?: Snippet;
		/** Viewport width (px, or any CSS length) at or below which `menu` moves into its drawer. Default: `breakpoint`. */
		menuCollapseBelow?: string | number;
		/** See Navbar: at or below this width `menu` and its button are hidden, for apps whose phones navigate with `bottomNav`. */
		menuHiddenBelow?: boolean | string | number;
		/** Content in the centre of the app bar, after `menu` (a search field). It is centred while there is room; on a phone the brand name truncates to make room for it, so it never overlaps the brand. */
		center?: Snippet;
		/**
		 * A second row under the app bar, for the app's main sections: `<NavList variant="tab" label="Sections" items={…} collapseLabelBelow={420} />`. Like the bar it stays in place while `main`
		 * scrolls. The links are a `nav` with `aria-current="page"` (not a tab list), and the row scrolls sideways when they do not fit.
		 * Like the bar, it counts in `--tr-chrome-clearance` (Shell measures its whole header).
		 */
		navRow?: Snippet;
		/** See Shell. */
		sidebarCollapsed?: boolean;
		/** See Shell: a collapsed sidebar shows its expanded content as an overlay above `main` on hover, focus or a tap on the rail. */
		peekOnHover?: boolean;
		/** See Shell. */
		peekDelays?: PeekDelays;
		/** See Shell. */
		sidebarOpen?: boolean;
		/** See Shell. */
		asideOpen?: boolean;
		/** See Shell: with `afterNavigate(shellNavigated)` in the root layout, `main` opens at the top on a new page and gets its position back on back, forward and reload. `false` leaves `#tr-main` to the app. */
		scrollRestoration?: boolean;
		/** See Shell: on wide screens an open aside fills the area under the app bar in place of `main`. */
		asideMaximized?: boolean;
		/** See Shell. */
		asideWidth?: number;
		/** See Shell. */
		asideHeight?: number;
		/** See Shell. */
		asideFlush?: boolean;
		/** See Shell. */
		asideNarrow?: 'drawer' | 'panel' | 'sheet';
		/** See Shell: Escape closes the docked aside while focus is inside it. */
		asideCloseOnEscape?: boolean;
		/** See Shell: focus goes back to what opened the aside (`true`), or to the element a function returns, when it closes. */
		asideReturnFocus?: boolean | (() => HTMLElement | null | undefined);
		/** See Shell. */
		asideLabel?: string;
		/** Shell's `storageKey`: the localStorage key under which `asideWidth` (and, as `<key>:height`, the sheet's `asideHeight`) is saved. */
		asideStorageKey?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<AppShellLabels>;
	} = $props();
	const L = useLabels('AppShell', DEFAULTS, () => labels);
	const uid = $props.id();
	const showToggle = $derived(!!navToggle && !!sidebar);
	const always = $derived(navToggle === 'always');
	const toggleRule = $derived(`span[data-asn="${uid}"]{display:none}@media (max-width:${Math.round(Number(breakpoint)) || 0}px){span[data-asn="${uid}"]{display:inline-flex}}`);

	// The sign-in redirect: `currentPath` on both sides; otherwise the browser's location once mounted (never during hydration, so the markup matches).
	let here = $state<string>();
	$effect(() => {
		if (currentPath !== undefined) return;
		const sync = () => (here = location.pathname + location.search);
		sync();
		addEventListener('popstate', sync);
		return () => removeEventListener('popstate', sync);
	});
	const path = $derived(currentPath ?? here);
	const signIn = $derived(signInHref === undefined ? undefined : path === undefined ? signInHref : withRedirect(signInHref, path));
	/** A client-side router may have moved on since mount without a popstate: read the location again as the link is followed. */
	function refreshSignIn(e: MouseEvent) {
		if (currentPath !== undefined || signInHref === undefined) return;
		here = location.pathname + location.search;
		(e.currentTarget as HTMLAnchorElement).href = withRedirect(signInHref, here);
	}

	let signOutForm = $state<HTMLFormElement>();
	async function signOut() {
		try {
			await onsignout?.();
		} catch (err) {
			console.error('AppShell: onsignout failed; signing out anyway', err);
		}
		signOutForm?.requestSubmit();
	}

	/** What the picture's load depends on, as Avatar keys it: another URL, referrer policy or CORS mode is a new attempt. */
	const avatarAttempt = $derived(JSON.stringify([user?.avatarUrl, user?.avatarReferrerpolicy, user?.avatarCrossorigin]));
	/** The attempt that did not load (Avatar shows the initials instead). */
	let failedAvatar = $state<string>();
	/** Notices that too, also when it failed before hydration. Reading the attempt here runs this again for the new <img> of another one. */
	function watchAvatar(node: HTMLElement) {
		const attempt = avatarAttempt;
		const img = user?.avatarUrl ? node.querySelector('img') : null;
		return img ? settle(() => {}, () => (failedAvatar = attempt))(img) : undefined;
	}
	const accountName = $derived.by(() => {
		if (!user) return '';
		const initials = user.avatarUrl && avatarAttempt !== failedAvatar ? '' : initialsOf(user.name);
		const text = L.account(user.name, initials);
		return !initials || text.includes(initials) ? text : `${initials}, ${text}`;
	});

	const canInstall = $derived(!!installPrompt?.canInstall);
	const install = () => void installPrompt?.install();

	const entries = $derived.by((): MenuEntry[] => {
		if (!user) return [];
		const middle: MenuEntry[] = [...accountItems, ...(canInstall ? [{ label: L.install, icon: 'install', onselect: install }] : [])];
		const tail: MenuEntry[] = signOutAction !== undefined || onsignout ? [{ label: L.signOut, icon: 'sign-out', onselect: () => void signOut() }] : [];
		const header: MenuEntry = { type: 'header', label: user.name, description: user.email, avatar: { src: user.avatarUrl ?? undefined, name: user.name, referrerpolicy: user.avatarReferrerpolicy, crossorigin: user.avatarCrossorigin } };
		return [header, ...[middle, tail].filter((g) => g.length).flatMap((g): MenuEntry[] => [{ divider: true }, ...g])];
	});
</script>

<Shell {sidebar} {aside} {footer} {bottomNav} bind:theme bind:density bind:sidebarCollapsed bind:sidebarOpen bind:asideOpen bind:asideMaximized bind:asideWidth bind:asideHeight {asideFlush} {asideNarrow} {asideCloseOnEscape} {asideReturnFocus} {asideLabel} storageKey={asideStorageKey} {persistPrefs} {touchTargets} {breakpoint} {peekOnHover} {peekDelays} {scrollRestoration} sidebarSide={navToggle ? 'start' : 'left'}>
	{#snippet header(api: ShellApi)}
		{#if showToggle && !always}<GeneratedStyle css={toggleRule} />{/if}
		<Navbar {brandHref} brand={mark || name ? brand : undefined} elevated={false} class={navRow ? 'tr-app-bar tr-app-bar-joined' : 'tr-app-bar'} {menu} {center} collapseBelow={menu ? (menuCollapseBelow ?? breakpoint) : undefined} {menuHiddenBelow} menuLabel={L.mainMenu}>
			{#snippet lead()}
				{#if showToggle}
					<!-- `'always'`: the same button in both layouts; Shell's toggleSidebar reads the layout when it is pressed (the drawer below the breakpoint, sidebarCollapsed above) -->
					{const docked = $derived(always && !api.narrow)}
					<span data-asn={uid} class={['nav-toggle', always && 'always']}>
						<Button
							variant="minimal" intent="neutral" icon="menu" data-testid="nav-toggle" onclick={api.toggleSidebar}
							aria-label={docked ? (sidebarCollapsed ? L.expandNavigation : L.collapseNavigation) : L.navigation}
							aria-expanded={docked ? !sidebarCollapsed : sidebarOpen}
							aria-controls={docked ? api.sidebarId : undefined}
						/>
					</span>
				{/if}
				{#if start}{@render start()}{/if}
			{/snippet}
			{#snippet end()}
				{#if actions}{@render actions({ narrow: device.narrow })}{/if}
				{#if user}
					<!-- the button is named by its aria-label; the avatar is hidden so it does not repeat the name as an image inside it -->
					<MenuButton label={L.menu} aria-label={accountName} align="end" items={entries} data-testid="account-menu">
						{#snippet trigger()}<span class="av" aria-hidden="true" {@attach watchAvatar}><Avatar src={user.avatarUrl ?? undefined} name={user.name} referrerpolicy={user.avatarReferrerpolicy} crossorigin={user.avatarCrossorigin} size="sm" /></span>{/snippet}
					</MenuButton>
					{#if signOutAction !== undefined}<form method="POST" action={signOutAction} bind:this={signOutForm} hidden></form>{/if}
				{:else}
					{#if canInstall}
						<Button variant="minimal" size="sm" icon="install" collapseLabelBelow onclick={install} data-testid="install-app">{L.install}</Button>
					{/if}
					{#if signedOut}
						{@render signedOut()}
					{:else if signIn !== undefined}
						<Button href={signIn} variant="filled" size="sm" icon="sign-in" data-sveltekit-reload data-testid="sign-in" onclick={refreshSignIn}>{L.signIn}</Button>
					{/if}
				{/if}
			{/snippet}
		</Navbar>
		{#if navRow}<div class="nav-row">{@render navRow()}</div>{/if}
	{/snippet}
	{@render children()}
</Shell>

{#snippet brand()}
	{#if mark}{@render mark()}{/if}
	{#if typeof name === 'string'}<span class="name">{name}</span>{:else if name}<span class="name">{@render name()}</span>{/if}
{/snippet}

{#if hosts}
	<Toaster />
	<DialogHost />
{/if}

<style>
	/* on a narrow bar the name gives way to the centre and end with an ellipsis (#416); the link keeps the whole name as its accessible name */
	.name { font-weight: 500; white-space: nowrap; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
	.nav-toggle { align-items: center; }
	.nav-toggle.always { display: inline-flex; }
	.av { display: inline-flex; }
	/* part of the bar, whose own rule is cleared so that the two read as one (a theme with a floating bar, --tr-chrome-inset, floats the row under it instead). It is below the bar, so a
	   dropdown of the app's that hangs from the bar covers it. No shadow, like the bar. */
	:global(.tr-app-bar-joined.tr-app-bar-joined.tr-app-bar-joined) { border-bottom-color: transparent; }
	.nav-row { position: relative; z-index: 19; display: flex; align-items: center; gap: 8px; min-width: 0; margin: var(--tr-chrome-inset, 0px) var(--tr-chrome-inset, 0px) 0; padding: var(--tr-tabs-track-padding, 0) 12px; background: var(--tr-chrome-bg, var(--tr-surface-container-low)); -webkit-backdrop-filter: var(--tr-chrome-backdrop, none); backdrop-filter: var(--tr-chrome-backdrop, none); border-bottom: 1px solid var(--tr-chrome-border-color, var(--tr-outline-variant)); border-radius: var(--tr-chrome-radius, 0); }
	@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) { .nav-row { background: var(--tr-chrome-bg-opaque, var(--tr-surface-container-low)); } }
	@media (prefers-reduced-transparency: reduce) { .nav-row { background: var(--tr-chrome-bg-opaque, var(--tr-surface-container-low)); -webkit-backdrop-filter: none; backdrop-filter: none; } }
</style>
