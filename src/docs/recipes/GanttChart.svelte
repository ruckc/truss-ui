<script lang="ts">
	import { GanttChart, type GanttTask } from '@ruckc/truss-ui';

	const plan: GanttTask[] = [
		{ id: 'design', name: 'Design', start: '2026-11-02', end: '2026-11-13' },
		{ id: 'spec', name: 'Write the spec', start: '2026-11-02', end: '2026-11-06', progress: 100, parent: 'design' },
		{ id: 'mock', name: 'Mockups', start: '2026-11-09', end: '2026-11-13', progress: 60, parent: 'design', dependencies: [{ id: 'spec' }] },
		{ id: 'build', name: 'Build', start: '2026-11-16', end: '2026-12-04' },
		{ id: 'api', name: 'API', start: '2026-11-16', end: '2026-11-27', progress: 20, parent: 'build', dependencies: [{ id: 'mock' }] },
		{ id: 'ui', name: 'UI', start: '2026-11-18', end: '2026-12-04', progress: 5, parent: 'build', dependencies: [{ id: 'api', type: 'SS' }] },
		{ id: 'qa', name: 'QA', start: '2026-12-07', end: '2026-12-11', dependencies: [{ id: 'ui', type: 'FS' }] },
		{ id: 'launch', name: 'Launch', start: '2026-12-14', end: '2026-12-14', milestone: true, dependencies: [{ id: 'qa' }] }
	];
	let live = $state<GanttTask[]>(plan);
	let log = $state('Drag a bar, or focus a row and press Alt+Right.');

	const usage = `<script lang="ts">
  import { GanttChart, type GanttTask } from '@ruckc/truss-ui';

  let tasks = $state<GanttTask[]>([
    { id: 'design', name: 'Design', start: '2026-11-02', end: '2026-11-13' },          // has children: a summary
    { id: 'spec', name: 'Write the spec', start: '2026-11-02', end: '2026-11-06', progress: 100, parent: 'design' },
    { id: 'mock', name: 'Mockups', start: '2026-11-09', end: '2026-11-13', progress: 60, parent: 'design',
      dependencies: [{ id: 'spec' }] },                                                  // finish-to-start by default
    { id: 'ui', name: 'UI', start: '2026-11-18', end: '2026-12-04', dependencies: [{ id: 'api', type: 'SS' }] },
    { id: 'launch', name: 'Launch', start: '2026-12-14', end: '2026-12-14', milestone: true }
  ]);
<\/script>

<GanttChart
  bind:tasks
  zoom="week"
  today="2026-11-18"
  height="28rem"
  onchange={(task, patch) => api.save(task.id, patch)}
/>`;
</script>

<h2>Recipe: a project plan</h2>
<p>
	Give the chart your tasks and it lays out a table on the left and a time axis on the right. Dates are <code>YYYY-MM-DD</code>, <code>end</code> is the last day and is included,
	and <code>dependencies</code> lists the tasks this one waits for (the dependency's <code>type</code> is <code>FS</code> by default, or <code>SS</code>, <code>FF</code>, <code>SF</code>).
	A task that other tasks name as their <code>parent</code> is a summary: its bar spans its children, its progress is their duration-weighted average, and it collapses with the chevron
	(or with the left arrow key). Milestones are diamonds on their <code>start</code>.
</p>

<div class="demo">
	<GanttChart bind:tasks={live} today="2026-11-18" zoom="week" height="26rem" onchange={(t, p) => (log = `${t.name}: ${JSON.stringify(p)}`)} />
	<p class="log" aria-live="off">{log}</p>
</div>
<pre><code>{usage}</code></pre>

<h2>Editing</h2>
<p>
	Drag a bar to move it, drag either end to resize it, and drag the small triangle on a bar to set its progress. Dates snap to the zoom unit: a day at <code>day</code>, a week at <code>week</code>,
	30 days at <code>month</code> and 91 at <code>quarter</code> (override it with <code>snap</code>, in days). Progress snaps to 5%. A bar is never shorter than a day, summaries are not
	draggable (they follow their children), and <code>readonly</code> turns all editing off.
</p>
<p>
	Each finished edit calls <code>onchange(task, patch)</code> with the updated task and what changed: <code>{'{ start, end }'}</code> for a move or a resize, <code>{'{ progress }'}</code> for progress.
	The chart applies it to its own copy of <code>tasks</code> too, so bind the prop (as above) or apply the patch yourself and pass new tasks back.
</p>
<p>
	<strong>Dependencies are not scheduled by default.</strong> An arrow is only a drawing: moving a task never moves the tasks that depend on it, and the chart does not stop you
	from breaking a constraint. Set <code>autoSchedule</code> and a move or resize also pushes later every task that now starts or finishes too early for one of its dependencies, keeping its length,
	down the whole chain; each of those tasks gets its own <code>onchange</code> call. Nothing is ever pulled earlier. <code>ganttReschedule(tasks)</code> is the same function, exported.
</p>

<h2>Keyboard and screen readers</h2>
<p>
	The task table is a <code>treegrid</code>: one tab stop, then Up, Down, Home and End move between rows, Right opens a summary (or steps into its first child), Left closes it (or steps to its parent),
	and Enter or Space selects. Start and end dates and the duration are columns, so a screen reader reads them with the task; the timeline itself is hidden from assistive technology.
	With a row focused, <kbd>Alt</kbd>+<kbd>Left</kbd>/<kbd>Right</kbd> moves the task by one unit, <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>Left</kbd>/<kbd>Right</kbd> moves its end,
	<kbd>Alt</kbd>+<kbd>Ctrl</kbd>+<kbd>Left</kbd>/<kbd>Right</kbd> moves its start, and <kbd>Alt</kbd>+<kbd>Up</kbd>/<kbd>Down</kbd> changes the progress by 10%.
	Every edit, with the pointer or the keys, is announced in a polite live region (<q>Mockups: 2026-11-10 to 2026-11-14, 5 days, 60% complete</q>).
</p>

<h2>Table, zoom and large plans</h2>
<p>
	<code>columns</code> picks the table's columns: <code>name</code>, <code>start</code>, <code>end</code>, <code>duration</code>, <code>progress</code>, <code>dependencies</code>, each either a key or
	<code>{'{ key, label, width }'}</code>. The divider resizes the table (<code>bind:size</code>), the two panes scroll vertically together, and both headers stay put. The header has two tiers
	(month over day, month over week, year over month, year over quarter), the today marker is the browser's date unless you pass <code>today</code> (pass it for a server-rendered marker),
	and weekends are shaded wherever a day is at least 3px wide (so not at <code>quarter</code>). Plans of more than 100 visible rows render only the rows in view.
	The chart renders on the server with the table, the bars and the arrows in place; the zoom control and dragging need JavaScript.
</p>

<h2>Theming</h2>
<p>
	The chart follows the light and dark themes. Re-colour it with <code>--tr-gantt-bar</code>, <code>--tr-gantt-bar-border</code>, <code>--tr-gantt-progress</code>, <code>--tr-gantt-milestone</code>,
	<code>--tr-gantt-dep</code>, <code>--tr-gantt-today</code> and <code>--tr-gantt-weekend</code>.
</p>

<style>
	.demo { margin: 12px 0 16px; }
	.log { margin: 8px 0 0; color: var(--tr-on-surface-variant); font-size: 0.8125rem; }
</style>
