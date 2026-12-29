<h2>Recipe: the root layout of a SvelteKit app</h2>
<p>
	AppShell is the whole signed-in frame: a Shell (100dvh, a scrolling <code>main</code>) with a Navbar carrying the brand, an optional call to action, and the account menu or a sign-in link,
	plus <code>&lt;Toaster /&gt;</code> and <code>&lt;DialogHost /&gt;</code>. The library does not import SvelteKit, so the layout passes in what only the router knows:
	<code>currentPath</code> for the sign-in redirect.
</p>
<pre><code>&lt;script lang="ts"&gt;
	import &#123; page &#125; from '$app/state';
	import &#123; onMount &#125; from 'svelte';
	import &#123; AppShell, Button &#125; from '@ruckc/truss-ui';
	import &#123; pwa &#125; from '#lib/pwa'; // export const pwa = createPwa(); or anything with canInstall and install()
	import BrandMark from '#lib/BrandMark.svelte';
	let &#123; data, children &#125; = $props();
	onMount(() =&gt; pwa.start());
&lt;/script&gt;

&lt;AppShell
	user=&#123;data.user&#125;
	signInHref="/auth/google"
	currentPath=&#123;page.url.pathname + page.url.search&#125;
	signOutAction="/auth/logout"
	installPrompt=&#123;pwa&#125;
	name="Ruck Tasks"
	accountItems=&#123;[&#123; label: 'Settings', icon: 'cog', href: '/settings' &#125;]&#125;
&gt;
	&#123;#snippet mark()&#125;&lt;BrandMark /&gt;&#123;/snippet&#125;
	&#123;#snippet actions(&#123; narrow &#125;)&#125;
		&#123;#if !data.agentConnected&#125;&lt;Button href="/connect" variant="minimal" size="sm" icon="sparkles" collapseLabelBelow&gt;Connect an agent&lt;/Button&gt;&#123;/if&#125;
	&#123;/snippet&#125;
	&#123;@render children()&#125;
&lt;/AppShell&gt;</code></pre>

<h2>Recipe: the install prompt and updates with createPwa</h2>
<p>
	<code>createPwa()</code> returns a store with <code>online</code>, <code>installed</code>, <code>canInstall</code> + <code>install()</code> (it keeps the <code>beforeinstallprompt</code> event)
	and <code>updateReady</code> + <code>applyUpdate()</code>. Create it once in a module (it is safe on the server), call <code>start()</code> in the browser, and pass it as <code>installPrompt</code>.
	It does not care how the service worker is built: by default it watches <code>navigator.serviceWorker.ready</code>, and when a new worker is waiting it shows a "New version available"
	toast whose Reload posts <code>&#123; type: 'skip-waiting' &#125;</code> to it (<code>skipWaitingMessage</code>) and reloads once it takes over. Pass <code>registration</code> to watch another one,
	or <code>registration: false</code> and call <code>pwa.notifyUpdate(apply)</code> from your worker library (vite-plugin-pwa's <code>onNeedRefresh</code>, say); <code>onupdate</code> replaces the toast.
</p>

<h2>Recipe: the sign-in redirect without a hydration mismatch</h2>
<p>
	<code>signInHref</code> gets <code>redirect=&lt;path + search&gt;</code> appended (after <code>&amp;</code> when it already has a query). With <code>currentPath</code> the server and the browser
	build the same href, so the server-rendered link already returns the visitor to the page they were on, even when they click before hydration. Without it the server renders the bare href,
	and the browser adds the redirect from <code>location</code> once mounted (and re-reads it on <code>popstate</code> and as the link is followed). The link keeps
	<code>data-sveltekit-reload</code> (the sign-in route is a server redirect) and <code>data-testid="sign-in"</code>; pass <code>signedOut</code> to replace it entirely.
</p>

<h2>Recipe: the account menu and Sign out</h2>
<p>
	The trigger is the user's Avatar inside the real menu button (<code>data-testid="account-menu"</code>), named "JD, Account: Jane Doe" (<code>labels.account</code>, which gets the name and
	the initials the avatar shows; with a picture there are none): the name contains what is visible on the button, so speech input can activate it. The avatar itself is hidden from
	assistive technology so the name is not read twice. The menu starts with a header row (avatar, name and email) that is not an item and not focusable, then your <code>accountItems</code>,
	"Install app" while <code>installPrompt.canInstall</code>, and Sign out, each group after a divider. Focus moves into the menu on open and back to the trigger on Escape or after a choice, as in MenuButton.
</p>
<p>
	The picture is <code>user.avatarUrl</code>. <code>user.avatarReferrerpolicy</code> and <code>user.avatarCrossorigin</code> go to its <code>&lt;img&gt;</code> (the trigger's and the header's, also
	server-rendered) as <code>referrerpolicy</code> and <code>crossorigin</code>. Google sign-in pictures (<code>lh3.googleusercontent.com</code>) can answer 403 depending on the Referer, so pass
	<code>avatarReferrerpolicy: 'no-referrer'</code> for them. A picture that failed is retried when its URL, referrer policy or CORS mode changes.
</p>
<p>
	Sign out submits a hidden <code>&lt;form method="POST" action=&#123;signOutAction&#125;&gt;</code>: a real form post, so it is CSRF-friendly and does not depend on client routing.
	<code>onsignout</code> runs first and is awaited (clear offline caches, say); if it throws, the error is logged and signing out goes on.
</p>

<h2>Recipe: Toaster and DialogHost are rendered once</h2>
<p>
	Shell renders neither, so AppShell renders both after the frame. Do not also render them in the app: a second Toaster shows every toast twice (only the first one announces it),
	and a second DialogHost opens every <code>dialogs.*</code> request twice. If your layout already has them, pass <code>hosts=&#123;false&#125;</code>.
</p>

<h2>Recipe: growing into the rest of Shell</h2>
<p>
	<code>sidebar</code>, <code>aside</code>, <code>footer</code> and <code>bottomNav</code> go straight to Shell, as do <code>theme</code>, <code>density</code>, <code>sidebarCollapsed</code>,
	<code>sidebarOpen</code>, <code>asideOpen</code>, <code>asideMaximized</code>, <code>asideWidth</code> and <code>asideHeight</code> (all bindable), <code>asideFlush</code>, <code>asideNarrow</code>,
	<code>asideLabel</code>, <code>asideStorageKey</code> (Shell's <code>storageKey</code>), <code>persistPrefs</code>, <code>touchTargets</code> and <code>breakpoint</code>, with Shell's defaults.
	The <code>narrow</code> flag of <code>actions</code> follows the app-wide narrow breakpoint (640 px unless <code>configureBreakpoints</code> changed it), not Shell's <code>breakpoint</code>.
</p>
<p>
	<code>navToggle</code> (off by default) adds a hamburger at the very start of the app bar, before the brand, that opens the <code>sidebar</code> drawer from the start side (the left, or the right in a
	right-to-left page). It shows only with a <code>sidebar</code> and only at or below <code>breakpoint</code>, where the sidebar is a drawer; above it the sidebar is inline and the toggle is hidden
	(collapsing the inline sidebar stays the Sidebar's own button). Its visibility is a generated media rule, so the server render matches and nothing shifts. It carries <code>aria-expanded</code>, is named by
	<code>labels.navigation</code>, and focus returns to it when the drawer closes. The <code>start</code> snippet renders after the toggle and before the brand. Shell's new <code>sidebarSide="start"</code>
	(default <code>'left'</code>, unchanged) is what <code>navToggle</code> requests.
</p>

<h2>Recipe: the main sections as tabs under a slim bar</h2>
<p>
	<code>navRow</code> is a second row under the app bar that stays in place while the page scrolls. Put a <code>NavList variant="tab"</code> in it: links that look like the theme's tabs,
	in a <code>nav</code> with <code>aria-current="page"</code>. That is the right semantics for pages; <code>Tabs</code> is a tab list for panels within one page. When the links do not fit, the
	row scrolls sideways, fades out on the side that has more, and keeps the current section in view, and with <code>collapseLabelBelow</code> links with an <code>icon</code> show only the icon on narrow screens
	(the label stays the accessible name and the tooltip).
</p>
<pre><code>&lt;AppShell user=&#123;data.user&#125; name="Ruck Tasks"&gt;
	&#123;#snippet navRow()&#125;
		&lt;NavList label="Sections" variant="tab" collapseLabelBelow=&#123;420&#125; items=&#123;[
			&#123; label: 'Board', href: '/board', icon: 'grid', current: page.url.pathname.startsWith('/board') &#125;,
			&#123; label: 'Calendar', href: '/calendar', icon: 'calendar', current: page.url.pathname.startsWith('/calendar') &#125;
		]&#125; /&gt;
	&#123;/snippet&#125;
	&#123;@render children()&#125;
&lt;/AppShell&gt;</code></pre>
<p>
	To keep the links in the bar itself, use <code>menu</code> (Navbar's centred navigation, which moves into a drawer at or below <code>menuCollapseBelow</code>, by default
	<code>breakpoint</code>) and <code>center</code>. With <code>navToggle</code> as well, a narrow screen has two menu buttons, one for the sidebar and one for <code>menu</code>. If the
	sidebar or a <code>bottomNav</code> has the same links, hide the second with <code>menuHiddenBelow</code>.
</p>

<h2>Recipe: an aside that closes on Escape</h2>
<p>
	In the narrow drawer Escape closes the aside and focus returns to the button that opened it. <code>asideCloseOnEscape</code> and <code>asideReturnFocus</code> do the same for the docked
	aside (a chat or details panel). Only an Escape pressed inside the aside counts, and a dialog, menu or tooltip opened from it closes first. <code>asideReturnFocus=&#123;() =&gt; chatButton&#125;</code>
	names the target yourself, for an aside that is open when the page loads.
</p>
<pre><code>&lt;AppShell bind:asideOpen asideCloseOnEscape asideReturnFocus asideLabel="Chat"&gt; … &lt;/AppShell&gt;</code></pre>

<h2>Recipe: a conversation sidebar that can take over the page</h2>
<p>
	Give AppShell an <code>aside</code> with <code>asideFlush</code> (the chat fills it edge to edge and scrolls its own log), <code>asideLabel</code> (the landmark's name instead of
	"Details"), <code>asideNarrow="sheet"</code> (on phones the chat docks under the page) and <code>bind:asideWidth</code>. Bind <code>asideMaximized</code> to a button in the aside
	to let the chat fill the area under the app bar on wide screens: <code>main</code> stays in place underneath, hidden, and is exactly as it was (scroll included) when the chat is restored.
	It needs <code>asideOpen</code>, survives closing and reopening the aside, and does nothing below <code>breakpoint</code>, so show the toggle only while <code>!api.narrow</code>
	(<code>api.asideMaximized</code> is whether it applies). Driven from the URL, navigate with <code>goto(url, &#123; replace: true, reset: false &#125;)</code>.
	See Shell for the details (focus, the skip link, printing) and a URL-driven example.
</p>
<pre><code>&lt;AppShell user=&#123;data.user&#125; name="Ruck Tasks" bind:asideOpen bind:asideMaximized bind:asideWidth asideFlush asideNarrow="sheet" asideLabel="Conversation" asideStorageKey="app.chat"&gt;
	&#123;#snippet aside(api)&#125;
		&#123;#if !api.narrow&#125;
			&lt;Button icon=&#123;asideMaximized ? 'minimize' : 'expand'&#125; aria-pressed=&#123;asideMaximized&#125; aria-label="Maximize conversation" onclick=&#123;() =&gt; (asideMaximized = !asideMaximized)&#125; /&gt;
		&#123;/if&#125;
		&lt;Chat /&gt;
	&#123;/snippet&#125;
	&#123;@render children()&#125;
&lt;/AppShell&gt;</code></pre>

<h2>Recipe: one navigation toggle at the start of the bar, at every width</h2>
<p>
	<code>navToggle="always"</code> shows the same hamburger above the breakpoint too, where it collapses and expands the docked sidebar (the bindable <code>sidebarCollapsed</code>)
	instead of opening the drawer. Docked, it carries <code>aria-expanded</code> (true while the sidebar is expanded), <code>aria-controls</code> (the sidebar region, whose id comes from
	Shell's <code>api.sidebarId</code>) and the names <code>labels.collapseNavigation</code> / <code>labels.expandNavigation</code> ("Collapse navigation" / "Expand navigation"); at or below
	<code>breakpoint</code> it is the drawer toggle exactly as with <code>navToggle</code>, named <code>labels.navigation</code>. It is one element whose job is read from Shell's layout when it is
	pressed, and it is visible at every width with no media rule, so the server render and the first paint agree (the server renders the docked attributes; they switch once mounted
	if the viewport is narrow). <code>navToggle=&#123;true&#125;</code> keeps the drawer-only behaviour.
</p>
<p>
	With <code>peekOnHover</code>, expanding from the toggle closes an open peek, and collapsing while the pointer rests on the sidebar does not open one until the pointer has left the rail.
	An item-based <code>Sidebar</code> keeps its own collapse button at the bottom unless you hide it; with the toggle in the bar, <code>collapsible=&#123;false&#125;</code> is the recommended pairing,
	so there is one control. Bind <code>collapsed</code> to the same state:
</p>
<pre><code>&lt;AppShell navToggle="always" bind:sidebarCollapsed peekOnHover name="Ruck Tasks"&gt;
	&#123;#snippet sidebar()&#125;&lt;Sidebar &#123;items&#125; bind:active bind:collapsed=&#123;sidebarCollapsed&#125; collapsible=&#123;false&#125; /&gt;&#123;/snippet&#125;
	&#123;@render children()&#125;
&lt;/AppShell&gt;</code></pre>
<p>
	<code>peekOnHover</code> and <code>peekDelays</code> go to Shell too: with <code>sidebarCollapsed</code>, the collapsed sidebar shows its expanded content as an overlay above the page
	on hover, keyboard focus or a tap on the rail's background, and <code>main</code> never reflows. See Shell's recipe for the details.
</p>

<h2>Recipe: main's scroll position across SvelteKit navigations</h2>
<p>
	The page scrolls in Shell's <code>main</code> (<code>#tr-main</code>), not the window, so SvelteKit's own scroll handling (which moves the window) cannot reach it. One line hands it over:
	<code>afterNavigate(shellNavigated)</code>, in any layout that stays mounted with the Shell (the root <code>+layout.svelte</code> usually; the layout that renders the AppShell is fine).
	SvelteKit calls it once each navigation has rendered, and the outermost Shell (AppShell's included) scrolls <code>main</code> much as SvelteKit scrolls the window:
</p>
<ul>
	<li>a link, <code>goto()</code> or form to a new page opens at the top, or at the URL's <code>#hash</code> target (waiting up to 3 s for it to render);</li>
	<li>back and forward bring back the position that history entry had (the top for one never scrolled), waiting for late content to make room for it;</li>
	<li>the first load and a reload restore the entry's position from sessionStorage;</li>
	<li>same-page navigations follow SvelteKit too: a link to the current page (an active nav item), <code>goto()</code> of the current URL, or
		<code>goto(url, &#123; state, shallow: true, reset: true &#125;)</code> go to the top; <code>#hash</code> links scroll to their target; back and forward between same-page entries bring back each one's position;</li>
	<li>for shallow routing use <code>goto(url, &#123; state, shallow: true &#125;)</code> (add <code>replace: true</code> to replace the entry), which SvelteKit reports through
		<code>afterNavigate</code>. After the deprecated <code>pushState</code> / <code>replaceState</code> functions, which it does not report, call <code>shellNavigated(&#123; type: 'push' &#125;)</code> (or <code>'replace'</code>) yourself, or browsers without the
		Navigation API (Safari before 26.2, Firefox before 147) give the new entry the old one's position;</li>
	<li>SvelteKit 3 replaced <code>noScroll</code> and <code>data-sveltekit-noscroll</code> with <code>reset</code>: <code>goto(url, &#123; reset: false &#125;)</code> and <code>data-sveltekit-reset="false"</code>
		keep the scroll, and back or forward between entries with the same reset counter leaves it alone, as for the window;</li>
	<li>any wheel, touch, pointer or key input in <code>main</code>, or a scroll by the app, wins over a pending restore.</li>
</ul>
<p>
	It replaces an <code>afterNavigate</code> that scrolls <code>#tr-main</code> to the top by hand: delete that workaround (keeping both fights over back and forward).
</p>
<pre><code>&lt;!-- src/routes/+layout.svelte --&gt;
&lt;script lang="ts"&gt;
	import &#123; afterNavigate &#125; from '$app/navigation';
	import &#123; AppShell, shellNavigated &#125; from '@ruckc/truss-ui';
	let &#123; data, children &#125; = $props();
	afterNavigate(shellNavigated);
&lt;/script&gt;

&lt;AppShell user=&#123;data.user&#125; name="Ruck Tasks"&gt;&#123;@render children()&#125;&lt;/AppShell&gt;</code></pre>
<p>
	Limits. Without any <code>shellNavigated</code> call nothing is recorded or scrolled, so an app that scrolls <code>#tr-main</code> itself is unaffected; <code>scrollRestoration=&#123;false&#125;</code>
	on the outermost Shell turns it off even with the call. SvelteKit's <code>disableScrollHandling()</code> is not seen by the shell. SvelteKit 2's <code>noScroll</code> is not seen either (a SvelteKit 2
	push always resets). History entries are told apart by the Navigation API's entry key (Chromium, Firefox 147+, Safari 26.2+); without it, by SvelteKit's history index, else the URL.
	That index and the reset counter are SvelteKit-private fields, tested only against the SvelteKit version this library is developed with; with another version that lacks them
	the shell falls back to URL keys and to "a replace resets only when the path changes". Focus is not touched: SvelteKit still moves it to the page, and the skip link still focuses <code>main</code>.
</p>
