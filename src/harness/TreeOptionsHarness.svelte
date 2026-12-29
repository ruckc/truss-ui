<script lang="ts">
	// #434: a grouped layer panel (knoxmap): tri-state group checkboxes, clickAction, actionsVisibility, nodeStatus and tooltips for cut labels
	import { Button, MenuButton, Tooltip, Tree, type TreeNode } from '#lib';
	import { fn } from './kit';
	import { hs } from './state.svelte';

	let {
		clickAction, actionsVisibility, checkable = true, status = false, statusTip = false, actions = false, draggable = false, multiple = false, activate = false, menu = false,
		longLabel = false, width, selected0, virtual = false
	}: {
		clickAction?: 'select' | 'check' | 'none'; actionsVisibility?: 'hover' | 'always'; checkable?: boolean; status?: boolean; statusTip?: boolean; actions?: boolean; draggable?: boolean;
		multiple?: boolean; activate?: boolean; menu?: boolean; longLabel?: boolean; width?: number; selected0?: string; virtual?: boolean
	} = $props();

	const LONG = 'Hydrography and drainage basins of the upper river valley (2026 survey)';
	// svelte-ignore state_referenced_locally
	const nodes: TreeNode[] = [
		{ id: 'base', label: 'Base layers', children: [{ id: 'streets', label: 'Streets' }, { id: 'imagery', label: 'Imagery', disabled: true }] },
		{ id: 'ops', label: 'Operations', children: [{ id: 'units', label: 'Units' }, { id: 'routes', label: longLabel ? LONG : 'Routes', description: longLabel ? 'Updated hourly' : undefined }, { id: 'zones', label: 'Zones' }] },
		{ id: 'notes', label: 'Notes' }
	];
	const dirty = new Set(['units', 'notes']);
	let expanded = $state<string[]>(['base', 'ops']);
	// svelte-ignore state_referenced_locally
	let selected = $state<string | undefined>(selected0);
	let selectedIds = $state<string[]>([]);
	let checked = $state<string[]>(['streets']);
	$effect(() => { hs.vals.selected = selected; hs.vals.selectedIds = $state.snapshot(selectedIds); hs.vals.checked = $state.snapshot(checked); });
	const sel = fn('select'), act = fn('activate'), drop = fn('drop'), action = fn('action'), pick = fn('menu');
</script>

{#snippet st(n: TreeNode)}
	{#if dirty.has(n.id)}
		{#if statusTip}
			<Tooltip text="Unsaved changes"><button type="button" class="hit" aria-label="Unsaved changes" data-testid="dot-{n.id}" onclick={() => action('status', n.id)}><span class="dot"></span></button></Tooltip>
		{:else}
			<span class="dot" role="img" aria-label="Unsaved changes" data-testid="dot-{n.id}"></span>
		{/if}
	{/if}
{/snippet}
{#snippet acts(n: TreeNode)}
	<Button variant="minimal" size="sm" icon="edit" aria-label="Edit {n.label}" onclick={() => action('edit', n.id)} />
	<MenuButton
		label="More actions for {n.label}" icon="more" iconOnly variant="minimal" size="sm"
		items={[{ label: 'Zoom to', icon: 'search', onselect: () => action('zoom', n.id) }, { divider: true }, { label: 'Remove', icon: 'trash', danger: true, onselect: () => action('remove', n.id) }]}
	/>
{/snippet}

<div class="box" data-width={width ? '' : undefined}>
	<Tree
		{nodes} bind:expanded bind:selected bind:selectedIds bind:checked {checkable} {multiple} {draggable} {clickAction} {actionsVisibility} {virtual} height={virtual ? 240 : undefined} label="Layers"
		nodeStatus={status ? st : undefined} nodeActions={actions ? acts : undefined}
		onselect={(n) => sel(n.id)}
		onactivate={activate ? (n) => act(n.id) : undefined}
		nodeMenu={menu ? (n) => [{ label: `Open ${n.id}`, onselect: () => pick('open', n.id) }] : undefined}
		ondrop={draggable ? (s, t, p) => drop(s.map((x) => x.id), t.id, p) : undefined}
	/>
</div>
<button type="button" data-testid="after">after</button>

<style>
	.box[data-width] { width: 260px; }
	.hit { display: inline-grid; place-items: center; width: 24px; height: 24px; padding: 0; border: 0; border-radius: 50%; background: none; }
	.dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: var(--tr-warning, #b26a00); }
</style>
