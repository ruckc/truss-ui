<script lang="ts">
	import { DataTable, type Column, type ColumnFilters, type DataTableQuery, type SortState } from '#lib';
	import { fn } from './kit';

	/**
	 * #414: a remote DataTable backed by a fake server of `count` rows. `onquery` "fetches" the page after `delay` ms (stale meanwhile) and
	 * sets `rows` and `total`. `withTotal: false` passes no `total` (the old remote behaviour: every row handed over, paged locally).
	 * `virtual` renders a continuous virtual list that appends pages (`onloadmore`). `startStale: false` starts with `stale` unset (the app
	 * sets it inside `onquery`); `startFilters` seeds the filters; the restore button puts back a filter and page 3 at once (a back navigation).
	 * `preload`: rows and the total are already there at mount (from a `load` function), and `onquery` skips its first call when it asks for
	 * `startPage` (the data the app already has). `filterRow` turns on the table's filter row.
	 * `clearRows`: `onquery` empties `rows` at once, before fetching; `noStale`: `onquery` never sets `stale`.
	 */
	let { count = 95, withTotal = true, virtual = false, startPage = 1, delay = 40, pageSize: size = 10, startStale = true, startFilters = {}, preload = false, clearRows = false, noStale = false, filterRow = false }: {
		count?: number; withTotal?: boolean; virtual?: boolean; startPage?: number; delay?: number; pageSize?: number; startStale?: boolean; startFilters?: ColumnFilters;
		preload?: boolean; clearRows?: boolean; noStale?: boolean; filterRow?: boolean;
	} = $props();

	type Row = { id: number; name: string; team: string };
	const teams = ['red', 'blue', 'green'];
	// svelte-ignore state_referenced_locally
	const all: Row[] = Array.from({ length: count }, (_, i) => ({ id: i + 1, name: `item-${String(i + 1).padStart(3, '0')}`, team: teams[i % 3] }));
	const columns: Column<Row>[] = [
		{ key: 'id', header: '#', width: 70, type: 'number', sortable: true },
		{ key: 'name', header: 'Name', width: 160, sortable: true, filter: 'text' },
		{ key: 'team', header: 'Team', width: 120 }
	];

	function serve(filters: ColumnFilters, sort: SortState, search: string) {
		let out = all.filter((r) => (!filters.name || r.name.includes(String(filters.name))) && (!search || r.name.includes(search) || r.team.includes(search)));
		if (sort) out = [...out].sort((a, b) => (a[sort.key as keyof Row] > b[sort.key as keyof Row] ? sort.dir : -sort.dir));
		return out;
	}

	// svelte-ignore state_referenced_locally
	let page = $state(startPage);
	// svelte-ignore state_referenced_locally
	let pageSize = $state(size);
	// svelte-ignore state_referenced_locally
	let rows = $state<Row[]>(preload ? all.slice(0, size) : []);
	// svelte-ignore state_referenced_locally
	let total = $state<number | undefined>(withTotal ? (preload ? count : 0) : undefined);
	// svelte-ignore state_referenced_locally
	let skip = preload;
	// svelte-ignore state_referenced_locally
	let stale = $state(startStale);
	let loading = $state(false);
	let hasMore = $state(false);
	// svelte-ignore state_referenced_locally
	let filters = $state<ColumnFilters>(startFilters);
	let sort = $state<SortState>(null);
	let search = $state('');
	let calls = $state(0);
	let last: DataTableQuery | undefined;
	let timer: ReturnType<typeof setTimeout>;
	const record = fn('query');

	function onquery(q: DataTableQuery) {
		calls++;
		last = q;
		record(q);
		if (skip) { skip = false; if (q.page === startPage) return; }
		if (clearRows) rows = [];
		if (!noStale) stale = true;
		clearTimeout(timer);
		timer = setTimeout(() => {
			const hit = serve(q.filters, q.sort, q.search);
			if (virtual) {
				rows = hit.slice(0, q.pageSize);
				hasMore = hit.length > rows.length;
			} else if (withTotal) rows = hit.slice((q.page - 1) * q.pageSize, q.page * q.pageSize);
			else rows = hit;
			total = withTotal ? hit.length : undefined;
			stale = false;
		}, delay);
	}
	function onloadmore() {
		if (!last) return;
		const q = last;
		loading = true;
		setTimeout(() => {
			const hit = serve(q.filters, q.sort, q.search);
			rows = [...rows, ...hit.slice(rows.length, rows.length + q.pageSize)];
			hasMore = hit.length > rows.length;
			loading = false;
		}, delay);
	}
</script>

<div data-testid="info">page={page} pageSize={pageSize} calls={calls} total={total ?? 'none'} rows={rows.length}</div>
<button type="button" data-testid="set-page-3" onclick={() => (page = 3)}>page 3</button>
<button type="button" data-testid="size-25" onclick={() => (pageSize = 25)}>25 per page</button>
<button type="button" data-testid="filter-item-00" onclick={() => (filters = { name: 'item-00' })}>filter</button>
<button type="button" data-testid="restore" onclick={() => { filters = { name: 'item-0' }; page = 3; }}>restore</button>
<DataTable
	caption="Remote"
	{columns}
	{rows}
	rowKey={(r) => String(r.id)}
	remote
	total={withTotal ? total : undefined}
	bind:page
	bind:pageSize
	bind:filters
	bind:sort
	bind:search
	searchable
	filterable={filterRow}
	{stale}
	{onquery}
	pagination={!virtual}
	{virtual}
	{hasMore}
	{loading}
	onloadmore={virtual ? onloadmore : undefined}
	maxHeight="320px"
	filterDelay={0}
/>
