<script lang="ts">
	import { Tree, type TreeNode } from '#lib';
	import { fn } from './kit';
	import { hs } from './state.svelte';

	let {
		folders = 3, per = 3, expandAll = true, virtual = false, multiple = false, draggable = false, menu = false, actions = false, activate = false, rowHeight, height, selected0, menuEmpty = false, canDropAll = false, meta = false
	}: { folders?: number; per?: number; expandAll?: boolean; virtual?: boolean; multiple?: boolean; draggable?: boolean; menu?: boolean; actions?: boolean; activate?: boolean; rowHeight?: number; height?: number | string; selected0?: string; menuEmpty?: boolean; canDropAll?: boolean; meta?: boolean } = $props();

	const payloads = new Map<string, { id: string }>();
	const payload = (id: string) => { const p = { id }; payloads.set(id, p); return p; };
	// svelte-ignore state_referenced_locally
	const nodes: TreeNode[] = Array.from({ length: folders }, (_, i) => ({
		id: `f${i}`, label: `Folder ${i}`,
		children: Array.from({ length: per }, (_, j) => ({ id: `f${i}-${j}`, label: `File ${i}-${j}`, ...(meta ? { badge: j === 0 ? 'new' : j, description: `Desc ${i}-${j}`, data: payload(`f${i}-${j}`) } : {}), disabled: i === 0 && j === 2 && !virtual }))
	}));
	// svelte-ignore state_referenced_locally
	let expanded = $state<string[]>(expandAll ? nodes.map((n) => n.id) : []);
	// svelte-ignore state_referenced_locally
	let selected = $state<string | undefined>(selected0);
	let selectedIds = $state<string[]>([]);
	$effect(() => { hs.vals.selected = selected; hs.vals.selectedIds = $state.snapshot(selectedIds); });
	const sel = fn('select'), act = fn('activate'), drop = fn('drop'), dat = fn('data'), pick = fn('menu'), action = fn('action');
</script>

{#snippet acts(n: TreeNode)}<button type="button" aria-label="Rename {n.label}" onclick={() => action('rename', n.id)}>R</button>{/snippet}

<Tree
	{nodes} bind:expanded bind:selected bind:selectedIds {multiple} {virtual} {draggable} {rowHeight} label="Files" height={height === 'auto' ? undefined : (height ?? (virtual ? 280 : undefined))}
	onselect={(n) => { sel(n.id); dat('select', n.data, n.data === payloads.get(n.id)); }}
	onactivate={activate ? (n) => { act(n.id); dat('activate', n.data, n.data === payloads.get(n.id)); } : undefined}
	nodeMenu={menuEmpty ? () => [] : menu ? (n) => [{ label: `Open ${n.id}`, onselect: () => pick('open', n.id) }, { divider: true }, { label: 'Delete', danger: true, onselect: () => pick('delete', n.id) }] : undefined}
	nodeActions={actions ? acts : undefined}
	canDrop={draggable && !canDropAll ? (s, t, p) => !(t.id === 'f1' && p === 'inside') : undefined}
	ondrop={draggable ? (s, t, p) => { drop(s.map((x) => x.id), t.id, p); dat('drop', s.map((x) => x.data === payloads.get(x.id)), t.data === payloads.get(t.id)); } : undefined}
/>
<output data-testid="selected">{selected ?? ''}</output>
<output data-testid="selids">{selectedIds.join(',')}</output>
