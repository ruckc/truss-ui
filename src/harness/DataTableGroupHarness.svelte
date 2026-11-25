<script lang="ts">
	import { DataTable, type Column, type ColumnFilters, type ExportFormat, type SortState } from '#lib';

	type Row = { id: string; site: string; name: string; qty: number };
	let {
		mode = 'header', detail = 'none', virtual = false, byFn = false, count = 12, custom = false, fill = false, labels = undefined
	}: { labels?: any; fill?: boolean; mode?: 'header' | 'span'; detail?: 'none' | 'always' | 'expand'; virtual?: boolean; byFn?: boolean; count?: number; custom?: boolean } = $props();

	const sites = ['Oslo', 'Rome', 'Kyiv'];
	// interleaved on purpose: grouping has to gather each site together
	// svelte-ignore state_referenced_locally
	const rows: Row[] = Array.from({ length: count }, (_, i) => ({ id: `r${i}`, site: sites[i % 3], name: `item-${String(i).padStart(2, '0')}`, qty: (i * 7) % 10 }));
	let sort = $state<SortState>(null);
	let filters = $state<ColumnFilters>({});
	let checked = $state<string[]>([]);
	let out = $state('');
	let table: { exportRows: (f: ExportFormat, o?: { scope?: 'auto' | 'all' }) => string };
	const columns: Column<Row>[] = [
		{ key: 'site', header: 'Site', width: 120 },
		{ key: 'name', header: 'Name', width: 160, sortable: true, filter: 'text' },
		{ key: 'qty', header: 'Qty', width: 80, type: 'number', sortable: true }
	];
</script>

{#snippet gh(key: string, rs: Row[])}<span data-testid="gh">{key.toUpperCase()}: {rs.length}</span>{/snippet}
{#snippet dt(r: Row)}<span data-testid="detail">notes for {r.name}</span>{/snippet}

<button type="button" onclick={() => (out = table.exportRows('csv', { scope: 'all' }))}>Export all CSV</button>
<button type="button" onclick={() => (out = table.exportRows('json'))}>Export auto JSON</button>
<DataTable
	bind:this={table} caption="Grouped table" {columns} {rows} rowKey={(r) => r.id} {virtual} pagination={false} maxHeight="320px" width={fill ? 'fill' : 'auto'} selectable
	groupBy={byFn ? (r) => r.site : 'site'} groupMode={mode} group={custom ? gh : undefined}
	detail={detail === 'none' ? undefined : dt} detailMode={detail === 'expand' ? 'expand' : 'always'}
	filterable="row" bind:sort bind:filters bind:checked {labels}
/>
<pre data-testid="out">{out}</pre>
