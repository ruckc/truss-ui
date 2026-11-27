<script lang="ts">
	import { Dashboard, Input, Stat, type DashboardItem, type WidgetContext, type WidgetDef } from '@ruckc/truss-ui';

	const bars = [40, 65, 30, 80, 55, 70, 45];
	const tasks = [{ id: 1, text: 'Review the release notes' }, { id: 2, text: 'Rotate the staging keys' }, { id: 3, text: 'Triage new issues' }, { id: 4, text: 'Update the status page' }];
	let reloads = $state(0);

	// the registry: one entry per widget type; `render` is the body, `settings` an optional editor (derived, because the snippets are declared below)
	const registry: WidgetDef[] = $derived([
		{ type: 'stat', title: 'Active users', icon: 'users', description: 'One big number', render: stat, settings: statSettings, help: 'The value is edited in the settings. Dragging by the handle, or with the keyboard, moves the widget.', defaultSize: { w: 20, h: 9 }, defaultShape: '1x1', defaultSettings: { value: '2,300+' } },
		{ type: 'chart', title: 'Signups', icon: 'chart', description: 'A chart placeholder', render: chart, expandable: true, defaultSize: { w: 28, h: 14 }, defaultShape: '2x1', status: () => (reloads % 2 ? { error: 'The data source did not answer.' } : undefined), onretry: () => reloads++ },
		{ type: 'list', title: 'Tasks', icon: 'list', description: 'A short list', render: list, defaultSize: { w: 20, h: 14 }, defaultShape: '1x2', actions: [{ id: 'reload', label: 'Reload', icon: 'refresh', onselect: () => reloads++ }] }
	]);

	let unitLayout = $state<DashboardItem[]>([
		{ id: 'stat-1', type: 'stat', x: 0, y: 0, w: 20, h: 9, settings: { value: '2,300+' } },
		{ id: 'chart-1', type: 'chart', x: 20, y: 0, w: 28, h: 14 },
		{ id: 'list-1', type: 'list', x: 0, y: 9, w: 20, h: 14 }
	]);
	let slotLayout = $state<DashboardItem[]>([
		{ id: 'stat-1', type: 'stat', x: 0, y: 0, w: 1, h: 1, shape: '1x1', settings: { value: '2,300+' } },
		{ id: 'chart-1', type: 'chart', x: 1, y: 0, w: 2, h: 1, shape: '2x1' },
		{ id: 'list-1', type: 'list', x: 0, y: 1, w: 1, h: 2, shape: '1x2' }
	]);
	let editing = $state(true);

	const code = `const registry: WidgetDef[] = [
  { type: 'stat', title: 'Active users', icon: 'users', render: stat, settings: statSettings,
    help: 'Edited in the settings.', defaultSize: { w: 20, h: 9 }, defaultShape: '1x1' },
  { type: 'chart', title: 'Signups', render: chart, expandable: true, defaultSize: { w: 28, h: 14 }, defaultShape: '2x1',
    status: () => (failed ? { error: 'The data source did not answer.' } : undefined), onretry: reload }
];

<!-- unit grid: 16px cells, free sizes -->
<Dashboard mode="unit" unit={16} widgets={registry} bind:layout bind:editing persist="my-dashboard" />

<!-- preset slots: 1x1, 1x2 and 2x1 shapes, resizing cycles through them -->
<Dashboard mode="slots" shapes={['1x1', '1x2', '2x1']} slots={{ 0: { cols: 2, size: 160 }, 900: { cols: 4, size: 200 } }} widgets={registry} bind:layout />`;
	const fixedCode = `<!-- 4 slots of exactly 160px with an 8px gap: 664px wide, scrolls sideways in a narrower container -->
<Dashboard mode="slots" colWidth={160} gap={8} slots={{ 0: { cols: 4, size: 160 } }} widgets={registry} bind:layout />`;
	const shape = `[{ "id": "chart-1", "type": "chart", "x": 1, "y": 0, "w": 2, "h": 1, "shape": "2x1", "collapsed": false, "settings": null }]`;
	const widgetCode = `<Widget title="Tasks" icon="list" collapsible expandable help="Short help text" loading={busy} error={failed && 'Could not load'} onretry={load}>
  ...body...
</Widget>`;
</script>

{#snippet stat({ item }: WidgetContext)}
	<Stat value={(item.settings as { value?: string } | undefined)?.value ?? '0'} label="in the last 30 days" tone="primary" size="lg" />
{/snippet}
{#snippet statSettings({ item, update }: WidgetContext)}
	<Input label="Value" value={(item.settings as { value?: string } | undefined)?.value ?? ''} oninput={(e) => update({ value: e.currentTarget.value })} />
{/snippet}
{#snippet chart()}
	<div class="chart" role="img" aria-label="Placeholder bar chart of signups">
		{#each bars as b}<span style:height="{b}%"></span>{/each}
	</div>
{/snippet}
{#snippet list()}
	<ul class="tasks">
		{#each tasks as t (t.id)}<li>{t.text}</li>{/each}
	</ul>
{/snippet}

<h2>Recipe: the unit grid</h2>
<p>
	A fine grid: <code>unit</code> is the cell size in px, rows are one unit tall and the column count is the container width divided by the unit, so widgets snap to the unit in both
	axes. Turn on <strong>Edit layout</strong> to show the drag handles, then drag a widget by its handle (grid lines appear while you drag) or resize it from the bottom-right corner.
	With the keyboard, focus a widget, press <kbd>Enter</kbd> to pick it up, move it with the arrow keys, resize it with <kbd>Shift</kbd> plus the arrow keys, and drop with <kbd>Enter</kbd> or cancel with <kbd>Escape</kbd>.
	<strong>Add widget</strong> places a new widget in the first free space. Below 560px the dashboard becomes one column with move up and move down buttons.
</p>
<div class="demo wide">
	<Dashboard mode="unit" unit={16} widgets={registry} bind:layout={unitLayout} bind:editing persist="truss-docs-dashboard-unit" label="Unit grid dashboard" />
</div>
<pre><code>{code}</code></pre>

<h2>Recipe: preset slots</h2>
<p>
	A coarse grid of slots (columns and slot height per container width). Each widget has one of the allowed <code>shapes</code>: <code>1x1</code>, <code>1x2</code> (one wide, two tall) or <code>2x1</code>.
	Dragging moves a widget between slots and the others reflow or swap; resizing, by the corner handle or <kbd>Shift</kbd> plus the arrow keys, cycles through the shapes instead of free sizing.
</p>
<div class="demo wide">
	<Dashboard mode="slots" widgets={registry} bind:layout={slotLayout} {editing} toolbar={false} label="Preset slots dashboard" />
</div>

<h2>Recipe: fixed slot width</h2>
<p>
	By default slots stretch with the container. Give the slots dashboard a <code>colWidth</code> (px) and every slot is exactly that wide: the grid is
	<code>cols * colWidth + (cols - 1) * gap</code> px whatever its container, and widgets keep their pixel size when the window resizes. A container narrower than the grid scrolls it sideways
	(the grid has its own horizontal scroll area, so it works in a plain page and inside a scrolling panel alike); a wider one leaves free space after the grid. Dragging and resizing still snap to the
	slots when the area is scrolled, and holding a dragged widget near the left or right edge scrolls it. <code>cols</code> still comes from <code>slots</code> for the container width, so give narrow widths
	a small column count; below <code>phoneBelow</code> the dashboard falls back to the fluid single column. The unit grid is already a fixed pixel grid and ignores <code>colWidth</code>.
</p>
<pre><code>{fixedCode}</code></pre>
<p>
	With a tall dashboard the sideways scrollbar of that scroll area sits at the bottom of the grid. Pass <code>overflow="container"</code> and the grid does not scroll itself: it overflows into the nearest
	scrolling ancestor (your app's scroll area), whose scrollbar stays reachable, and dragging, resizing, edge auto-scroll and keyboard moves work against that ancestor.
</p>

<h2>Recipe: breakpoints and attributes</h2>
<p>
	The container's width, not the viewport's, decides the layout: <code>slots</code> and <code>phoneBelow</code> are compared with the width of the element the dashboard sits in (and, in the underlying
	<code>GridLayout</code>, so are <code>breakpoints</code>). An app that mirrored these as viewport media queries should switch to container queries or drop them.
	Rest attributes (<code>data-testid</code>, <code>id</code>, <code>class</code>, <code>aria-*</code>) go to the dashboard's root; <code>class</code> is merged with the internal classes, and <code>label</code> wins over an
	<code>aria-label</code> attribute. <code>gridAttrs</code> puts attributes on the grid under the widgets, e.g. <code>gridAttrs={'{{ "data-testid": "board" }}'}</code>.
</p>

<h2>Recipe: the layout is JSON</h2>
<p>
	<code>layout</code> is a bindable array of <code>{'{ id, type, x, y, w, h, shape?, collapsed?, settings? }'}</code>. Serialise it yourself, or give the dashboard a <code>persist</code> key to keep it in localStorage.
	In slots mode <code>shape</code> is the source of truth and <code>w</code> and <code>h</code> follow it.
</p>
<pre><code>{shape}</code></pre>

<h2>Recipe: the Widget wrapper on its own</h2>
<p>
	<code>Widget</code> is the panel the dashboard wraps each item in: a labelled region with a header (title, icon, subtitle, actions) and a body with loading, error (with retry) and empty states.
	Actions collapse into an overflow menu when the widget is narrower than <code>compactBelow</code>.
</p>
<pre><code>{widgetCode}</code></pre>

<style>
	.wide { max-width: 100%; }
	.chart { height: 100%; min-height: 60px; display: flex; align-items: flex-end; gap: 6px; }
	.chart span { flex: 1; background: var(--tr-primary); border-radius: 3px 3px 0 0; opacity: 0.8; }
	.tasks { margin: 0; padding-left: 18px; line-height: 1.6; }
</style>
