<script lang="ts">
	import { DataTable, Toaster, type Column } from '#lib';
	import { fn } from './kit';

	type Row = { id: number; name: string; qty: number | null; status: string; note: string; locked: boolean; kids?: Row[] };
	/**
	 * host: how the table's parent is sized (`flex`: column flex with a toolbar sibling; `grid`; `fixed`: plain block).
	 * fill: `height` fills the parent via `height="fill"`; `max` uses maxHeight="100%"; `none` keeps the default.
	 * apply: the harness writes committed values back into its rows (the table never does).
	 */
	let {
		count = 200, host = 'flex', fill = 'height', virtual = true, pagination = false, tree = false, selectable = false, custom = false, apply = true, hostH = 300, labels = undefined, locale = undefined
	}: { labels?: any; locale?: string; count?: number; host?: 'flex' | 'grid' | 'fixed'; fill?: 'height' | 'max' | 'none'; virtual?: boolean; pagination?: boolean; tree?: boolean; selectable?: boolean; custom?: boolean; apply?: boolean; hostH?: number } = $props();

	const make = (i: number): Row => ({ id: i + 1, name: `row-${i + 1}`, qty: i === 2 ? null : i + 1, status: ['open', 'done'][i % 2], note: `n${i + 1}`, locked: i === 1 });
	// svelte-ignore state_referenced_locally
	let rows = $state<Row[]>(Array.from({ length: count }, (_, i) => ({ ...make(i), kids: tree && i === 0 ? [make(900), make(901)] : undefined })));
	// svelte-ignore state_referenced_locally
	let height = $state(hostH);
	let selected = $state<string>();
	const act = fn('activate'), com = fn('commit');

	const columns: Column<Row>[] = [
		{ key: 'id', header: '#', width: 60, type: 'number' },
		{ key: 'name', header: 'Name', width: 150, editable: (r) => !r.locked },
		{ key: 'qty', header: 'Qty', width: 110, type: 'number', editable: true },
		{ key: 'status', header: 'Status', width: 120, editable: true, options: ['open', 'done', { value: 'wip', label: 'In progress' }] },
		{ key: 'note', header: 'Note', width: 140 }
	];
	const flat = (list: Row[]): Row[] => list.flatMap((r) => [r, ...flat(r.kids ?? [])]);
	function commit(row: Row, key: keyof Row & string, value: unknown) {
		com(row.id, key, value);
		if (apply) (flat(rows).find((r) => r.id === row.id) as Record<string, unknown>)[key] = value;
	}
	const style = $derived(host === 'grid' ? `display:grid;grid-template-rows:auto 1fr;height:${height}px` : host === 'flex' ? `display:flex;flex-direction:column;height:${height}px` : `height:${height}px`);
</script>

{#snippet editor(e: { row: Row; column: Column<Row>; value: unknown; set: (v: unknown) => void; commit: (v?: unknown) => void; cancel: () => void })}
	<input data-testid="custom-editor" style="width:70px" aria-label={e.column.header} value={String(e.value ?? '')} oninput={(ev) => e.set(ev.currentTarget.value.toUpperCase())} />
	<button type="button" data-testid="custom-ok" onclick={() => e.commit('FIXED')}>ok</button>
	<button type="button" data-testid="custom-no" onclick={() => e.cancel()}>no</button>
{/snippet}

<Toaster />
<div data-testid="host" {style}>
	<div hidden={host === 'fixed'}><button type="button" data-testid="before">before</button> <span data-testid="rowjson">{rows.slice(0, 4).map((r) => `${r.name}|${r.qty ?? "-"}|${r.status}`).join(" ")}</span></div>
	<DataTable
		caption="Edit table" {columns} rows={rows} rowKey={(r) => String(r.id)} getChildren={tree ? (r) => r.kids : undefined}
		{virtual} {pagination} {selectable} bind:selected locale={locale ?? 'en-US'} onactivate={(r) => act(r.id)} oncommit={commit} {labels}
		height={fill === 'height' ? 'fill' : 'auto'} maxHeight={fill === 'max' ? '100%' : '320px'} editCell={custom ? editor : undefined}
	/>
</div>
<button type="button" data-testid="after">after</button>
<button type="button" data-testid="drop" onclick={() => (rows = rows.slice(1))}>drop first</button>
