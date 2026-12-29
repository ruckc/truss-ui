<script lang="ts">
	import { Button, MenuButton, Tree, type TreeNode } from '@ruckc/truss-ui';

	// a map's layer panel: one level of groups, a tri-state box per group, drag a layer into or out of a group
	let layers = $state<TreeNode[]>([
		{ id: 'base', label: 'Base maps', children: [{ id: 'streets', label: 'Streets' }, { id: 'imagery', label: 'Imagery' }] },
		{ id: 'ops', label: 'Operations', children: [{ id: 'units', label: 'Units' }, { id: 'routes', label: 'Supply routes and checkpoints along the river valley' }, { id: 'zones', label: 'Restricted zones' }] },
		{ id: 'sketch', label: 'Sketch' }
	]);
	let visible = $state<string[]>(['streets', 'units', 'routes']);
	let expanded = $state<string[]>(['base', 'ops']);
	let editing = $state<string>();
	const unsaved = new Set(['units', 'sketch']);
	let last = $state('');

	/** Take `id` out of wherever it is; returns it. */
	function detach(list: TreeNode[], id: string): TreeNode | undefined {
		for (const [i, n] of list.entries()) {
			if (n.id === id) return list.splice(i, 1)[0];
			const found = n.children && detach(n.children, id);
			if (found) return found;
		}
	}
	function move(sources: TreeNode[], target: TreeNode, position: 'before' | 'after' | 'inside') {
		const next = $state.snapshot(layers) as TreeNode[];
		const moved = sources.map((s) => detach(next, s.id)!);
		if (position === 'inside') {
			const group = next.find((g) => g.id === target.id)!;
			group.children = [...(group.children ?? []), ...moved];
		} else {
			const home = next.find((g) => g.children?.some((c) => c.id === target.id))?.children ?? next;
			home.splice(home.findIndex((n) => n.id === target.id) + (position === 'after' ? 1 : 0), 0, ...moved);
		}
		layers = next;
	}
	/** Every id in a subtree (a removed group takes its layers with it). */
	const ids = (n: TreeNode): string[] => [n.id, ...(n.children ?? []).flatMap(ids)];
	// like move: work on a copy, then hand the tree the new list; a removed layer is no longer visible either
	function remove(layer: TreeNode) {
		const next = $state.snapshot(layers) as TreeNode[];
		detach(next, layer.id);
		layers = next;
		const gone = new Set(ids(layer));
		visible = visible.filter((id) => !gone.has(id));
		last = `Removed ${layer.label}`;
	}
	const isGroup = (n: TreeNode) => !!n.children;
	// a group takes layers inside it; a layer only goes before or after another one, and groups stay at the top level
	const canDrop = (sources: TreeNode[], target: TreeNode, position: 'before' | 'after' | 'inside') =>
		position === 'inside' ? isGroup(target) && !sources.some(isGroup) : !sources.some(isGroup) || (isGroup(target) && layers.includes(target));

	const code = `<script lang="ts">
  import { Button, MenuButton, Tree, type TreeNode } from '@ruckc/truss-ui';
  let layers = $state<TreeNode[]>(groupsWithTheirLayers);
  let visible = $state<string[]>(['streets', 'units']); // leaf ids: a group's box is checked, mixed or empty from them
  let editing = $state<string>(); // highlighted by you, never by a click
  function remove(layer: TreeNode) {
    layers = withoutNode(layers, layer.id); // a new list, as for a move
    visible = visible.filter((id) => !idsIn(layer).includes(id)); // a removed layer (or group) is not visible any more
  }
<\/script>

{#snippet status(layer: TreeNode)}
  {#if unsaved.has(layer.id)}<span class="dot" role="img" aria-label="Unsaved changes"></span>{/if}
{/snippet}

{#snippet actions(layer: TreeNode)}
  <!-- the one primary action: an icon-only button (its name shows as a tooltip) -->
  <Button variant="minimal" size="sm" icon="edit" aria-label="Edit {layer.label}" onclick={() => (editing = layer.id)} />
  <!-- everything else in a ⋯ menu; destructive items last, after a divider -->
  <MenuButton label="More actions for {layer.label}" icon="more" iconOnly variant="minimal" size="sm" items={[
    { label: 'Zoom to', icon: 'search', onselect: () => zoomTo(layer) },
    { label: 'Duplicate', icon: 'copy', onselect: () => duplicate(layer) },
    { divider: true },
    { label: 'Remove', icon: 'trash', danger: true, onselect: () => remove(layer) }
  ]} />
{/snippet}

<Tree
  label="Layers" nodes={layers} checkable bind:checked={visible} selected={editing}
  clickAction="check" actionsVisibility="always" nodeStatus={status} nodeActions={actions}
  draggable {canDrop} ondrop={move}
/>`;
</script>

<h2>Recipe: a map layer panel</h2>
<p>
	A grouped tree where a click on a row shows or hides the layer: <code>checkable</code> with <code>clickAction="check"</code>. A group's box is checked, mixed or empty
	from its layers, and a click on the group (or its box) shows or hides all of them. A click never selects, so <code>selected</code> is yours: here it highlights the
	layer being edited. <code>actionsVisibility="always"</code> keeps each row's primary action and its <code>⋯</code> menu on screen, and <code>nodeStatus</code> shows a
	dot for unsaved changes. Drag a layer into another group, or Ctrl+X then Ctrl+V with the keyboard; <code>canDrop</code> keeps groups at the top level.
</p>
<p>
	Keys: the arrows move, Space shows or hides the focused layer (or group), Enter does the same (or calls <code>onactivate</code>, if you give one), and Tab moves from the
	focused row into its status controls and actions. Only that row's controls are in the Tab order, so the tree stays one stop. A label cut by the ellipsis shows its
	full text as a tooltip.
</p>
<div class="demo">
	<div class="cell">
		{#snippet status(layer: TreeNode)}
			{#if unsaved.has(layer.id)}<span class="dot" role="img" aria-label="Unsaved changes"></span>{/if}
		{/snippet}
		{#snippet actions(layer: TreeNode)}
			<Button variant="minimal" size="sm" icon="edit" aria-label="Edit {layer.label}" onclick={() => (editing = layer.id)} />
			<MenuButton
				label="More actions for {layer.label}" icon="more" iconOnly variant="minimal" size="sm"
				items={[
					{ label: 'Zoom to', icon: 'search', onselect: () => (last = `Zoom to ${layer.label}`) },
					{ label: 'Duplicate', icon: 'copy', onselect: () => (last = `Duplicate ${layer.label}`) },
					{ divider: true },
					{ label: 'Remove', icon: 'trash', danger: true, onselect: () => remove(layer) }
				]}
			/>
		{/snippet}
		<div class="panel">
			<Tree
				label="Layers" nodes={layers} checkable bind:checked={visible} bind:expanded selected={editing}
				clickAction="check" actionsVisibility="always" nodeStatus={status} nodeActions={actions}
				draggable {canDrop} ondrop={move}
			/>
		</div>
		<p>Visible: <code>{visible.join(', ') || 'none'}</code>{#if editing}. Editing: <code>{editing}</code>{/if}</p>
		{#if last}<p>{last}</p>{/if}
	</div>
</div>
<pre><code>{code}</code></pre>

<h2>Options for a row</h2>
<ul>
	<li>
		<code>clickAction</code>: <code>'select'</code> (default) selects the row; <code>'check'</code> toggles its box like a click on the box; <code>'none'</code> does
		nothing (the row is only a place for its actions). With <code>'check'</code> and <code>'none'</code> no click, key, Shift+Arrow, Ctrl+A or context menu changes the
		selection, but a <code>selected</code> you set is still highlighted and exposed as <code>aria-selected</code>. Clicks on the expand toggle, the box, the status and the
		actions keep their own behaviour, and drag and drop works the same.
	</li>
	<li>
		Keys by <code>clickAction</code>: Space toggles the box when <code>checkable</code> (with <code>'select'</code> and no box it selects); Enter selects and calls
		<code>onactivate</code> with <code>'select'</code>, otherwise calls <code>onactivate</code> when given and else does what a click does.
	</li>
	<li>
		<code>actionsVisibility</code>: <code>'hover'</code> (default) shows <code>nodeActions</code> on the hovered or focused row, and on every row on a device without hover
		or with a touch screen; <code>'always'</code> on every row. Hidden actions take no clicks.
	</li>
	<li><code>nodeStatus</code>: a snippet after the label and badge, before the actions, never hidden. It is not focusable unless you put a control (a tooltip trigger) in it.</li>
</ul>

<style>
	.panel { width: 300px; }
	.dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: var(--tr-warning); }
</style>
