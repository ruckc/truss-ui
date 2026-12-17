<script lang="ts">
	const code = `<Shell
  asideNarrow="panel"
  storageKey="app.aside-width"
  bind:asideOpen
>
  {#snippet header(api)}
    <Navbar>
      {#snippet end()}<Button icon="info" aria-label="Chat" onclick={() => (asideOpen = !asideOpen)} />{/snippet}
    </Navbar>
  {/snippet}
  {#snippet aside()}<Chat />{/snippet}
  <Page />
</Shell>`;
	const maxCode = `<script lang="ts">
  import { page } from '$app/state';
  import { goto } from '$app/navigation';
  // the URL drives it, so a maximized chat survives a reload and can be linked to
  const asideMaximized = $derived(page.url.searchParams.has('chat'));
  function toggle() {
    const u = new URL(page.url);
    if (asideMaximized) u.searchParams.delete('chat'); else u.searchParams.set('chat', '');
    // replace the entry (Back should not un-maximize) and keep scroll positions
    goto(u, { replace: true, reset: false });
  }
<\/script>

<Shell bind:asideOpen {asideMaximized} asideFlush asideLabel="Chat">
  {#snippet aside(api)}
    <Toolbar>
      {#if !api.narrow}
        <Button icon={asideMaximized ? 'minimize' : 'expand'} aria-label="Maximize chat"
          aria-pressed={asideMaximized} onclick={toggle} />
      {/if}
    </Toolbar>
    <Chat />
  {/snippet}
  <Page />
</Shell>`;
	const peekCode = `<Shell bind:sidebarCollapsed peekOnHover peekDelays={{ open: 150, close: 300 }}>
  {#snippet sidebar()}<Sidebar {items} bind:active bind:collapsed={sidebarCollapsed} />{/snippet}
  <Terminal />
</Shell>`;
	const railCode = `<Shell bind:sidebarCollapsed peekOnHover>
  {#snippet sidebar({ collapsed })}
    <nav class={['my-nav', collapsed && 'tr-sidebar-rail']} aria-label="Primary" data-peek-scroll>
      {#each links as l (l.href)}
        <a class="tr-sidebar-row" href={l.href} aria-label={collapsed ? l.label : undefined}>
          <span class="tr-sidebar-icon"><Icon name={l.icon} size={20} /></span>
          {#if !collapsed}<span>{l.label}</span>{/if}
        </a>
      {/each}
    </nav>
  {/snippet}
  <Page />
</Shell>

<style>
  .my-nav { width: 232px; }
  .my-nav.tr-sidebar-rail { width: var(--tr-sidebar-rail-width, calc(2 * var(--tr-sidebar-icon-inset, 18px) + var(--tr-sidebar-icon-size, 20px))); }
</style>`;
</script>

<h2>Recipe: a chat that replaces the page on phones</h2>
<p>
	By default, below <code>breakpoint</code> the aside is a modal bottom-sheet drawer. With <code>asideNarrow="panel"</code> an open aside instead replaces
	<code>main</code> under the header at full height, with no backdrop and no resize grip, so the header (and its toggle) stays usable. <code>main</code> stays
	mounted while hidden, so its state is kept.
</p>
<p>
	In drawer mode, narrowing closes the aside and widening reopens it if it was open before. In panel mode, <code>asideOpen</code> is left alone when the
	viewport changes size. <code>storageKey</code> saves <code>asideWidth</code> in localStorage (restored values are clamped to 240&ndash;720 px).
</p>
<pre><code>{code}</code></pre>
<h2>Recipe: the page and a chat together on phones</h2>
<p>
	<code>asideNarrow="sheet"</code> docks the aside under <code>main</code> as a non-modal bottom <code>Drawer</code>: no scrim, no focus trap, nothing inert. <code>main</code> keeps
	scrolling above it and the header stays fixed. <code>asideOpen</code> (and the header toggle) collapses and expands it, and, as in panel mode, it is left alone when the viewport
	narrows or widens. A grip on the sheet's top edge (<code>role="separator"</code>, <code>aria-orientation="horizontal"</code>; Up and Down keys move it by 16 px) sets the bindable
	<code>asideHeight</code>: about 45% of the viewport by default, clamped to 120 px up to the viewport minus the header and footer minus 120 px for <code>main</code>. With
	<code>storageKey</code> it is saved under <code>"&lt;storageKey&gt;:height"</code>, beside the width (the width key keeps its old format).
</p>
<p>
	<code>asideFlush</code> removes the aside body's padding and outer scroll in the column, sheet and panel layouts. The body becomes a <code>min-height: 0</code> flex column, so a
	child such as a chat thread plus composer fills it edge to edge and scrolls its own log.
</p>

<h2>Recipe: maximize the aside on wide screens</h2>
<p>
	The bindable <code>asideMaximized</code> (default <code>false</code>) lets an open aside take over on wide screens: at or above <code>breakpoint</code>, with an <code>aside</code> and
	<code>asideOpen</code>, the aside fills the area under the header in place of <code>main</code>, as <code>asideNarrow="panel"</code> does on phones. The sidebar, header and footer stay,
	and the resize handle is hidden. <code>main</code> keeps its exact box under the aside (the aside column's width is held, so nothing reflows), hidden with <code>visibility</code>: no clicks,
	no tab stops, nothing in the accessibility tree. Its state, layout and scroll position are untouched when the aside is restored. A dialog the page opens meanwhile still works.
</p>
<ul>
	<li>Closing the aside leaves <code>asideMaximized</code> alone: reopening it brings the maximized layout back.</li>
	<li>Below <code>breakpoint</code> it does nothing; <code>asideNarrow</code> decides there. <code>api.asideMaximized</code> (in every snippet) is whether it applies now, and
		<code>api.narrow</code> whether it can: show the toggle only while <code>!api.narrow</code>.</li>
	<li>Focus moves only when it would otherwise be lost. Focus in <code>main</code> (or on the page body) moves into the aside when it takes over; focus anywhere else, such as your toggle
		in the aside or the header, stays put, including when the flag changes through history or the URL. If the aside closes while maximized, focus goes to <code>main</code>.
		Nothing moves on the first render.</li>
	<li>"Skip to content" targets the aside while it stands in for <code>main</code> (maximized, or the narrow panel).</li>
	<li>An open popover in <code>main</code> (a menu, a tooltip) is closed on maximizing, and one the page opens later stays hidden. A modal <code>Dialog</code> the page opens still works
		over the aside (tested in Chromium). Only truss surfaces (<code>[data-tr-popover]</code>) are re-hidden under the aside. Any other descendant of <code>main</code> with
		its own <code>visibility: visible</code> (a third-party popover, your own overlay) shows through: hide it yourself on <code>data-aside-maximized</code>.</li>
	<li>The shell root carries <code>data-aside-maximized="true"</code> while it applies, for your own styles. (The aside's <code>data-panel</code> is internal.) In the browser the layout is
		set through the CSSOM, so it works under a strict Content-Security-Policy with or without a nonce; the server render adds a nonced rule gated on <code>breakpoint</code>, so a page rendered
		with the flag set paints right at any width before hydration.</li>
	<li>Printing a maximized page prints the aside; <code>main</code> is still hidden. Restore it first, or add your own <code>@media print</code> rule on <code>data-aside-maximized</code>.</li>
	<li>Shell renders no toggle. Use a button with a fixed <code>aria-label</code> and <code>aria-pressed</code> (only the icon changes), and pass <code>asideLabel</code> so the aside
		landmark is named. Shell binds no key that restores the layout; with <code>asideCloseOnEscape</code>, Escape inside the aside
		closes it, and <code>asideReturnFocus</code> gives focus back to what opened it (see AppShell).</li>
	<li>Driving it from the URL (SvelteKit 3): <code>goto(url, &#123; replace: true, reset: false &#125;)</code>. <code>replace</code> keeps Back from un-maximizing; with <code>afterNavigate(shellNavigated)</code>
		(see "main's scroll on navigation" below) <code>reset: false</code> keeps <code>main</code>'s position, which a replace to another URL would otherwise reset to the top.
		It is still a navigation: the route's <code>load</code> functions run again.</li>
</ul>
<pre><code>{maxCode}</code></pre>

<p>
	The narrow <code>asideNarrow="panel"</code> and the wide column are the same element, so crossing the breakpoint keeps what is in the aside (a draft, a log's scroll). When the panel takes
	over, focus in <code>main</code> moves into it. The panel's former <code>.as-panel</code> element is gone: it is now <code>aside.as</code>, whatever the layout. In a right-to-left page
	the column's resize handle sits on its inline-start edge, and ArrowRight widens it (it used to shrink it).
</p>

<h2>Recipe: peek at a collapsed sidebar without reflowing the page</h2>
<p>
	With <code>sidebarCollapsed</code>, <code>peekOnHover</code> (off by default) shows the expanded sidebar as an overlay above <code>main</code>. The rail keeps its width, so
	<code>main</code> and anything sized to it (a terminal, a canvas) never reflow. It works at or above <code>breakpoint</code> only; below it the sidebar is a drawer as before.
	The overlay is in the top layer, so <code>.sb</code>'s <code>overflow: hidden</code> and any containing block around the shell do not clip it; it has the rail's top and height,
	starts at the rail's inline-start edge (the right in a right-to-left page) and carries <code>--tr-elevation-3</code>. It is positioned through the CSSOM (CSP-safe).
</p>
<ul>
	<li>It opens when the pointer rests on the rail (<code>peekDelays.open</code>, 150 ms), when keyboard focus enters the rail (at once: focus moves to the same item in the overlay,
		matched by <code>href</code>, then <code>data-peek-id</code>, then position), or on a click or tap on the rail's background. A tap on a rail icon keeps its own action (it navigates):
		on touch, tap the empty part of the rail to peek.</li>
	<li>It closes when the pointer leaves it (<code>peekDelays.close</code>, 300 ms; not while the keyboard is in it), when focus leaves it, on Escape (focus returns to the matching rail item),
		on a press outside, and when a link or a plain button inside is activated (navigation). Disclosures (<code>aria-expanded</code>) and menu triggers keep it open.</li>
	<li>Escape closes only the topmost layer: with a Popover, ConfirmPopover, menu, Select list, Tooltip or picker open inside the overlay, the first Escape closes that and the peek stays;
		the next one closes the peek. Your own layers inside take part by calling <code>consumeEscape(e)</code> on the Escape they use.</li>
	<li>An HTML5 drag started in the overlay (an item dragged onto the page) closes it at once, and hovering the rail does not reopen it until the pointer has really moved off the rail.</li>
	<li>Scroll: the overlay opens at the rail's scroll position, so each row sits exactly over its rail row, and on close the rail takes the overlay's scroll position, so it shows where
		the user scrolled to. A <code>&lt;Sidebar&gt;</code> does this on its own. In custom content, mark the element that scrolls with <code>data-peek-scroll</code> in the snippet
		(both copies render it); several marked elements are paired in document order.</li>
	<li>While it is open the rail is <code>inert</code> and the shell root has <code>data-peeking="true"</code>. Nothing extra is announced. Under reduced motion it appears without the fade and slide.</li>
	<li>The <code>sidebar</code> snippet receives <code>collapsed</code> and <code>peeking</code>: the rail gets <code>collapsed: true, peeking: false</code>, the overlay copy
		<code>collapsed: false, peeking: true</code>. A <code>&lt;Sidebar bind:collapsed&gt;</code> inside the overlay shows its expanded layout whatever its <code>collapsed</code> prop,
		and its button there reads "Expand sidebar" and pins the sidebar open.</li>
	<li>Peeking is client-only state: the server render and the collapsed layout are unchanged.</li>
</ul>
<pre><code>{peekCode}</code></pre>

<h2>Recipe: custom sidebar content whose icons do not move</h2>
<p>
	An item-based <code>Sidebar</code> keeps every icon at the same x and y collapsed, expanded and in the peek overlay: only the labels come and go. Custom <code>sidebar</code> content
	can do the same with the global utilities, which read the same theme hooks as Sidebar: <code>.tr-sidebar-row</code> (a row as tall as a Sidebar item,
	<code>--tr-sidebar-item-h</code>, with its start padding at <code>--tr-sidebar-icon-inset</code>), <code>.tr-sidebar-icon</code> (the square icon box, <code>--tr-sidebar-icon-size</code>)
	and <code>.tr-sidebar-rail</code> (the collapsed width, <code>--tr-sidebar-rail-width</code>). Unthemed they are 18 px, 20 px, the control height + 4 px and 56 px. Place the rows at the
	sidebar region's inline-start edge (Shell's <code>.sb</code> has no padding) and render the same rows in both states, so the overlay copy lines up with the rail: the overlay starts at the
	rail's inline-start edge and top. In your own CSS read the hooks with the same fallbacks, e.g. <code>var(--tr-sidebar-icon-inset, 18px)</code>; a theme may set them.
	The region carries the id in <code>api.sidebarId</code>, for a toggle's <code>aria-controls</code>.
</p>
<pre><code>{railCode}</code></pre>

<h2>Recipe: main's scroll on navigation</h2>
<p>
	<code>main</code> is the page's scroller, so a router's window scrolling does not reach it. Tell the shell when a navigation has rendered and it does the same for <code>main</code>
	(<code>scrollRestoration</code>, on by default): another page opens at the top (or its <code>#hash</code> target), back, forward and reload restore the entry's position, and same-page
	entries (<code>#hash</code>, shallow state) are followed. In SvelteKit it is one line in any layout that stays mounted with the Shell, replacing any <code>afterNavigate</code> that scrolls
	<code>#tr-main</code> by hand; for shallow routing prefer <code>goto(url, &#123; state, shallow: true &#125;)</code>, which <code>afterNavigate</code> reports, to the deprecated <code>pushState</code>,
	which it does not. Another router calls <code>shellNavigated</code> after rendering, and also after a <code>history.pushState</code> that keeps the page (as does a SvelteKit app after the
	deprecated <code>pushState</code>): in browsers without the Navigation API (Safari before 26.2, Firefox before 147) the new entry otherwise shares the old one's position.
	A push to a <code>#hash</code> on the same page scrolls to the target, which <code>pushState</code> alone never does.
</p>
<pre><code>import &#123; afterNavigate &#125; from '$app/navigation';
import &#123; shellNavigated &#125; from '@ruckc/truss-ui';
afterNavigate(shellNavigated);

// any other router, after it has rendered the new page:
shellNavigated(&#123; type: 'push', to: &#123; url: location.href &#125; &#125;); // or 'replace' | 'traverse' | 'reload'</code></pre>
<p>
	Without any call nothing is recorded or scrolled. The outermost mounted Shell is the one driven (with sibling Shells, the first in the document); if its <code>scrollRestoration</code>
	is <code>false</code>, none is. See the AppShell recipe for SvelteKit's <code>reset</code> and the limits.
</p>
