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
