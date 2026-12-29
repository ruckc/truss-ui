<script lang="ts">
	const code = `<script>
  import { ResponsivePanel } from '@ruckc/truss-ui';
  let snap = $state(0);
</${'script'}>

<div class="app">                 <!-- display: flex; position: fixed; inset: 0 -->
  <ResponsivePanel label="Layers" width="360px" snaps={[76, '50%', '90%']} bind:snap>
    <LayerList />
  </ResponsivePanel>
  <div class="map"><Map … /></div>  <!-- flex: 1; min-width: 0 -->
</div>`;
	const css = `.app { position: fixed; inset: 0; display: flex; }
.map { flex: 1; min-width: 0; }`;
	const lower = `// collapse the sheet to its peek after choosing a layer (a no-op at the side)
function choose(id) { select(id); snap = 0; }`;
	const csp = `<ResponsivePanel sheetBelow={720} side="right" …>`;
	const table = `<script>
  import { ResponsivePanel, DataTable } from '@ruckc/truss-ui';
  let width = $state(480);          // a number in, whole px numbers back
</${'script'}>

<div class="app">
  <ResponsivePanel label="Attributes" handleLabel="Resize attributes" resizable bind:width
    minWidth={320} maxWidth="70%" persist="app:attributes-width">
    <DataTable {columns} {rows} />
  </ResponsivePanel>
  <div class="map"><Map … /></div>
</div>`;
	const pair = `<div class="app">
  <ResponsivePanel side="left" label="Attributes" handleLabel="Resize attributes"
    resizable width="28rem" maxWidth="45%" persist="app:attributes-width">…</ResponsivePanel>
  <div class="map"><Map … /></div>
  <ResponsivePanel side="right" label="Layers" handleLabel="Resize layers"
    resizable width={280} minWidth={200} maxWidth="30%" persist="app:layers-width">…</ResponsivePanel>
</div>`;
</script>

<h2>Recipe: a side panel that becomes a bottom sheet</h2>
<p>
	One panel and one copy of its content: on a wide viewport it is a side panel, an ordinary flex item next to your content (<code>side</code> picks the edge,
	<code>width</code> its size); at or below <code>sheetBelow</code> (the app-wide narrow breakpoint, 640px, by default) the same element becomes a fixed, non-modal
	bottom sheet with snap points, so the content behind it, a map for instance, gets the whole row and stays interactive.
</p>
<pre><code>{code}</code></pre>
<pre><code>{css}</code></pre>
<h2>Recipe: no layout shift after hydration</h2>
<p>
	The switch is a media query in a generated, nonced <code>&lt;style&gt;</code>, and the snap height is a server-rendered rule, so the first paint is already
	right on a phone and on a desktop, before any JavaScript runs, and hydration moves nothing. Do not switch on <code>device.phone</code> (it is <code>false</code>
	during the server render): <code>bind:sheet</code> reports the mode after mount if your code needs it, but the layout never waits for it.
	Under a strict CSP without a nonce (see <code>configureCsp</code>) the generated rule is ignored and the panel stays a side panel.
</p>
<pre><code>{csp}</code></pre>
<h2>Recipe: moving the sheet</h2>
<p>
	As a sheet it behaves like BottomSheet: drag the handle (a flick goes in the direction of the throw), tap it to cycle through the snaps, or focus it and use
	<code>ArrowUp</code>/<code>ArrowDown</code> and <code>Home</code>/<code>End</code>. <code>Escape</code> inside lowers it one snap. The handle is a button with
	<code>aria-expanded</code> and <code>aria-controls</code>, hidden (and out of the tab order) while the panel is at the side. <code>bind:snap</code> is kept across a
	switch, and reduced motion removes the height animation. <code>bind:inset</code> is the px the sheet covers from the bottom (0 at the side), for padding
	content behind it.
</p>
<pre><code>{lower}</code></pre>
<h2>Recipe: a resizable side panel holding a table</h2>
<p>
	With <code>resizable</code> the side panel gets a separator on its inner edge, the edge facing the content: the right edge of a <code>side="left"</code> panel and
	the left edge of a <code>side="right"</code> one, mirrored right to left. People choose how much map they give up for a wide attribute table. Drag the separator, or
	focus it and use <code>ArrowLeft</code>/<code>ArrowRight</code> (16px, 80px with <code>Shift</code>; the arrow moves the edge the way it points),
	<code>Home</code>/<code>End</code> for <code>minWidth</code>/<code>maxWidth</code>, and <code>Enter</code> to return to the width it mounted with. It is a
	<code>role="separator"</code> with <code>aria-valuenow</code>, <code>aria-valuemin</code> and <code>aria-valuemax</code> in px, named by <code>handleLabel</code>
	(or <code>labels.resize</code>). The width never exceeds the parent, and lengths such as <code>rem</code> and <code>%</code> are measured where the panel is laid out.
</p>
<p>
	<code>bind:width</code> follows the resize; there is no separate event. A number comes back as whole px, a string as <code>"NNNpx"</code>. <code>persist</code> keeps the
	width in localStorage under that key and restores it after hydration. As a bottom sheet nothing changes: there is no separator, and the snaps apply.
</p>
<pre><code>{table}</code></pre>
<h2>Recipe: panels on both sides</h2>
<p>
	A right-hand dock works the same way: its separator is on its left edge, and <code>ArrowLeft</code> widens it. Two resizable panels on one page are independent. Give
	each its own <code>persist</code> key and <code>handleLabel</code>, so the two separators have distinct names. Each panel is capped by the parent, not by the other
	panel, so give both a <code>maxWidth</code> (a percentage works well) that leaves room for the content between them.
</p>
<pre><code>{pair}</code></pre>
