<script lang="ts">
	import { Table, Button } from '@ruckc/truss-ui';

	const code = `<Table caption="API keys" columns={['Name', { header: 'Requests', align: 'end' }, '']} dense striped hover>
  <tr><td>CI</td><td>1,204</td><td><Button size="sm">Revoke</Button></td></tr>
  <tr><td>Laptop</td><td>88</td><td><Button size="sm">Revoke</Button></td></tr>
</Table>`;
	const sticky = `<Table caption="Rules" columns={['Tool', 'Mode']} stickyHeader maxHeight="240px">
  {#each rules as r}<tr><td>{r.tool}</td><td>{r.mode}</td></tr>{/each}
</Table>`;
</script>

<h2>Recipe: a small table with row actions</h2>
<p>
	<code>Table</code> is a plain, semantic <code>&lt;table&gt;</code> for a handful of read-only rows. Rows are free-form (<code>tr</code>, <code>td</code>, buttons, inputs),
	and the component adds the header from <code>columns</code>, the caption, spacing, borders and hover from tokens. A column's <code>align</code> applies to its header and
	cells (the first 12 columns; use <code>data-align</code> on a cell otherwise). Reach for <a href="/docs/data-table/">DataTable</a> when you need sorting, filtering,
	virtualization or a grid keyboard model.
</p>
<div class="demo">
	<Table caption="API keys" columns={['Name', { header: 'Requests', align: 'end' }, '']} dense striped hover>
		<tr><td>CI</td><td>1,204</td><td><Button size="sm">Revoke</Button></td></tr>
		<tr><td>Laptop</td><td>88</td><td><Button size="sm">Revoke</Button></td></tr>
	</Table>
</div>
<pre><code>{code}</code></pre>

<h2>Recipe: a sticky header and small screens</h2>
<p>
	The table sits in a focusable, named region that scrolls horizontally on narrow screens. Set <code>maxHeight</code> with <code>stickyHeader</code> to scroll the rows under a fixed header.
</p>
<pre><code>{sticky}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
