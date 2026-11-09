<script lang="ts">
	import { Button, FloatingPanel, Switch } from '@ruckc/truss-ui';

	const code = `<div class="canvas" style="position: relative; height: 100vh">
  <FloatingPanel anchor="top-left" stack autohide title="Layers">…</FloatingPanel>
  <FloatingPanel anchor="top-left" stack autohide title="Settings">…</FloatingPanel>
</div>`;

	const toolbarCode = `<FloatingPanel anchor="top-left" padding="none" label="Tools">…</FloatingPanel>`;
</script>

<h2>Recipe: controls over a full-bleed canvas</h2>
<p>
	Put the panels inside a positioned element that fills the space (a map, a visualisation). Panels with <code>stack</code> at the same anchor sit one under the next, offset by their
	measured heights, and follow when one grows or is tucked away. With <code>autohide</code> they fade while a mouse is in the middle of the canvas, and come back when it nears an
	edge, hovers a panel, or while a drag that started inside one is in progress or focus is within. The round button tucks a panel on touch screens (<code>toggle="always"</code>
	shows it everywhere). The surface is translucent with a blur, and turns opaque where blur is unsupported or reduced transparency is requested.
</p>
<div class="demo">
	<div class="cell">
		<div class="canvas">
			<FloatingPanel anchor="top-left" stack toggle="always" title="Layers"><Switch>Grid</Switch></FloatingPanel>
			<FloatingPanel anchor="top-left" stack toggle="always" title="Settings"><Switch>Labels</Switch></FloatingPanel>
			<FloatingPanel anchor="bottom-right" label="Legend" toggle="never">Legend</FloatingPanel>
		</div>
	</div>
</div>
<pre><code>{code}</code></pre>

<h2>Height and outside clicks</h2>
<p>
	A panel never grows past its positioned parent: by default its height is capped to the space left below its anchor offset and the panels stacked before it
	(<code>calc(100% - 24px - offset)</code>), recomputed whenever the parent or the stack resizes. The header stays visible and only the body scrolls. Set
	<code>maxHeight</code> (any CSS length), or the <code>--tr-fp-max-h</code> custom property, to choose the cap yourself.
</p>
<p>
	<code>closeOnOutside</code> closes the panel (<code>open</code> becomes <code>false</code> and <code>onclose</code> is called) on a pointerdown outside it, except inside a
	floating surface that the panel owns, such as a Select listbox or a Menu opened from it, however deeply nested (see Layering: outside clicks and Escape under Utilities).
</p>

<h2>Recipe: a bare toolbar</h2>
<p><code>padding="none"</code> (or <code>"sm"</code>) lets the content sit at the panel edge, which suits a toolbar of icon buttons; the default <code>md</code> is 12px.</p>
<div class="demo">
	<div class="cell">
		<div class="canvas short">
			<FloatingPanel anchor="top-left" padding="none" toggle="never" label="Tools"><Button variant="minimal" icon="plus" aria-label="Add" /><Button variant="minimal" icon="cog" aria-label="Settings" /></FloatingPanel>
		</div>
	</div>
</div>
<pre><code>{toolbarCode}</code></pre>

<style>
	.short { height: 6rem !important; }
	.canvas { position: relative; height: 18rem; background: repeating-linear-gradient(45deg, var(--tr-surface-container), var(--tr-surface-container) 12px, var(--tr-surface-container-high) 12px, var(--tr-surface-container-high) 24px); border-radius: var(--tr-radius-md); }
</style>
