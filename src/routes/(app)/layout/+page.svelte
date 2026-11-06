<script lang="ts">
	import { Tabs, Accordion, SplitPane, DataTable, Badge, Button } from '#lib';
	import type { Column } from '#lib';

	type Row = { id: string; host: string; region: string; state: 'up' | 'down' | 'drain'; cpu: number; kids?: Row[] };
	const rows: Row[] = Array.from({ length: 24 }, (_, i) => ({
		id: `h${i}`, host: `node-${String(i + 1).padStart(2, '0')}`, region: ['us-east', 'eu-west', 'ap-south'][i % 3],
		state: (['up', 'up', 'drain', 'down'] as const)[i % 4], cpu: 10 + ((i * 29) % 85)
	}));
	const columns: Column<Row>[] = [
		{ key: 'host', header: 'Host', width: 140, sortable: true },
		{ key: 'region', header: 'Region', width: 120, sortable: true },
		{ key: 'state', header: 'State', width: 100, sortable: true },
		{ key: 'cpu', header: 'CPU %', width: 90, align: 'end', sortable: true }
	];
	const tone = { up: 'success', down: 'danger', drain: 'warning' } as const;

	let tab = $state('overview');
	let open = $state<string[]>(['a']);
	let checked = $state<string[]>([]);
	let active = $state<string>();
	let size = $state(40);
</script>

<div class="pg">
	<header><h1>Layout &amp; data</h1><a href="/">← Console</a></header>

	<h2>Tabs</h2>
	<Tabs bind:value={tab} tabs={[
		{ id: 'overview', label: 'Overview', icon: 'info' }, { id: 'logs', label: 'Logs', icon: 'search' },
		{ id: 'settings', label: 'Settings', icon: 'cog' }, { id: 'off', label: 'Disabled', disabled: true }
	]}>
		{#snippet panel(id)}
			{#if id === 'overview'}<p>Overview panel. Arrow keys / Home / End move between tabs.</p>
			{:else if id === 'logs'}<p>Logs panel (rendered lazily).</p>
			{:else}<p>Settings panel.</p>{/if}
		{/snippet}
	</Tabs>

	<h2>Pill tabs</h2>
	<Tabs variant="pill" tabs={[{ id: 'a', label: 'Day' }, { id: 'b', label: 'Week' }, { id: 'c', label: 'Month' }]}>
		{#snippet panel(id)}<p>Range: {id}</p>{/snippet}
	</Tabs>

	<h2>Accordion</h2>
	<Accordion multiple bind:open items={[{ id: 'a', title: 'Networking' }, { id: 'b', title: 'Storage' }, { id: 'c', title: 'Danger zone' }]}>
		{#snippet body(id)}<p style="margin:0">Details for <strong>{id}</strong>. Open: {open.join(', ') || 'none'}.</p>{/snippet}
	</Accordion>

	<h2>Split panes (nested, drag or use arrow keys; double-click resets)</h2>
	<div class="split">
		<SplitPane bind:size defaultSize={40} minFirst={180} minSecond={240}>
			{#snippet first()}
				<div class="pad"><strong>Navigator</strong><p>{Math.round(size)}% wide</p></div>
			{/snippet}
			{#snippet second()}
				<SplitPane orientation="vertical" defaultSize={60}>
					{#snippet first()}<div class="pad"><strong>Editor</strong><p>Top pane</p></div>{/snippet}
					{#snippet second()}<div class="pad"><strong>Console</strong><p>Bottom pane</p></div>{/snippet}
				</SplitPane>
			{/snippet}
		</SplitPane>
	</div>

	<h2>Data table — selection, column menu, tree, resize, sort, frozen header</h2>
	<DataTable caption="Hosts" {columns} {rows} rowKey={(r) => r.id} selectable columnMenu bind:checked bind:selected={active} pageSize={8} maxHeight="340px">
		{#snippet toolbar()}
			<Button size="sm" variant="tonal" intent="danger" disabled={!checked.length} icon="cross" onclick={() => (checked = [])}>Drain {checked.length || ''}</Button>
		{/snippet}
		{#snippet cell(row, col)}
			{#if col.key === 'state'}<Badge intent={tone[row.state]}>{row.state}</Badge>{:else}{row[col.key]}{/if}
		{/snippet}
	</DataTable>
</div>

<style>
	.pg { max-width: 960px; margin: 0 auto; padding: 24px 16px 96px; }
	header { display: flex; justify-content: space-between; align-items: center; }
	header a { color: var(--tr-primary); font-weight: 600; text-decoration: none; }
	h1 { font-size: var(--tr-text-xl); }
	h2 { font-size: var(--tr-text-sm); text-transform: uppercase; letter-spacing: 0.06em; color: var(--tr-on-surface-variant); margin: 32px 0 12px; }
	.split { height: 280px; }
	.pad { padding: 12px; }
	.pad p { margin: 4px 0 0; color: var(--tr-on-surface-variant); }
</style>
