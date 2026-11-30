<script lang="ts">
	import { Tabs, Accordion, SplitPane, GridLayout, Switch, DataTable, Badge, Button } from '#lib';
	import type { Column, GridItem } from '#lib';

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
	let nativeOpen = $state<string[]>(['q1']);
	let checked = $state<string[]>([]);
	let active = $state<string>();
	let size = $state(40);
	let editable = $state(true);
	let pitchDash = $state<GridItem[]>([{ id: 'one', x: 0, y: 0, w: 12, h: 8 }, { id: 'two', x: 12, y: 0, w: 16, h: 6 }, { id: 'far', x: 56, y: 10, w: 20, h: 6 }]);
	let fixedDash = $state<GridItem[]>([{ id: 'one', x: 0, y: 0, w: 2, h: 2 }, { id: 'two', x: 2, y: 0, w: 3, h: 1 }, { id: 'three', x: 2, y: 1, w: 3, h: 1 }]);
	let dash = $state<GridItem[]>([
		{ id: 'cpu', x: 0, y: 0, w: 4, h: 2, minW: 2 }, { id: 'mem', x: 4, y: 0, w: 4, h: 2, minW: 2 }, { id: 'net', x: 8, y: 0, w: 4, h: 2, minW: 2 },
		{ id: 'log', x: 0, y: 2, w: 8, h: 3, minW: 3, minH: 2 }, { id: 'alerts', x: 8, y: 2, w: 4, h: 3, static: true }
	]);
	const stat: Record<string, [string, string]> = { cpu: ['CPU', '42%'], mem: ['Memory', '6.1 GB'], net: ['Network', '120 Mb/s'], log: ['Recent events', 'deploy 1.4.2 finished'], alerts: ['Alerts (pinned)', '0 firing'] };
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

	<h2>Accordion, native &lt;details&gt; (works without JavaScript; find-in-page opens items)</h2>
	<div data-testid="native-acc">
		<Accordion native bind:open={nativeOpen} items={[{ id: 'q1', title: 'Can it tell me if my piano needs tuning?' }, { id: 'q2', title: 'Does it work offline?' }]}>
			{#snippet body(id)}<p style="margin:0">Answer for <strong>{id}</strong>.</p>{/snippet}
		</Accordion>
	</div>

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

	<h2>Grid layout (drag, resize from the corner, or Enter then arrows; Shift+arrows resize)</h2>
	<Switch bind:checked={editable}>Edit layout</Switch>
	<div class="dash">
		<GridLayout bind:items={dash} {editable} breakpoints={{ 0: 2, 560: 12 }} label="Dashboard">
			{#snippet tile({ item })}
				<div class="stat" data-static={item.static || undefined}>
					<strong>{stat[item.id][0]}</strong>
					<span>{stat[item.id][1]}</span>
					<small>{item.w} × {item.h} at {item.x},{item.y}</small>
				</div>
			{/snippet}
		</GridLayout>
	</div>

	<h2>Grid layout with a fixed column width (colWidth)</h2>
	<p>
		<code>colWidth</code> makes every column exactly that many px wide, so tiles keep their size when the window resizes: the grid is <code>cols * colWidth + (cols - 1) * gap</code> px wide
		(here 6 × 120 + 5 × 8 = 760). GridLayout wraps the grid in its own horizontal scroll area, so a narrower container scrolls it sideways (dragging near an edge scrolls too, and drags and
		resizes keep snapping to the columns) and a wider one leaves space after it. With <code>breakpoints</code> the container's width decides the column count and the fixed width applies only
		while it yields the full <code>cols</code>; below that the grid is fluid again.
	</p>
	<p>
		<strong>Breakpoints measure the container, not the viewport.</strong> Since 1.50 the widths in <code>breakpoints</code> are compared with the width of the element the grid sits in, so a grid in
		a sidebar or a resized panel changes its column count when that element resizes, not when the window does. An app that mirrored the breakpoints as viewport media queries (<code>@media (min-width: ...)</code>)
		should switch those to container queries (<code>@container</code>) or drop them.
	</p>
	<p>
		<strong>Tall dashboards.</strong> The scrollbar of the grid's own scroll area sits at the bottom of the grid, out of reach when the grid is taller than the window. Set <code>overflow="container"</code>
		and the grid does not scroll itself: it overflows into the nearest scrolling ancestor, so your app's scroll area (usually the one that scrolls both ways) provides the scrollbar. Dragging, resizing,
		edge auto-scroll and keyboard moves then work against that ancestor, or the document when none scrolls. A sticky scrollbar pinned to the window's bottom edge is not offered: a native scrollbar cannot be
		made sticky, and a proxy strip kept in sync with the scroll area would be a duplicate control for keyboard and screen reader users and would shift the layout, so <code>overflow="container"</code> is the supported answer.
	</p>
	<p>
		<code>GridLayout</code> forwards rest attributes (<code>data-testid</code>, <code>id</code>, <code>class</code>, <code>aria-*</code>...) to its outermost element, the labelled <code>role="group"</code> that wraps the grid.
		<code>class</code> is merged with the internal classes. The accessible name is <code>label</code> if given, otherwise an <code>aria-label</code> attribute, otherwise <code>labels.layout</code>; the keyboard help
		(<code>aria-describedby</code>) and <code>role</code> are built in and cannot be overridden.
	</p>
	<div class="dash">
		<GridLayout bind:items={fixedDash} {editable} cols={6} colWidth={120} gap={8} rowHeight={72} guides="edit" breakpoints={{ 0: 1, 560: 6 }} label="Fixed width dashboard">
			{#snippet tile({ item })}
				<div class="stat"><strong>{item.id}</strong><small>{item.w} × {item.h} at {item.x},{item.y}</small></div>
			{/snippet}
		</GridLayout>
	</div>

	<h2>Grid layout as a fixed-pitch canvas (pitch)</h2>
	<p>
		<code>pitch={'{16}'}</code> makes every cell 16 px square with no gap, so a tile keeps its pixel box at every window size: the visible column count is the container width divided by 16
		(<code>data-cols</code>, <code>visibleCols</code>, <code>oncolschange</code>), tiles are never clamped to it (the canvas widens and scrolls sideways instead), and nothing floats up
		(<code>compact</code> defaults to <code>none</code>: an overlap pushes tiles down, cascading). Arrow keys move a picked-up tile one cell, <kbd>Shift</kbd> plus arrows move it 4 (<code>keyStep</code>),
		<kbd>Alt</kbd> plus arrows resize it. Below <code>stackBelow</code> (768 px by default, 480 here) it stacks in one read-only column.
	</p>
	<div class="dash pitch">
		<GridLayout bind:items={pitchDash} {editable} pitch={16} stackBelow={480} overflow="container" guides="edit" label="Pitch canvas">
			{#snippet tile({ item })}
				<div class="inset"><div class="stat"><strong>{item.id}</strong><small>{item.w} × {item.h} at {item.x},{item.y}</small></div></div>
			{/snippet}
		</GridLayout>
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
	.dash { margin-top: 12px; }
	.stat { display: flex; flex-direction: column; gap: 4px; padding: 12px; background: var(--tr-surface-container-low, var(--tr-surface)); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); overflow: hidden; }
	.stat[data-static] { background: var(--tr-surface-container); }
	.stat span { font-size: var(--tr-text-xl); font-weight: 600; }
	.stat small { color: var(--tr-on-surface-variant); margin-top: auto; }
	.pitch { height: 280px; overflow: auto; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
	.inset { height: 100%; padding: 4px; box-sizing: border-box; }
	.inset .stat { height: 100%; box-sizing: border-box; }
	.pad { padding: 12px; }
	.pad p { margin: 4px 0 0; color: var(--tr-on-surface-variant); }
</style>
