<script lang="ts">
	const code = `<Sidebar {items} bind:active bind:collapsed peekOnHover />`;
</script>

<h2>Recipe: peek at a collapsed sidebar</h2>
<p>
	<code>peekOnHover</code> (off by default) shows a collapsed Sidebar's expanded content as an overlay in the top layer, over the rail and the page beside it. The rail keeps its 56 px, so
	nothing reflows. It opens when the pointer rests on the rail (<code>peekDelays.open</code>, 150 ms), when keyboard focus enters the rail (at once, focus moves to the same item in the overlay),
	or on a click or tap on the rail's background; a tap on an item keeps its own action. It closes when the pointer leaves (<code>peekDelays.close</code>, 300 ms), focus leaves, on Escape
	(focus returns to the same rail item), a press outside, or when an item is activated; opening a group keeps it open. While it is open the rail is <code>inert</code> and has
	<code>data-peeking</code>. Under reduced motion it appears without animation. The overlay's collapse button reads "Expand sidebar" and pins the sidebar open.
</p>
<p>
	Inside a <code>Shell</code>, use Shell's <code>peekOnHover</code> instead (it also covers custom sidebar content); the Sidebar's own option then does nothing. In Shell's narrow-layout
	drawer there is no peek.
</p>
<pre><code>{code}</code></pre>
