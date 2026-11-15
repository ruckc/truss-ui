<script lang="ts">
	const shell = `<Shell>
  {#snippet header()}
    <Navbar menuHiddenBelow>      <!-- true = NARROW_BREAKPOINT (640) -->
      {#snippet brand()}Acme{/snippet}
      {#snippet menu()}<NavList items={links} />{/snippet}
      {#snippet end()}<Button icon="user" aria-label="Account" />{/snippet}
    </Navbar>
  {/snippet}
  {#snippet bottomNav()}<BottomNav items={tabs} />{/snippet}
  <Page />
</Shell>`;
	const plain = `main { padding-bottom: var(--tr-bottomnav-h, 0px); }`;
</script>

<h2>Recipe: keeping content clear of the bar (Shell)</h2>
<p>
	Pass the bar in Shell's <code>bottomNav</code> snippet. The Shell pads its own bottom by <code>--tr-bottomnav-h</code>, so the page scroller and the status bar end above the bar and nothing is hidden behind it.
	Wide viewports reserve nothing.
</p>
<pre><code>{shell}</code></pre>
<h2>Recipe: keeping content clear of the bar (any page)</h2>
<p>
	While the bar is visible it sets <code>--tr-bottomnav-h</code> on the root to the bar height plus <code>env(safe-area-inset-bottom)</code> (56px plus the home-indicator inset); otherwise, and in print, the variable is unset or <code>0px</code>. Use it with a fallback wherever content scrolls under the bar:
</p>
<pre><code>{plain}</code></pre>
<h2>Recipe: no layout shift</h2>
<p>
	The server cannot know the viewport, so the bar and the variable come from a generated <code>@media (max-width: …)</code> rule rather than from JavaScript. The first paint is correct at any width and without JavaScript.
	<code>showBelow</code> defaults to the app-wide narrow breakpoint (<code>NARROW_BREAKPOINT</code>, 640, unless you call <code>configureBreakpoints(&#123; narrow &#125;)</code> once at startup), the same default as Navbar's <code>menuHiddenBelow</code>, so the top menu and the bottom bar swap at one width.
</p>
