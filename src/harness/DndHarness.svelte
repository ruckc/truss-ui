<script lang="ts">
	import { DataTable, Tree, type Column, type DragPayload, type MenuEntry, type TreeNode } from '#lib';
	import { fn } from './kit';

	type Item = { id: string; name: string; parent: string; dir: boolean };
	let { menu = false, tree = true, table = true, rowDrop = true, customPayload = false, tableLabels = undefined }: { tableLabels?: any; menu?: boolean; tree?: boolean; table?: boolean; rowDrop?: boolean; customPayload?: boolean } = $props();

	let items = $state<Item[]>([
		{ id: 'docs', name: 'docs', parent: 'root', dir: true },
		{ id: 'media', name: 'media', parent: 'root', dir: true },
		{ id: 'locked', name: 'locked', parent: 'root', dir: true },
		{ id: 'deep', name: 'deep', parent: 'docs', dir: true },
		{ id: 'a', name: 'a.txt', parent: 'root', dir: false },
		{ id: 'b', name: 'b.txt', parent: 'root', dir: false },
		{ id: 'c', name: 'c.txt', parent: 'root', dir: false },
		{ id: 'd', name: 'd.txt', parent: 'docs', dir: false }
	]);
	let current = $state('root');
	let tableSel = $state<string>();
	let checked = $state<string[]>([]);
	let expanded = $state<string[]>(['docs']);
	let log = $state('');
	const moved = fn('move'), veto = fn('veto');

	const nodesOf = (parent: string): TreeNode[] => items.filter((i) => i.dir && i.parent === parent).map((i) => ({ id: i.id, label: i.name, children: nodesOf(i.id) }));
	const treeNodes = $derived(nodesOf('root'));
	const rows = $derived(items.filter((i) => i.parent === current));
	const inside = (id: string, ancestor: string): boolean => id === ancestor || (id !== 'root' && inside(items.find((i) => i.id === id)?.parent ?? 'root', ancestor));
	const folders = $derived(items.filter((i) => i.dir));

	function move(ids: string[], to: string) {
		if (to === 'locked' || ids.some((id) => inside(to, id))) { veto(ids, to); return; }
		items = items.map((i) => (ids.includes(i.id) ? { ...i, parent: to } : i));
		checked = [];
		log = `${ids.join(',')} -> ${to}`;
		moved(ids, to);
	}
	const idsOf = (p: DragPayload) => p.items.map((i) => (i as { id: string }).id);

	const columns: Column<Item>[] = [{ key: 'name', header: 'Name' }, { key: 'parent', header: 'In' }];
	const rowMenu = (row: Item): MenuEntry[] => [{ label: 'Move to…', items: folders.filter((f) => f.id !== row.id).map((f) => ({ label: f.name, onselect: () => move([row.id], f.id) })) }];
	const rowsPayload = (r: Item[]): DragPayload => ({ type: customPayload ? 'file' : 'truss/rows', items: r, label: r.length === 1 ? r[0].name : `${r.length} items` });
</script>

<div style="display: flex; gap: 16px; align-items: flex-start">
	{#if tree}
		<div style="width: 220px">
			<Tree
				nodes={treeNodes} bind:expanded bind:selected={current} label="Folders" draggable
				canDrop={(_s, _t, p) => p === 'inside'}
				ondrop={(s, t) => move(s.map((n) => n.id), t.id)}
				canDropExternal={(p, t, pos) => pos === 'inside' && p.type !== 'nope' && t.id !== 'media'}
				ondropexternal={(p, t) => move(idsOf(p), t.id)}
			/>
		</div>
	{/if}
	{#if table}
		<div style="flex: 1">
			<DataTable
				caption="Files" {columns} {rows} rowKey={(r) => r.id} bind:selected={tableSel} bind:checked selectable pagination={false}
				dragRows={(r) => (r.some((x) => x.id === 'c') ? null : rowsPayload(r))}
				canDropOnRow={(p, r) => r.dir && !idsOf(p).some((id) => inside(r.id, id))}
				ondroprow={rowDrop ? (p, r) => move(idsOf(p), r.id) : undefined}
				rowMenu={menu ? rowMenu : undefined} labels={tableLabels}
			/>
		</div>
	{/if}
</div>
<output data-testid="log">{log}</output>
<output data-testid="current">{current}</output>
