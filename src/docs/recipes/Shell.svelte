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
