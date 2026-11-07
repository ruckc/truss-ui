<script lang="ts">
	import { FloatingPanel, Switch } from '@ruckc/truss-ui';

	const code = `<div class="canvas" style="position: relative; height: 100vh">
  <FloatingPanel anchor="top-left" stack autohide title="Layers">…</FloatingPanel>
  <FloatingPanel anchor="top-left" stack autohide title="Settings">…</FloatingPanel>
</div>`;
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

<style>
	.canvas { position: relative; height: 18rem; background: repeating-linear-gradient(45deg, var(--tr-surface-container), var(--tr-surface-container) 12px, var(--tr-surface-container-high) 12px, var(--tr-surface-container-high) 24px); border-radius: var(--tr-radius-md); }
</style>
