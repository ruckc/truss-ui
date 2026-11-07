<script lang="ts">
	import { DataTable, Toaster, type Column, type ExportFormat } from '#lib';
	import { fn } from './kit';

	type Row = { id: number; hex: number; name: string; due: string; seen: string; ok: boolean; meta: unknown; score: number | null };
	let {
		count = 40, virtual = false, pagination = false, selectable = true, loading = false, stale = false, menu = true, showStatus = true, cancel = true, locale = 'en-US'
	}: { count?: number; virtual?: boolean; pagination?: boolean; selectable?: boolean; loading?: boolean; stale?: boolean; menu?: boolean; showStatus?: boolean; cancel?: boolean; locale?: string } = $props();

	const make = (i: number): Row => ({
		id: i + 1,
		hex: i + 1,
		name: i === 1 ? 'say "hi", ok' : i === 2 ? 'two\nlines' : `row-${i + 1}`,
		due: `2024-03-${String((i % 28) + 1).padStart(2, '0')}T00:00:00`,
		seen: '2024-03-05T14:30:00Z',
		ok: i % 2 === 0,
		meta: { n: i },
		score: i === 3 ? null : 1234.5 + i
	});
	// svelte-ignore state_referenced_locally
	let rows = $state<Row[]>(Array.from({ length: count }, (_, i) => make(i)));
	// svelte-ignore state_referenced_locally
	let isLoading = $state(loading);
	// svelte-ignore state_referenced_locally
	let isStale = $state(stale);
	let selected = $state<string>();
	let checked = $state<string[]>([]);
	let out = $state('');
	let table: { exportRows: (f: ExportFormat, o?: { scope?: 'auto' | 'all' }) => string };

	const columns: Column<Row>[] = [
		{ key: 'id', header: '#', width: 70, type: 'number' },
		{ key: 'name', header: 'Name', width: 160, sortable: true },
		{ key: 'due', header: 'Due', width: 130, type: 'date' },
		{ key: 'seen', header: 'Seen', width: 170, type: 'datetime' },
		{ key: 'score', header: 'Score', width: 100, type: 'number' },
		{ key: 'ok', header: 'OK', width: 70, type: 'boolean' },
		{ key: 'meta', header: 'Meta', width: 90, type: 'json' },
		{ key: 'hex', header: 'Hex', width: 80, format: (v) => '0x' + Number(v).toString(16) }
	];
	const act = fn('activate'), foc = fn('focusrow'), canc = fn('cancel'), pick = fn('menu');
</script>

{#snippet hx(c: Column<Row>)}<span data-testid="hx-{c.header}">{c.type ?? 'text'}</span>{/snippet}
{#snippet st(info: { count: number; hasMore: boolean; loading: boolean })}<span data-testid="status">{info.count} rows{info.hasMore ? ' +' : ''}{info.loading ? ' · streaming…' : ''}</span>{/snippet}

<Toaster />
<div>
	<button type="button" onclick={() => (rows = [...rows, ...Array.from({ length: 50 }, (_, i) => make(rows.length + i))])}>Append 50</button>
	<button type="button" onclick={() => (isStale = !isStale)}>Toggle stale</button>
	<button type="button" onclick={() => (isLoading = !isLoading)}>Toggle loading</button>
	<button type="button" onclick={() => (out = table.exportRows('csv', { scope: 'all' }))}>Export all CSV</button>
	<button type="button" onclick={() => (out = table.exportRows('json'))}>Export auto JSON</button>
	<span data-testid="count">{rows.length}</span>
</div>
<DataTable
	bind:this={table} caption="Ops table" {columns} {rows} rowKey={(r) => String(r.id)} {virtual} {pagination} pageSize={10} {selectable} {locale}
	bind:selected bind:checked maxHeight="320px" loading={isLoading} stale={isStale} headerExtra={hx} status={showStatus ? st : undefined}
	onactivate={(r) => act(r.id)} onfocusrow={(r) => foc(r.id)}
	oncancel={cancel ? () => canc() : undefined}
	rowMenu={menu ? (r) => [{ label: `Open ${r.id}`, onselect: () => pick('open', r.id) }, { divider: true }, { label: 'Delete', danger: true, onselect: () => pick('delete', r.id) }] : undefined}
/>
<pre data-testid="out">{out}</pre>
