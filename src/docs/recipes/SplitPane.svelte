<script lang="ts">
	import { SplitPane } from '@ruckc/truss-ui';

	let size = $state<number | string>('220px');
	let collapsed = $state(false);

	const px = `<SplitPane size="280px" minFirst="200px" minSecond="30%">
  {#snippet first()}<Sidebar />{/snippet}
  {#snippet second()}<Editor />{/snippet}
</SplitPane>`;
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

<style>
	.demo { margin: 12px 0 16px; height: 160px; }
	.pad { padding: 12px; }
</style>
