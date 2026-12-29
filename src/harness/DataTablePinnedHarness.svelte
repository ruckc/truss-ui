<script lang="ts">
	import { DataTable, type Column } from '#lib';
	import { fn } from './kit';

	type Row = { id: number; name: string; team: string; a: string; b: string; c: string; d: string; e: string; f: string; g: string; h: string; status: string; act: string };
	/**
	 * Pinned columns (#436). `#` (60) and Name (140) pinned to the start, declared apart (Name after A and B) so their order shows the
	 * declaration order wins over position; Status (100) and Act (90) pinned to the end; nine 120px columns in between, so the 760px
	 * host scrolls sideways. `group`: groupBy team as headers or spans (`groupFn`: through a function). `edit`: Name and B are editable. `flexName`: Name has `flex`
	 * (with `fill`). `hide`: the hidden columns at mount. `pins: false` renders the same columns without `pinned`.
	 */
	let {
		count = 40, selectable = false, virtual = false, pagination = false, edit = false, fill = false, group = 'none', flexName = false, pins = true, filters = false, hostW = 760, hide = undefined, groupFn = false, labels = undefined
	}: { count?: number; selectable?: boolean; virtual?: boolean; pagination?: boolean; edit?: boolean; fill?: boolean; group?: 'none' | 'header' | 'span'; flexName?: boolean; pins?: boolean; filters?: boolean; hostW?: number; hide?: string[]; groupFn?: boolean; labels?: any } = $props();

	// svelte-ignore state_referenced_locally
	let rows = $state<Row[]>(Array.from({ length: count }, (_, i) => {
		const n = i + 1;
		return { id: n, name: `name-${n}`, team: ['red', 'green', 'blue'][Math.floor(i / 4) % 3], a: `a${n}`, b: `b${n}`, c: `c${n}`, d: `d${n}`, e: `e${n}`, f: `f${n}`, g: `g${n}`, h: `h${n}`, status: n % 2 ? 'open' : 'done', act: `act${n}` };
	}));
	const pin = (p: 'start' | 'end') => (pins ? { pinned: p } : {});
	const plain = (key: keyof Row & string, header: string): Column<Row> => ({ key, header, width: 120, ...(edit && key === 'b' ? { editable: true } : {}) });
	// svelte-ignore state_referenced_locally
	const columns: Column<Row>[] = [
		{ key: 'id', header: '#', width: 60, type: 'number', sortable: true, ...pin('start') },
		plain('a', 'A'),
		plain('team', 'Team'),
		{ key: 'name', header: 'Name', width: 140, sortable: true, filter: 'text', ...pin('start'), ...(flexName ? { flex: 1 } : {}), ...(edit ? { editable: true } : {}) },
		plain('b', 'B'),
		plain('c', 'C'),
		{ key: 'status', header: 'Status', width: 100, filter: 'select', ...pin('end') },
		plain('d', 'D'),
		plain('e', 'E'),
		plain('f', 'F'),
		{ key: 'act', header: 'Act', width: 90, ...pin('end') },
		plain('g', 'G'),
		plain('h', 'H')
	];
	let widths = $state<Record<string, number>>({});
	// svelte-ignore state_referenced_locally
	let hiddenColumns = $state<string[] | undefined>(hide);
	let selected = $state<string>();
	const com = fn('commit');
	function commit(row: Row, key: keyof Row & string, value: unknown) {
		com(row.id, key, value);
		(rows.find((r) => r.id === row.id) as Record<string, unknown>)[key] = value;
	}
</script>

<span data-testid="widths">{JSON.stringify(widths)}</span>
<span data-testid="hidden">{JSON.stringify(hiddenColumns ?? [])}</span>
<div data-testid="host" style="width:{hostW}px">
	<DataTable
		caption="Pinned table" {columns} {rows} rowKey={(r) => String(r.id)} {selectable} {virtual} {pagination} pageSize={10} columnMenu
		filterable={filters ? 'row' : false} maxHeight="320px" width={fill ? 'fill' : 'auto'} bind:widths bind:hiddenColumns bind:selected
		groupBy={group === 'none' ? undefined : groupFn ? (r) => r.team : 'team'} groupMode={group === 'span' ? 'span' : 'header'} oncommit={commit} {labels}
	/>
</div>
