<script lang="ts">
	import { DataTable, type Column, type ColumnFilters, type ExportFormat, type SortState } from '#lib';

	type Row = { id: string; site: string; name: string; qty: number };
	let {
		mode = 'header', detail = 'none', virtual = false, byFn = false, count = 12, custom = false, fill = false, labels = undefined, nested = false
	}: {
		/** #383: the detail of a row is a DataTable of its own. */
		nested?: boolean; labels?: any; fill?: boolean; mode?: 'header' | 'span'; detail?: 'none' | 'always' | 'expand'; virtual?: boolean; byFn?: boolean; count?: number; custom?: boolean } = $props();

	const sites = ['Oslo', 'Rome', 'Kyiv'];
	// interleaved on purpose: grouping has to gather each site together
	// svelte-ignore state_referenced_locally
	const rows: Row[] = Array.from({ length: count }, (_, i) => ({ id: `r${i}`, site: sites[i % 3], name: `item-${String(i).padStart(2, '0')}`, qty: (i * 7) % 10 }));
	let sort = $state<SortState>(null);
	let filters = $state<ColumnFilters>({});
	let checked = $state<string[]>([]);
	let out = $state('');
	let over = $state<string[]>([]);
	let overInner = $state<string[]>([]);
	let table: { exportRows: (f: ExportFormat, o?: { scope?: 'auto' | 'all' }) => string };
	const columns: Column<Row>[] = [
		{ key: 'site', header: 'Site', width: 120 },
		{ key: 'name', header: 'Name', width: 160, sortable: true, filter: 'text' },
		{ key: 'qty', header: 'Qty', width: 80, type: 'number', sortable: true }
	];
</script>

{#snippet gh(key: string, rs: Row[])}<span data-testid="gh">{key.toUpperCase()}: {rs.length}</span>{/snippet}
{#snippet dt(r: Row)}{#if nested}<DataTable caption="Parts of {r.name}" columns={[{ key: 'part', header: 'Part' }]} rows={[0, 1, 2].map((i) => ({ part: `${r.name}/${i}` }))} rowKey={(p) => p.part} pagination={false} onrowhover={(p) => overInner.push(p?.part ?? '-')} />{:else}<span data-testid="detail">notes for {r.name}</span>{/if}{/snippet}

<button type="button" onclick={() => (out = table.exportRows('csv', { scope: 'all' }))}>Export all CSV</button>
<button type="button" onclick={() => (out = table.exportRows('json'))}>Export auto JSON</button>
<DataTable
	bind:this={table} caption="Grouped table" {columns} {rows} rowKey={(r) => r.id} {virtual} pagination={false} maxHeight="320px" width={fill ? 'fill' : 'auto'} selectable
	groupBy={byFn ? (r) => r.site : 'site'} groupMode={mode} group={custom ? gh : undefined}
	detail={detail === 'none' ? undefined : dt} detailMode={detail === 'expand' ? 'expand' : 'always'}
	filterable="row" bind:sort bind:filters bind:checked {labels}
	onrowhover={(r) => over.push(r?.name ?? '-')}
/>
<pre data-testid="out">{out}</pre>
<span data-testid="hover" class="tr-visually-hidden">{over.join()}</span>
<span data-testid="hover-inner" class="tr-visually-hidden">{overInner.join()}</span>
