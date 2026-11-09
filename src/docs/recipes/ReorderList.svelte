<script lang="ts">
	import { ReorderList } from '@ruckc/truss-ui';

	let modes = $state([{ id: 'code', label: 'Code' }, { id: 'ask', label: 'Ask' }, { id: 'plan', label: 'Plan' }]);
	let selected = $state('ask');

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

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
