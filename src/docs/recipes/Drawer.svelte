<script lang="ts">
	import { Button, Drawer } from '@ruckc/truss-ui';

	let open = $state(true);
	const code = `<div class="app">             <!-- display: flex -->
  <main bind:this={mapEl}>…</main>
  <Drawer modal={false} title="Layers" bind:open size="md" bottomBelow={720}
          onresize={() => map.updateSize()}>
    …
  </Drawer>
</div>`;
	const css = `.app { display: flex; height: 100vh; }
.app main { flex: 1; min-width: 0; }
@media (width < 720px) { .app { flex-direction: column; } }  /* same breakpoint as bottomBelow */`;
</script>

<h2>Recipe: a docked side panel</h2>
<p>
	By default a drawer is a modal dialog. With <code>modal={'{false}'}</code> it becomes an in-flow <code>&lt;aside&gt;</code> (a complementary landmark named by
	its title): no scrim, no focus trap, and the rest of the page stays interactive. It is an ordinary flex or grid item, so the content next to it gives up
	exactly the space it takes. Size it with <code>size</code>, or with <code>width</code> (left/right) and <code>height</code> (bottom) for any CSS length.
	<code>bind:open</code> collapses and expands it with a transition that respects reduced motion; Escape closes it while focus is inside
	(<code>closeOnEscape={'{false}'}</code> turns that off).
</p>
<p>
	<code>bottomBelow</code> is a viewport breakpoint (a number is pixels, a string any CSS length such as <code>"48rem"</code>): narrower than that, the drawer sits at
	the bottom whatever <code>position</code> says, so a right-hand panel becomes a bottom sheet on a portrait screen. It follows the viewport, not a container,
	so switch your layout's direction at the same breakpoint. <code>onresize</code> receives <code>{'{ width, height }'}</code> as the panel opens, closes or changes size, which is
	the moment a canvas such as a map should re-measure itself.
</p>
<p>
	<code>bottomBelow</code> is decided by script, so the server renders the wide layout and a phone swaps after hydration, and the bottom drawer cannot be dragged.
	For a side panel that is a draggable bottom sheet with snap points on a phone, with a correct first paint, use <code>ResponsivePanel</code>.
</p>
<p>
	<strong>Height semantics.</strong> A <code>height</code> (or <code>width</code>) given as a percentage, such as <code>"42%"</code>, resolves against the docked drawer's
	<em>parent</em>, whose height must be definite (a fixed height, or a flex or grid track), and the inner frame then fills the drawer. It is the same on a bottom sheet
	reached through <code>bottomBelow</code>, while it opens and once it has opened. The body always has <code>min-height: 0; overflow: auto</code>, so a long list scrolls
	inside the drawer instead of being clipped. For a modal drawer a percentage is relative to the viewport.
</p>
<div class="demo">
	<div class="app">
		<main><Button size="sm" onclick={() => (open = !open)}>{open ? 'Hide' : 'Show'} panel</Button></main>
		<Drawer modal={false} title="Layers" bind:open size="sm"><p>Panel content</p></Drawer>
	</div>
</div>
<pre><code>{code}</code></pre>
<pre><code>{css}</code></pre>

<style>
	.demo { border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); overflow: hidden; margin: 12px 0; }
	.app { display: flex; height: 180px; }
	.app main { flex: 1; min-width: 0; padding: 12px; }
</style>
