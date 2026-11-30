<script lang="ts">
	import { GridLayout, type GridItem } from '@ruckc/truss-ui';

	let canvas = $state<GridItem[]>([
		{ id: 'cpu', x: 0, y: 0, w: 14, h: 8 },
		{ id: 'memory', x: 14, y: 0, w: 14, h: 8 },
		{ id: 'events', x: 0, y: 12, w: 28, h: 10, minW: 8, minH: 4 },
		{ id: 'far', x: 60, y: 2, w: 24, h: 8 }
	]);
	let visible = $state(0);

	const pitchCode = `<!-- a 16px cell canvas: tiles keep their pixel box at every window size, nothing is clamped or compacted -->
<div class="scroll-area" style="height: 100%; overflow: auto">
  <GridLayout bind:items pitch={16} overflow="container" guides="edit" bind:visibleCols oncolschange={(n) => console.log(n, 'columns on screen')}>
    {#snippet tile({ item })}<div style="padding: 4px; height: 100%; box-sizing: border-box">...</div>{/snippet}
  </GridLayout>
</div>`;
	const compactCode = `<!-- the 12-column grid without float-up: empty rows stay empty, overlaps push tiles down -->
<GridLayout bind:items cols={12} compact="none">...</GridLayout>`;
</script>

<h2>Recipe: a fixed-pitch canvas (pitch)</h2>
<p>
	<code>pitch</code> turns the grid into a canvas of square cells, <code>pitch</code> px each way with no gap, so a tile at <code>x</code>, <code>y</code> sized <code>w</code> by <code>h</code> is exactly
	<code>x * pitch</code>, <code>y * pitch</code>, <code>w * pitch</code> by <code>h * pitch</code> px at every window size. Inset your own gutter inside the tile (a few px of padding) so tiles sit on the lattice.
	The visible column count is <code>floor(container width / pitch)</code>: it is on the grid as <code>data-cols</code>, in the read-only bindable <code>visibleCols</code> and passed to <code>oncolschange</code>,
	so the app can say how much canvas is on screen. Tiles are never clamped to it: a tile past the right edge widens the canvas and the area scrolls sideways (the grid's own scroll area, or the nearest
	scrolling ancestor with <code>overflow="container"</code>). The canvas is at least as tall as its scroll area and keeps a few free rows below the lowest tile, growing as tiles move down. While editable it also keeps
	free columns to the right of the right-most tile (<code>max(4, keyStep)</code>), so that tile can be widened or dragged into new columns.
	<code>guides</code> draws the cell lattice. <code>cols</code>, <code>colWidth</code>, <code>gap</code>, <code>rowHeight</code> and <code>breakpoints</code> do not apply in pitch mode.
</p>
<p>
	Nothing floats up: <code>compact</code> defaults to <code>none</code> in pitch mode, so a tile dropped under empty space stays there. A move or resize that would overlap another tile pushes that tile down
	just far enough, and the push cascades to the tiles it hits in turn; nothing is pulled back up afterwards. <code>onchange</code> and <code>items</code> therefore change only the edited tile and the
	tiles it pushed. Drag and resize snap to whole cells, and holding a dragged or resized tile near any edge of the scroll area scrolls it; the canvas grows ahead of the tile, so it can go as far right or down as you like.
</p>
<p>
	Keyboard: focus a tile and press <kbd>Enter</kbd> to pick it up. The arrow keys move it one cell, <kbd>Shift</kbd> plus the arrow keys move it <code>keyStep</code> cells (4 by default),
	<kbd>Alt</kbd> plus the arrow keys resize it by one cell and <kbd>Alt</kbd> + <kbd>Shift</kbd> by <code>keyStep</code>. <kbd>Enter</kbd> drops, <kbd>Escape</kbd> cancels. Announcements give places and sizes in cells.
	Outside pitch mode <kbd>Shift</kbd> plus the arrow keys still resize, as before.
</p>
<p>
	Below <code>stackBelow</code> px of container width (768 by default) the grid shows the one-column stacked layout instead: tiles full width in (y, x) order, each <code>h * pitch</code> px tall.
	It is read-only, so a phone never rewrites the canvas layout. The demo below sets <code>stackBelow={480}</code> so it stays a canvas in this column, and sits in a 320px scroll area.
	Visible columns: <strong>{visible}</strong>.
</p>
<div class="area">
	<GridLayout bind:items={canvas} pitch={16} stackBelow={480} overflow="container" guides="edit" bind:visibleCols={visible} label="Pitch canvas">
		{#snippet tile({ item })}
			<div class="cell"><div class="box"><strong>{item.id}</strong><small>{item.w} × {item.h} at {item.x},{item.y}</small></div></div>
		{/snippet}
	</GridLayout>
</div>
<pre><code>{pitchCode}</code></pre>

<h2>Recipe: no float-up on the column grid</h2>
<p>
	<code>compact="none"</code> works without <code>pitch</code> too: the column grid then keeps every tile's row, pushes overlapped tiles down and leaves empty rows empty.
	The default, <code>compact="vertical"</code>, floats tiles up into free space.
</p>
<pre><code>{compactCode}</code></pre>

<style>
	.area { height: 320px; overflow: auto; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
	.cell { height: 100%; padding: 4px; box-sizing: border-box; }
	.box { height: 100%; box-sizing: border-box; display: flex; flex-direction: column; gap: 2px; padding: 8px; overflow: hidden; background: var(--tr-surface-container-low, var(--tr-surface)); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
	.box small { color: var(--tr-on-surface-variant); }
</style>
