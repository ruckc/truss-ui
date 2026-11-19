<script lang="ts">
	const usage = `<script lang="ts">
  import { KanbanBoard, type KanbanColumn, type KanbanMove } from '@ruckc/truss-ui';

  type Task = { id: string; title: string; assignee?: string };
  let columns = $state<KanbanColumn<Task>[]>([
    { id: 'todo', title: 'To do', items: [{ id: 't1', title: 'Write the spec' }] },
    { id: 'doing', title: 'Doing', limit: 3, items: [] },
    { id: 'done', title: 'Done', items: [] }
  ]);
  let collapsed = $state<string[]>([]);

  async function moved(m: KanbanMove<Task>) {
    // columns already holds the result: persist it
    await api.moveTask(m.key, { column: m.to, index: m.toIndex });
  }
<\/script>

<KanbanBoard bind:columns bind:collapsed label="Sprint board" onmove={moved} style="height: 70vh">
  {#snippet card(task, column)}
    <strong>{task.title}</strong>
    {#if task.assignee}<small>{task.assignee}</small>{/if}
  {/snippet}
</KanbanBoard>`;
	const rules = `<KanbanBoard
  bind:columns
  strictLimits                     // refuse a move into a column at its limit
  canMove={(m) => m.to !== 'done' || m.item.reviewed}   // veto one move (called while dragging: keep it pure)
>`;
</script>

<h2>Recipe: a sprint board</h2>
<p>
	<code>columns</code> is plain data and bindable: a move writes a new array (the cards are not copied) and calls <code>onmove</code> with <code>{'{ item, key, from, to, fromIndex, toIndex }'}</code>.
	Cards are <code>li</code> elements with a roving tab stop; give the <code>card</code> snippet any content (buttons and links in it stay clickable and never start a drag).
	Give the board a height with <code>style</code> or <code>class</code> to make each column scroll inside it; without one the columns grow.
</p>
<pre><code>{usage}</code></pre>

<h2>Moving cards</h2>
<ul>
	<li><b>Pointer:</b> drag a card (on a touch screen, its grip) between or within columns. The target column outlines and a line shows where the card will land; Escape cancels; the board scrolls sideways at its edges. It uses the shared drag-and-drop module (<code>startPayloadDrag</code>, <code>registerDropZone</code>).</li>
	<li><b>Keyboard:</b> arrow keys move focus between cards (Home / End within a column). <kbd>Ctrl</kbd>+<kbd>X</kbd> cuts the focused card, <kbd>Ctrl</kbd>+<kbd>V</kbd> pastes it before the focused card (<kbd>Shift</kbd> after it), or from a column's collapse button at the end of that column. <kbd>Alt</kbd>+arrows move it one step. Every move is announced in the page's polite live region.</li>
	<li><b>WIP limits:</b> a column's <code>limit</code> shows <code>count/limit</code> and turns warning at the limit and danger above it. Limits advise by default; <code>strictLimits</code> refuses moves into a full column, and <code>canMove</code> refuses any single move.</li>
	<li><b>Collapsing:</b> each column has a button that folds it into a narrow rail; <code>collapsed</code> holds the folded ids (bindable). A folded column still accepts drops, at its end.</li>
</ul>
<pre><code>{rules}</code></pre>
<p>On a narrow screen the columns keep a minimum width and the board scrolls horizontally with scroll snapping.</p>
