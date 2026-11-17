<script lang="ts">
	import { DataTable, Card, Dialog, Drawer, type Column } from '#lib';
	import { fn } from './kit';

	type Row = { id: number; name: string; team: string; score: number; note: string; extra: string };
	/**
	 * host: what contains the table (`plain` block, `card`, `dialog`, a modal `drawer`, a docked `aside` in a flex row).
	 * wide: the columns add up to more than the host, so the table scrolls horizontally.
	 */
	let { host = 'plain', virtual = false, count = 60, wide = false, pagination = false, persist, seed, fill = false, hostW, flex = 'none', selectable = false }: { fill?: boolean; hostW?: number; flex?: 'none' | 'ratio' | 'pinned'; selectable?: boolean; persist?: string; seed?: Record<string, number>; host?: 'plain' | 'card' | 'dialog' | 'drawer' | 'aside'; virtual?: boolean; count?: number; wide?: boolean; pagination?: boolean } = $props();

	// svelte-ignore state_referenced_locally
	const rows: Row[] = Array.from({ length: count }, (_, i) => ({ id: i + 1, name: `row-${i + 1}`, team: ['red', 'green', 'blue'][i % 3], score: (i * 37) % 100, note: `note-${i + 1}`, extra: `x${i}` }));
	// svelte-ignore state_referenced_locally
	const w = wide ? 220 : 120;
	// svelte-ignore state_referenced_locally
	const columns: Column<Row>[] = [
		{ key: 'id', header: '#', width: 70, type: 'number', sortable: true },
		{ key: 'name', header: 'Name', width: w, sortable: true, minWidth: 90, maxWidth: 400, filter: 'text' },
		{ key: 'team', header: 'Team', width: w, sortable: true, filter: 'select' },
		{ key: 'score', header: 'Score', width: w, type: 'number', sortable: true },
		{ key: 'note', header: 'Note', width: w, ...(flex === 'ratio' ? { flex: 1 } : {}) },
		{ key: 'extra', header: 'Extra', width: w, ...(flex === 'ratio' ? { flex: 3 } : {}), ...(flex === 'pinned' ? { flex: 1, maxWidth: 200 } : {}) }
	];
	// svelte-ignore state_referenced_locally
	let widths = $state<Record<string, number>>({ ...seed });
	// svelte-ignore state_referenced_locally
	let key = $state(persist);
	const onresize = fn('columnresize');
</script>

{#snippet table()}
	<DataTable
		caption="Resize table" {columns} {rows} rowKey={(r) => String(r.id)} {virtual} {pagination} pageSize={10} columnMenu filterable="row"
		maxHeight="260px" width={fill ? 'fill' : 'auto'} {selectable} persist={key} bind:widths oncolumnresize={onresize}
	/>
{/snippet}

<span data-testid="widths">{JSON.stringify(widths)}</span>
<button type="button" data-testid="key-b" onclick={() => (key = `${persist}-b`)}>key b</button>
<button type="button" data-testid="key-off" onclick={() => (key = undefined)}>key off</button>
<button type="button" data-testid="reseed" onclick={() => (widths = { name: 333 })}>reseed</button>
<div data-testid="host" style={host === 'aside' ? 'display:flex;width:100%;height:320px' : `width:${hostW ? hostW + 'px' : '100%'}`}>
	{#if host === 'card'}
		<Card padding="sm">{@render table()}</Card>
	{:else if host === 'dialog'}
		<Dialog open title="Table" size="md">{@render table()}</Dialog>
	{:else if host === 'drawer'}
		<Drawer open title="Table" size="md">{@render table()}</Drawer>
	{:else if host === 'aside'}
		<div style="flex:1;min-width:0">{@render table()}</div>
		<Drawer open modal={false} title="Docked" size="sm">side</Drawer>
	{:else}
		{@render table()}
	{/if}
</div>
