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
	A long sidebar keeps its place: the overlay opens at the rail's scroll position, so each item sits exactly over its rail icon, and on close the rail takes the overlay's scroll
	position. The item list carries <code>data-peek-scroll</code>, the marker Shell's peek uses for custom sidebar content too. Escape closes only the topmost layer: a popover or
	menu open inside the overlay closes first, and the next Escape closes the peek. An HTML5 drag started in the overlay closes it at once, and it does not reopen until the pointer has
	really moved off the rail.
</p>
<p>
	Inside a <code>Shell</code>, use Shell's <code>peekOnHover</code> instead (it also covers custom sidebar content); the Sidebar's own option then does nothing. In Shell's narrow-layout
	drawer there is no peek.
</p>
<pre><code>{code}</code></pre>

<h2>Recipe: icons that stay put</h2>
<p>
	Collapsing, expanding and peeking never move an item's icon: each icon box starts <code>--tr-sidebar-icon-inset</code> (18 px) from the sidebar's inline-start edge, every row is
	<code>--tr-sidebar-item-h</code> (the control height + 4 px) tall, and the rail is <code>--tr-sidebar-rail-width</code>, the inset on both sides of the 20 px icon box
	(<code>--tr-sidebar-icon-size</code>), 56 px. Only the labels, badges and chevrons appear to the right. In a right-to-left page it mirrors: the icons keep the same offset from the right edge.
	A heading keeps its box in the rail (its text hidden and a rule drawn across it) so the items under it do not move; heading text stays on one line (long headings end in an ellipsis).
	Rows that only exist expanded, the children of an open group, push down what follows them. These are theme hooks (see Themes); custom Shell sidebar content can use the
	<code>.tr-sidebar-row</code>, <code>.tr-sidebar-icon</code> and <code>.tr-sidebar-rail</code> utilities to line up the same way (see Shell).
</p>
<p>
	With AppShell's <code>navToggle="always"</code> the toggle in the bar collapses the sidebar, so pass <code>collapsible=&#123;false&#125;</code> to hide the button at the bottom.
</p>
