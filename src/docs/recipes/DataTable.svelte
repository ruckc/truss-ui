<script lang="ts">
	import { DataTable, displayValue, type Column } from '@ruckc/truss-ui';

	type Row = { id: number; name: string; status: string; due: string; score: number | null };
	const rows: Row[] = [
		{ id: 1, name: 'Alpha', status: 'Live', due: '2024-03-01', score: 1234.5 },
		{ id: 2, name: 'Beta', status: 'Draft', due: '2024-03-02', score: null }
	];
	const columns: Column<Row>[] = [
		{ key: 'name', header: 'Name', sortable: true },
		{ key: 'status', header: 'Status', cell: statusCell },
		{ key: 'due', header: 'Due', type: 'date' },
		{ key: 'score', header: 'Score', type: 'number' }
	];

	const perColumn = `const columns: Column<Row>[] = [
  { key: 'name', header: 'Name' },
  { key: 'status', header: 'Status', cell: statusCell },  // only this column
  { key: 'due', header: 'Due', type: 'date' }              // default rendering
];

{#snippet statusCell(row)}<Badge intent="success">{row.status}</Badge>{/snippet}`;
	const fallback = `<DataTable {columns} {rows} {rowKey}>
  {#snippet cell(row, column, text)}
    {#if column.key === 'name'}
      <a href="/projects/{row.id}">{row.name}</a>
    {:else}
      {text}   <!-- the default: Column.type, Column.format and locale applied -->
    {/if}
  {/snippet}
</DataTable>`;
	const fillCode = `<!-- the parent needs a definite height; a flex item needs min-height: 0 -->
<div style="display:flex; flex-direction:column; height:100vh">
  <header>…</header>
  <div style="flex:1; min-height:0">
    <DataTable caption="Orders" {columns} {rows} {rowKey} virtual pagination={false} height="fill" />
  </div>
</div>`;
	const dv = `import { displayValue } from '@ruckc/truss-ui';

{displayValue(row, column, locale)}   // same text the table shows by default`;
</script>

{#snippet statusCell(row: Row)}<strong>{row.status}</strong>{/snippet}
{#snippet cell(row: Row, column: Column<Row>, text: string)}{#if column.key === 'name'}<em>{row.name}</em>{:else}{text}{/if}{/snippet}

<h2>Recipe: custom cells for some columns</h2>
<p>
	Give a column its own <code>cell</code> snippet to render only that column; it receives the row and wins over the table-level
	<code>cell</code>. Every other column keeps the default rendering.
</p>
<div class="demo">
	<DataTable caption="Per-column cell" {columns} {rows} rowKey={(r) => String(r.id)} />
</div>
<pre><code>{perColumn}</code></pre>

<h2>Recipe: a table-level cell with a default fallback</h2>
<p>
	The table-level <code>cell</code> snippet is called for every column without its own <code>cell</code>. Its third argument,
	<code>text</code>, is the default display text, so you customise some columns and render <code>{'{text}'}</code> for the rest instead of
	reformatting numbers and dates yourself. Custom cells are display only: sorting, filtering and CSV / JSON export keep using the raw value and
	<code>Column.format</code>.
</p>
<div class="demo">
	<DataTable caption="Table-level cell" columns={columns.map((c) => ({ ...c, cell: undefined }))} {rows} rowKey={(r) => String(r.id)} {cell} />
</div>
<pre><code>{fallback}</code></pre>

<h2>Recipe: fill the parent's height</h2>
<p>
	<code>maxHeight</code> takes any CSS length, but a percentage such as <code>maxHeight="100%"</code> has nothing to resolve against while the
	table itself is as tall as its content, so the scroll area is unbounded and a virtual table renders every row. Use <code>height="fill"</code>
	instead: the table takes the full height of its parent and the rows scroll inside it, also when there are only a few rows
	(<code>maxHeight</code> is ignored). The parent must have a definite height: a fixed size, a flex or grid item sized by its container
	(give a flex item <code>min-height: 0</code>), or a <code>height: 100%</code> chain up to a sized ancestor. With <code>virtual</code>, the
	window and keyboard paging follow the parent as it resizes.
</p>
<pre><code>{fillCode}</code></pre>

<h2>Recipe: displayValue</h2>
<p>
	<code>displayValue(row, column, locale?)</code> is the function the table uses for default cell text: <code>Column.format</code> if set,
	otherwise the value formatted by <code>Column.type</code> (numbers, dates and datetimes follow <code>locale</code>; null shows nothing). It is
	exported from the package, so a snippet can call it directly, for example to build a label that mixes default text with your own markup:
	<code>{displayValue(rows[0], columns[3], 'en-US')}</code>.
</p>
<pre><code>{dv}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
