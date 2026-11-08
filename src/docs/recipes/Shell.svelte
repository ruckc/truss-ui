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
