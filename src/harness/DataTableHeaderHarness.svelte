<script lang="ts">
	import { DataTable, type Column } from '#lib';

	type Row = { id: number; name: string; team: string; score: number };
	/** types: Column.dataType (Name string, Team geo with its own icon, Score number with an iconLabel, Id datetime). icons: Column.icon (+ iconLabel on Team); snippet: header snippet on Name; extra: headerExtra for comparison; plain: neither. */
	let { mode = 'icons' }: { mode?: 'icons' | 'snippet' | 'extra' | 'plain' | 'types' } = $props();

	const rows: Row[] = [
		{ id: 1, name: 'Alpha', team: 'Red', score: 3 },
		{ id: 2, name: 'Beta', team: 'Blue', score: 1 },
		{ id: 3, name: 'Gamma', team: 'Red', score: 2 }
	];
	const base: Column<Row>[] = [
		{ key: 'name', header: 'Name', width: 160, sortable: true },
		{ key: 'team', header: 'Team', width: 160, sortable: true },
		{ key: 'score', header: 'Score', width: 120, type: 'number' }
	];
	const columns = $derived(
		mode === 'icons'
			? base.map((c) => (c.key === 'name' ? { ...c, icon: 'search' as const } : c.key === 'team' ? { ...c, icon: 'info' as const, iconLabel: 'Text column' } : c))
			: mode === 'types'
				? [
						{ ...base[0], dataType: 'string' as const },
						{ ...base[1], dataType: 'geo' as const, icon: 'info' as const },
						{ ...base[2], type: undefined, dataType: 'number' as const, iconLabel: 'Count' },
						{ key: 'id' as const, header: 'Id', dataType: 'datetime' as const }
					]
				: base
	);
	let sort = $state<{ key: string; dir: 1 | -1 } | null>(null);
</script>

{#snippet custom(c: Column<Row>)}{#if c.key === 'name'}<em data-testid="hdr-custom">Full {c.header}</em>{:else}{c.header}{/if}{/snippet}
{#snippet extra(c: Column<Row>)}<span>{c.type ?? 'text'}</span>{/snippet}

<DataTable
	caption="Header" {columns} {rows} rowKey={(r) => String(r.id)} locale="en-US" bind:sort
	header={mode === 'snippet' ? custom : undefined}
	headerExtra={mode === 'extra' ? extra : undefined}
/>
<span data-testid="sort">{sort ? `${sort.key}:${sort.dir}` : 'none'}</span>
