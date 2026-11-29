<script lang="ts">
	const basic = `<script>
  let snap = $state(0);
  let inset = $state(0);
</${'script'}>

<main style="padding-bottom: {inset}px">…the page…</main>

<BottomSheet bind:snap bind:inset snaps={[120, '50%', '100%']} label="Messages">
  <MessageList />
  <Composer />
</BottomSheet>`;
	const kb = `.composer { bottom: var(--tr-keyboard-inset, 0px); }`;
</script>

<h2>Recipe: content that keeps clear of the sheet</h2>
<p>
	The sheet overlays the page and never reflows it. Bind <code>inset</code> (the px the sheet covers from the bottom of the layout viewport, its height plus the on-screen keyboard) or <code>height</code> (its visible height) and pad the content behind it.
	Both follow the drag and the animation. <code>snaps</code> lists resting heights smallest first, as px numbers or percentages of the room above the keyboard and below the top safe area; <code>bind:snap</code> is the index.
</p>
<pre><code>{basic}</code></pre>
<h2>Recipe: moving it</h2>
<p>
	Drag the handle (a flick moves toward the direction of the throw, a slow release goes to the nearest snap), tap it to cycle through the snaps, or focus it and use <code>ArrowUp</code>/<code>ArrowDown</code> (<code>Home</code>/<code>End</code> jump to the ends).
	<code>Escape</code> inside the sheet lowers it one snap. The handle is a button with <code>aria-expanded</code> and <code>aria-controls</code>; the sheet is a labelled region, not a dialog, so the page behind stays interactive.
</p>
<h2>Recipe: the on-screen keyboard</h2>
<p>
	The sheet follows the visual viewport: it sits above the keyboard and its percentage snaps shrink with it. While it is mounted <code>--tr-vvh</code>, <code>--tr-vv-top</code> and <code>--tr-keyboard-inset</code> are set on the root; the same variables are available to your own fixed elements through <code>useVisualViewport()</code>.
</p>
<pre><code>{kb}</code></pre>
<h2>Recipe: no JavaScript</h2>
<p>
	The server renders the sheet at its initial snap with plain CSS (<code>env(safe-area-inset-*)</code>, <code>100dvh</code>), so the first paint is right. Reduced motion removes the height animation.
</p>
<h2>Recipe: a side panel on wide screens</h2>
<p>
	BottomSheet is a sheet at every width. When the same content should be a side panel on a desktop and a sheet on a phone, use <code>ResponsivePanel</code>: one element,
	switched by a media query, so there is no <code>device.phone</code> branch and nothing moves after hydration.
</p>
