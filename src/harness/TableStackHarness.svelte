<script lang="ts">
	import { Button, DataTable, MenuButton, Table, type Column, type MenuEntry } from '#lib';
	import { fn } from './kit';

	type Row = { id: number; name: string; status: string; owner: string; updated: string; notes: string; team: string };
	/**
	 * Stacked rows (#449) for Table and DataTable. The host is `hostW` px wide inside the 1100px viewport, so a test moves the container
	 * across `stackBelow` without touching the viewport. Columns: Name (title, sortable), Status and Owner (secondary, labelled), Updated
	 * (secondary, sortable), Notes (hidden), Actions (an Edit icon button and a ⋯ MenuButton, destructive Delete last after a divider).
	 */
	let {
		kind = 'datatable', hostW = 360, stackBelow = 560, count = 4, selectable = false, labelled = true, group = 'none', edit = false, virtual = false, filterable = false,
		pinned = false, pagination = false, noTitle = false, dir = undefined, labels = undefined, pad = false, initialSort = undefined, fewCols = false, role = undefined
	}: {
		kind?: 'table' | 'datatable'; hostW?: number; stackBelow?: number; count?: number; selectable?: boolean; labelled?: boolean; group?: 'none' | 'header' | 'span'; edit?: boolean; virtual?: boolean;
		filterable?: boolean; pinned?: boolean; pagination?: boolean; noTitle?: boolean; dir?: 'ltr' | 'rtl'; labels?: any;
		/** DataTable: a 16px padding on the table's root (the container query measures its content box). */ pad?: boolean;
		/** DataTable: the sort at mount. */ initialSort?: { key: string; dir: 1 | -1 };
		/** Table: only the first three columns. */ fewCols?: boolean;
		/** Table: an explicit role on the table. */ role?: string;
	} = $props();

	// svelte-ignore state_referenced_locally
	let rows = $state<Row[]>(Array.from({ length: count }, (_, i) => ({
		id: i + 1, name: `Project ${String.fromCharCode(65 + i)}`, status: i % 2 ? 'Draft' : 'Live', owner: ['Ada', 'Grace', 'Linus'][i % 3], updated: `2026-0${(i % 9) + 1}-1${i % 10}`, notes: `note ${i + 1}`, team: i < 2 ? 'Core' : 'Apps'
	})));
	const editFn = fn('edit');
	const menuFn = fn('menu');
	const more = (r: Row): MenuEntry[] => [
		{ label: 'Duplicate', icon: 'copy', onselect: () => menuFn('duplicate', r.id) },
		{ label: 'Share', icon: 'share', onselect: () => menuFn('share', r.id) },
		{ divider: true },
		{ label: 'Delete', icon: 'trash', danger: true, onselect: () => menuFn('delete', r.id) }
	];
	const com = fn('commit');
	function oncommit(row: Row, key: keyof Row & string, value: unknown) {
		com(row.id, key, value);
		(rows.find((r) => r.id === row.id) as Record<string, unknown>)[key] = value;
	}
	// svelte-ignore state_referenced_locally
	const columns: Column<Row>[] = [
		{ key: 'name', header: 'Name', sortable: true, width: 180, ...(noTitle ? {} : { stack: 'title' as const }), ...(edit ? { editable: true } : {}), ...(pinned ? { pinned: 'start' as const } : {}), ...(filterable ? { filter: 'text' as const } : {}) },
		...(group === 'span' ? [{ key: 'team' as const, header: 'Team', width: 100 }] : []),
		{ key: 'status', header: 'Status', stackLabel: labelled, width: 120 },
		{ key: 'owner', header: 'Owner', stack: 'secondary', stackLabel: labelled, width: 120 },
		{ key: 'updated', header: 'Updated', type: 'date', sortable: true, width: 140 },
		{ key: 'notes', header: 'Notes', stack: 'hidden', width: 200 },
		{ key: 'id', header: 'Actions', stack: 'action', width: 110, cell: acts, ...(pinned ? { pinned: 'end' as const } : {}) }
	];
	// svelte-ignore state_referenced_locally
	let sort = $state<{ key: string; dir: 1 | -1 } | null>(initialSort ?? null);
	let checked = $state<string[]>([]);
	/** The row whose Edit is working: its button is soft disabled (loading + focusableWhenDisabled), so it keeps keyboard focus. */
	let busy = $state<number>();
</script>

{#snippet acts(r: Row)}
	<span class="acts">
		<Button size="sm" variant="minimal" icon="edit" aria-label="Edit {r.name}" data-testid="edit-{r.id}" loading={busy === r.id} focusableWhenDisabled onclick={(e: MouseEvent) => { e.stopPropagation(); editFn(r.id); busy = r.id; }} />
		<MenuButton size="sm" variant="minimal" iconOnly icon="more" label="More actions for {r.name}" items={more(r)} data-testid="more-{r.id}" />
	</span>
{/snippet}

<span data-testid="sort">{sort ? JSON.stringify(sort) : "unsorted"}</span>
<span data-testid="checked">{JSON.stringify(checked)}</span>
<div data-testid="host" style="width:{hostW}px" {dir}>
	{#if kind === 'table'}
		<Table caption="Projects" {stackBelow} {role} columns={[{ header: 'Name', stack: noTitle ? undefined : 'title' }, { header: 'Status', stackLabel: labelled }, { header: 'Owner', stackLabel: labelled }, ...(fewCols ? [] : ['Updated', { header: 'Notes', stack: 'hidden' as const }, { header: 'Actions', stack: 'action' as const }])]}>
			{#each rows as r (r.id)}
				<tr data-testid="row-{r.id}"><td>{r.name}</td><td>{r.status}</td><td>{r.owner}</td><td>{r.updated}</td><td>{r.notes}</td><td>{@render acts(r)}</td></tr>
			{/each}
		</Table>
	{:else}
		<DataTable
			caption="Projects" class={pad ? 'padded' : undefined} {columns} {rows} rowKey={(r) => String(r.id)} {stackBelow} {selectable} {virtual} {pagination} pageSize={3} maxHeight="600px" {labels}
			filterable={filterable ? 'row' : false} groupBy={group === 'none' ? undefined : 'team'} groupMode={group === 'span' ? 'span' : 'header'} {oncommit} bind:sort bind:checked
		/>
	{/if}
</div>

<style>
	.acts { display: inline-flex; gap: 2px; }
	[data-testid='host'] :global(.padded) { box-sizing: border-box; padding: 16px; }
</style>
