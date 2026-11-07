<script lang="ts">
	import { DataTable, displayValue, type Column } from '#lib';

	type Row = { id: number; name: string; due: string; score: number | null };
	/** none: no snippets; column: Column.cell on Name; table: table-level cell that only handles Name; fallback: table-level cell rendering the default text for the rest; both: column cell plus table-level cell. */
	let { mode = 'column' }: { mode?: 'none' | 'column' | 'table' | 'fallback' | 'both' } = $props();

	const rows: Row[] = [
		{ id: 1, name: 'Alpha', due: '2024-03-01', score: 1234.5 },
		{ id: 2, name: 'Beta', due: '2024-03-02', score: null },
		{ id: 3, name: 'Gamma', due: '2024-03-03', score: 7 }
	];
	const columns: Column<Row>[] = [
		{ key: 'id', header: '#', width: 60, type: 'number' },
		{ key: 'name', header: 'Name', width: 140, sortable: true },
		{ key: 'due', header: 'Due', width: 130, type: 'date' },
		{ key: 'score', header: 'Score', width: 100, type: 'number' }
	];
	const cols = $derived(columns.map((c) => (c.key === 'name' && (mode === 'column' || mode === 'both') ? { ...c, cell: nameCell } : c)));
</script>

{#snippet nameCell(row: Row)}<b data-testid="col-cell">{row.name}!</b>{/snippet}
{#snippet only(row: Row, column: Column<Row>)}{#if column.key === 'name'}<i data-testid="tbl-cell">{row.name}?</i>{:else}-{/if}{/snippet}
{#snippet withFallback(row: Row, column: Column<Row>, text: string)}{#if column.key === 'name'}<i data-testid="tbl-cell">{row.name}?</i>{:else}<span data-testid="fb">{text}</span>{/if}{/snippet}

<DataTable
	caption="Cells" columns={cols} {rows} rowKey={(r) => String(r.id)} locale="en-US"
	cell={mode === 'table' || mode === 'both' ? only : mode === 'fallback' ? withFallback : undefined}
/>
<span data-testid="dv">{displayValue(rows[0], columns[3], 'en-US')}</span>
