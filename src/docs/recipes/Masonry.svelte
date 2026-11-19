<script lang="ts">
	import { Masonry } from '@ruckc/truss-ui';

	const cards = Array.from({ length: 14 }, (_, i) => ({ id: i, title: `Card ${i + 1}`, h: [90, 150, 110, 190, 100][i % 5] }));
	const code = `<Masonry items={cards} minColumnWidth={220} gap={3} aria-label="Gallery">
  {#snippet item(c)}<Card style="height: {c.h}px">{c.title}</Card>{/snippet}
</Masonry>

<Masonry items={cards} columns={3}>...</Masonry>   <!-- a fixed column count -->`;
</script>

<h2>Recipe: a masonry gallery with a no-JavaScript fallback</h2>
<p>
	<code>Masonry</code> is a list (<code>ul</code>) of your <code>items</code>, one <code>li</code> each. Until the script runs, and without JavaScript, it is CSS multi-columns
	(<code>column-width</code> from <code>minColumnWidth</code>, or <code>column-count</code> from <code>columns</code>), which packs the items with no layout shift on the server render
	but reads down each column. Once mounted it becomes a grid: every item is measured with a <code>ResizeObserver</code> and placed in the shortest column, left to right in source order, and the layout reflows when the
	container resizes or an item changes height. Where the browser supports <code>grid-template-rows: masonry</code> it does the packing itself. The DOM order never changes, so tab order and screen readers follow the data.
</p>
<div class="demo">
	<Masonry items={cards} minColumnWidth={180} gap={3} aria-label="Gallery" itemKey={(c) => c.id}>
		{#snippet item(c)}<div class="card" style:height="{c.h}px">{c.title}</div>{/snippet}
	</Masonry>
</div>
<pre><code>{code}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
	.card { box-sizing: border-box; padding: 10px; border-radius: var(--tr-radius-md); background: var(--tr-surface-container); border: 1px solid var(--tr-outline-variant); }
</style>
