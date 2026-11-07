<script lang="ts">
	import { List, ListItem } from '@ruckc/truss-ui';

	const code = `<List>
  <ListItem lead="Tight scope.">A narrow problem produces a clear interface.</ListItem>
  <ListItem lead="Named states.">Every state the user can reach has a name in the code.</ListItem>
</List>`;
	const weights = `<List leadWeight="bold">
  <ListItem lead="Tight scope.">A narrow problem produces a clear interface.</ListItem>
</List>`;
	const plain = `<List>
  <li><strong>Tight scope.</strong> A narrow problem produces a clear interface.</li>
</List>`;
</script>

<h2>Recipe: items with a bold lead-in</h2>
<p>
	Prose lists often open each item with a bold phrase. <code>lead</code> on a <code>ListItem</code> renders it as
	<code>&lt;strong class="lead"&gt;</code> inside the same <code>li</code>, with the weight, colour and spacing from the theme. A string is
	shown as text; a snippet renders rich content. <code>leadWeight</code> on the <code>List</code> sets the weight to
	<code>medium</code>, <code>semibold</code> (the default) or <code>bold</code>.
</p>
<div class="demo">
	<List>
		<ListItem lead="Tight scope.">A narrow problem produces a clear interface.</ListItem>
		<ListItem lead="Named states.">Every state the user can reach has a name in the code.</ListItem>
	</List>
</div>
<pre><code>{code}</code></pre>

<h2>Recipe: a heavier lead-in</h2>
<div class="demo">
	<List leadWeight="bold">
		<ListItem lead="Tight scope.">A narrow problem produces a clear interface.</ListItem>
	</List>
</div>
<pre><code>{weights}</code></pre>

<h2>Recipe: plain markup without the lead prop</h2>
<p>
	A bare <code>strong</code> inside a plain <code>li</code> still works, and its output does not change. It takes the browser's bold
	weight and no theme colour or spacing, so prefer <code>lead</code> when the lead-in should match the rest of the design system.
</p>
<div class="demo">
	<List>
		<li><strong>Tight scope.</strong> A narrow problem produces a clear interface.</li>
	</List>
</div>
<pre><code>{plain}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
