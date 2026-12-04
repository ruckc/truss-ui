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
	The trigger is the user's Avatar inside the real menu button (<code>data-testid="account-menu"</code>), named "Account: Jane Doe" (<code>labels.account</code>); the avatar itself is hidden from
	assistive technology so the name is not read twice. The menu starts with a header row (avatar, name and email) that is not an item and not focusable, then your <code>accountItems</code>,
	"Install app" while <code>installPrompt.canInstall</code>, and Sign out, each group after a divider. Focus moves into the menu on open and back to the trigger on Escape or after a choice, as in MenuButton.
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
	<code>sidebarOpen</code> and <code>asideOpen</code> (all bindable), <code>persistPrefs</code>, <code>touchTargets</code> and <code>breakpoint</code>.
	The <code>narrow</code> flag of <code>actions</code> follows the app-wide narrow breakpoint (640 px unless <code>configureBreakpoints</code> changed it), not Shell's <code>breakpoint</code>.
</p>
<p>
	<code>navToggle</code> (off by default) adds a hamburger at the very start of the app bar, before the brand, that opens the <code>sidebar</code> drawer from the start side (the left, or the right in a
	right-to-left page). It shows only with a <code>sidebar</code> and only at or below <code>breakpoint</code>, where the sidebar is a drawer; above it the sidebar is inline and the toggle is hidden
	(collapsing the inline sidebar stays the Sidebar's own button). Its visibility is a generated media rule, so the server render matches and nothing shifts. It carries <code>aria-expanded</code>, is named by
	<code>labels.navigation</code>, and focus returns to it when the drawer closes. The <code>start</code> snippet renders after the toggle and before the brand. Shell's new <code>sidebarSide="start"</code>
	(default <code>'left'</code>, unchanged) is what <code>navToggle</code> requests.
</p>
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
