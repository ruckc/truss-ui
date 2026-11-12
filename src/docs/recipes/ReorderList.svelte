<script lang="ts">
	import { ReorderList, Button } from '@ruckc/truss-ui';

	let modes = $state([{ id: 'code', label: 'Code' }, { id: 'ask', label: 'Ask' }, { id: 'plan', label: 'Plan' }]);
	let selected = $state('ask');

	let chats = $state([{ id: 'c1', label: 'Planning the release with a very long title that truncates', note: 'Drafted the changelog and the rollout checklist', at: '2h' }, { id: 'c2', label: 'Bug triage', note: 'Three open questions', at: '1d' }]);
	let chat = $state('c1');

	const listCode = `<ReorderList items={chats} bind:selected={chat} reorderable={false} actionsOn="hover" label="Conversations"
  getDescription={(c) => c.note} getMeta={(c) => c.at}>
  {#snippet actions(c)}<Button size="sm" aria-label={'Delete ' + c.label} onclick={() => remove(c.id)}>Delete</Button>{/snippet}
</ReorderList>`;
	const code = `<ReorderList items={modes} bind:selected label="Modes"
  onreorder={(from, to) => { const m = [...modes]; m.splice(to, 0, ...m.splice(from, 1)); modes = m; }}>
  {#snippet item(m)}{m.label}{/snippet}
</ReorderList>`;
</script>

<h2>Recipe: pick and reorder</h2>
<p>
	Click a row to pick it (<code>aria-current="true"</code>). Reorder with <kbd>Alt</kbd>+<kbd>Up</kbd> / <kbd>Alt</kbd>+<kbd>Down</kbd> on the focused row, the move buttons, or by dragging the handle;
	each move is announced in a live region. The list is controlled: apply <code>onreorder(from, to)</code> to your array. Arrow keys move focus between rows.
</p>
<div class="demo">
	<ReorderList items={modes} bind:selected label="Modes" onreorder={(from, to) => { const m = [...modes]; m.splice(to, 0, ...m.splice(from, 1)); modes = m; }}>
		{#snippet item(m)}{m.label}{/snippet}
	</ReorderList>
	<p>Selected: <code>{selected}</code></p>
</div>
<pre><code>{code}</code></pre>

<h2>Recipe: selectable rows with actions</h2>
<p>
	<code>reorderable=&#123;false&#125;</code> makes a plain selectable list. Rows show a label, a description and meta text, all truncating. <code>actions</code> adds trailing buttons
	outside the pick button, so they are their own Tab stops and never select the row. <code>actionsOn="hover"</code> shows them on hover or focus with a mouse; touch always shows them.
</p>
<div class="demo">
	<ReorderList items={chats} bind:selected={chat} reorderable={false} actionsOn="hover" label="Conversations" getDescription={(c) => c.note} getMeta={(c) => c.at}>
		{#snippet actions(c)}<Button size="sm" aria-label={`Delete ${c.label}`} onclick={() => (chats = chats.filter((x) => x.id !== c.id))}>Delete</Button>{/snippet}
	</ReorderList>
</div>
<pre><code>{listCode}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
