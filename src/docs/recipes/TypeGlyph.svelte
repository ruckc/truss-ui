<script lang="ts">
	import { TypeGlyph, DataTable, dataKinds, kindOfType, type Column } from '@ruckc/truss-ui';

	type Row = { id: number; name: string; created: string; score: number; meta: string };
	const rows: Row[] = [{ id: 1, name: 'Alpha', created: '2026-03-01', score: 3, meta: '{}' }];
	const columns: Column<Row>[] = [
		{ key: 'id', header: 'id', dataType: 'ref' },
		{ key: 'name', header: 'name', dataType: 'string' },
		{ key: 'created', header: 'created', dataType: 'datetime' },
		{ key: 'score', header: 'score', dataType: 'number' },
		{ key: 'meta', header: 'meta', dataType: 'json' }
	];
	const glyphCode = `<TypeGlyph kind="number" />            <!-- aria-label "number" -->
<TypeGlyph type="timestamptz" label />  <!-- maps the raw name, shows it -->`;
	const tableCode = `const columns: Column<Row>[] = [
  { key: 'created', header: 'created', dataType: 'datetime' },
  { key: 'score', header: 'score', dataType: 'number' }   // end-aligned, glyph in the header
];`;
	const mapCode = `kindOfType('varchar(255)')            // 'string'
kindOfType('TIMESTAMP WITH TIME ZONE') // 'datetime'
kindOfType('int[]')                    // 'json'
kindOfType('shortid', { shortid: 'string' })  // your own names`;
</script>

<h2>Recipe: every kind</h2>
<p>
	Each kind has a glyph and a <code>--tr-type-&lt;kind&gt;</code> colour (light and dark, 4.5:1 on every surface). The glyph carries the meaning, so the colour is never the only cue.
</p>
<div class="demo">
	{#each dataKinds as k}<TypeGlyph kind={k} label />{/each}
</div>
<pre><code>{glyphCode}</code></pre>
<p>A raw type name maps with <code>kindOfType</code>: <code>{kindOfType('varchar(255)')}</code>, <code>{kindOfType('timestamptz')}</code>, <code>{kindOfType('int[]')}</code>. <code>kindOfValue</code> does the same for a JavaScript value.</p>
<pre><code>{mapCode}</code></pre>

<h2>Recipe: DataTable headers</h2>
<p><code>Column.dataType</code> renders the glyph in the header through the <code>icon</code> slot (the kind is the icon's label and the header's accessible description). An explicit <code>icon</code> wins; <code>number</code> and <code>datetime</code> end-align.</p>
<div class="demo"><DataTable caption="Typed columns" {columns} {rows} rowKey={(r) => String(r.id)} /></div>
<pre><code>{tableCode}</code></pre>

<style>
	.demo { display: flex; flex-wrap: wrap; gap: 12px 16px; margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
