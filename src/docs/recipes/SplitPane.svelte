<script lang="ts">
	import { SplitPane } from '@ruckc/truss-ui';

	let size = $state<number | string>('220px');
	let collapsed = $state(false);

	const right = `<SplitPane sizeFrom="second" size="320px" minSecond="240px" max="480px" persist="inspector-width">
  {#snippet first()}<Editor />{/snippet}
  {#snippet second()}<Inspector />{/snippet}
</SplitPane>`;
	const px = `<SplitPane size="280px" minFirst="200px" minSecond="30%">
  {#snippet first()}<Sidebar />{/snippet}
  {#snippet second()}<Editor />{/snippet}
</SplitPane>`;
	const phone = `<!-- below NARROW_BREAKPOINT (640): stack the panes, or show one of them -->
<SplitPane narrow="stack">...</SplitPane>
<SplitPane narrow="first" breakpoint={767}>...</SplitPane>`;
	const onlyCode = `<!-- the table disappears while no layer is active; the map stays mounted and takes the full height -->
<SplitPane only={activeLayer ? undefined : 'first'} persist="app.table">
  {#snippet first()}<Map />{/snippet}
  {#snippet second()}<AttributeTable />{/snippet}
</SplitPane>`;
	const rail = `<SplitPane collapsible="first" bind:collapsed collapsedSize={28} collapsedLabel="Layers" persist="app.layers">
  ...
</SplitPane>`;
	let railShut = $state(true);
	const remember = `<SplitPane bind:size persist="app.sidebar" collapsible="first" bind:collapsed>
  ...
</SplitPane>`;
</script>

<h2>Recipe: a fixed-width sidebar</h2>
<p>
	<code>size</code> is a percentage when it is a number, and pixels or a percentage when it is a string such as <code>'280px'</code> or <code>'30%'</code>.
	<code>minFirst</code> and <code>minSecond</code> accept the same strings (a bare number is pixels). When you bind <code>size</code>, the unit you started with is kept.
	In pixel mode the divider's <code>aria-valuenow</code>, <code>aria-valuemin</code> and <code>aria-valuemax</code> are pixels; in percentage mode they are percentages.
	Arrow keys move the divider (Shift for larger steps), Home and End go to the extremes, and double-click restores <code>defaultSize</code> (the size at mount when omitted).
</p>
<div class="demo">
	<SplitPane bind:size minFirst="120px" minSecond="30%">
		{#snippet first()}<div class="pad">Sidebar: {size}</div>{/snippet}
		{#snippet second()}<div class="pad">Content</div>{/snippet}
	</SplitPane>
</div>
<pre><code>{px}</code></pre>

<h2>Recipe: a right-hand sidebar</h2>
<p>
	<code>sizeFrom="second"</code> makes <code>size</code> the second pane's, in pixels or a percentage, with <code>minSecond</code> as its smallest and <code>max</code> as its largest (<code>max</code> also works for the first pane).
	The sidebar keeps its width when the container resizes, <code>persist</code> stores the second pane's size, and the sizing is CSS, so the server render has no layout shift.
	Arrow keys still move the divider the way they point (Left grows a right-hand sidebar); Home and End go to the divider's extremes, and collapsing works for either pane.
</p>
<pre><code>{right}</code></pre>

<h2>Recipe: remembered and collapsible</h2>
<p>
	<code>persist</code> is a localStorage key: the size is read when the pane mounts and written when it changes (a blocked or full store is ignored).
	<code>collapsible="first"</code> or <code>"second"</code> adds a collapse button to the divider, and Enter on the focused divider toggles it. The size is kept while
	collapsed, so expanding restores it; read or set the state with <code>bind:collapsed</code>. Dragging or using the arrow keys on a collapsed divider expands it.
</p>
<div class="demo">
	<SplitPane bind:size collapsible="first" bind:collapsed minFirst="120px" minSecond="30%">
		{#snippet first()}<div class="pad">Sidebar</div>{/snippet}
		{#snippet second()}<div class="pad">Content ({collapsed ? 'sidebar collapsed' : 'sidebar open'})</div>{/snippet}
	</SplitPane>
</div>
<pre><code>{remember}</code></pre>
<p>
	<code>persist</code> stores the size <em>and</em> <code>collapsed</code> under the same key, as JSON (<code>{'{"size":"280px","collapsed":true}'}</code>), and restores both on mount.
	A value stored by an earlier version (the bare size, <code>'280px'</code> or <code>35</code>) still restores the size and leaves <code>collapsed</code> as you set it; the next change rewrites it in the new format.
</p>

<h2>Recipe: a collapsed bar</h2>
<p>
	By default a collapsed pane leaves only the hairline divider, and its expand button can sit under content that overlaps it (a map's attribution, say).
	<code>collapsedSize</code> (a number of pixels, or a CSS length such as <code>'1.75rem'</code>) keeps a bar of that size where the pane was. It holds the expand button, which stays in the tab order and is named by <code>labels.expand</code>,
	and an optional <code>collapsedLabel</code>, turned to read top to bottom in a side bar and left to right in a top or bottom strip. A click anywhere on the bar expands the pane. It works for either pane, either orientation and <code>sizeFrom="second"</code>.
	Without <code>collapsedSize</code> nothing changes. With <code>narrow</code> the bar is dropped together with the divider, so a stacked column shows both panes as they are.
</p>
<div class="demo">
	<SplitPane collapsible="first" bind:collapsed={railShut} collapsedSize={28} collapsedLabel="Layers" minFirst="120px" minSecond="30%">
		{#snippet first()}<div class="pad">Layers</div>{/snippet}
		{#snippet second()}<div class="pad">Map</div>{/snippet}
	</SplitPane>
</div>
<pre><code>{rail}</code></pre>

<h2>Recipe: a phone layout</h2>
<p>
	A side-by-side split squeezes both panes on a phone. <code>narrow="stack"</code> puts the panes one above the other in a scrolling column, each at its natural height and without the divider;
	<code>narrow="first"</code> or <code>"second"</code> shows only that pane (the other stays mounted and keeps its state, so a master pane can swap for a detail pane with an <code>if</code> block in your own code).
	It applies at or below <code>breakpoint</code>, which defaults to the app-wide narrow breakpoint (<code>NARROW_BREAKPOINT</code>, 640, unless you call <code>configureBreakpoints</code>) so it swaps at the same width as BottomNav and Navbar; a number is pixels and a string is any CSS length.
	The switch is a generated media rule, so the server render has no layout shift. <code>size</code>, <code>collapsed</code> and <code>persist</code> are not changed by it.
</p>
<pre><code>{phone}</code></pre>

<h2>Recipe: a single pane</h2>
<p>
	<code>only="first"</code> or <code>"second"</code> renders just that pane at the full size of the container, with no divider, toggle or collapsed bar, and nothing to focus or resize.
	The other pane stays mounted but hidden (<code>display: none</code> and <code>inert</code>), so its state survives; wrapping the SplitPane in an <code>if</code> block would remount the visible one instead.
	<code>size</code>, <code>collapsed</code> and <code>persist</code> are untouched (nothing is written while <code>only</code> is set), so clearing it restores the previous layout exactly. It wins over <code>narrow</code>, and it is pure CSS through a data attribute, so the server render has no layout shift.
</p>
<pre><code>{onlyCode}</code></pre>

<style>
	.demo { margin: 12px 0 16px; height: 160px; }
	.pad { padding: 12px; }
</style>
