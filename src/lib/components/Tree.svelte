<script lang="ts">
	import { tick } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import Icon from '../icons/Icon.svelte';
	import Checkbox from './Checkbox.svelte';
	import Spinner from './Spinner.svelte';
	import type { TreeNode } from '../types.js';

	let {
		nodes,
		expanded = $bindable([]),
		selected = $bindable(),
		checkable = false,
		checked = $bindable([]),
		loadChildren,
		label = 'Tree',
		onselect
	}: {
		nodes: TreeNode[];
		expanded?: string[];
		selected?: string;
		/** Tri-state checkboxes. `checked` holds leaf ids. */
		checkable?: boolean;
		checked?: string[];
		/** Lazy children for nodes with `hasChildren`. */
		loadChildren?: (node: TreeNode) => Promise<TreeNode[]>;
		label?: string;
		onselect?: (node: TreeNode) => void;
	} = $props();

	const loaded = new SvelteMap<string, TreeNode[]>();
	let loading = $state<string[]>([]);
	let focusId = $state<string>();
	let root: HTMLUListElement;

	const kids = (n: TreeNode) => n.children ?? loaded.get(n.id);
	const expandable = (n: TreeNode) => !!kids(n)?.length || (!!n.hasChildren && !kids(n));

	type Row = { node: TreeNode; depth: number; parent?: TreeNode; pos: number; size: number };
	const rows = $derived.by(() => {
		const out: Row[] = [];
		const walk = (list: TreeNode[], depth: number, parent?: TreeNode) =>
			list.forEach((node, i) => {
				out.push({ node, depth, parent, pos: i + 1, size: list.length });
				if (expanded.includes(node.id) && kids(node)) walk(kids(node)!, depth + 1, node);
			});
		walk(nodes, 0);
		return out;
	});
	const tabbable = $derived(rows.some((r) => r.node.id === focusId) ? focusId : rows[0]?.node.id);

	async function expand(n: TreeNode) {
		if (!expanded.includes(n.id)) expanded = [...expanded, n.id];
		if (loadChildren && n.hasChildren && !kids(n) && !loading.includes(n.id)) {
			loading = [...loading, n.id];
			try { loaded.set(n.id, await loadChildren(n)); }
			catch { expanded = expanded.filter((x) => x !== n.id); }
			finally { loading = loading.filter((x) => x !== n.id); }
		}
	}
	const collapse = (n: TreeNode) => (expanded = expanded.filter((x) => x !== n.id));
	const toggle = (n: TreeNode) => (expanded.includes(n.id) ? collapse(n) : expand(n));

	function leaves(n: TreeNode): string[] {
		const k = kids(n);
		return k?.length ? k.flatMap(leaves) : [n.id];
	}
	function checkState(n: TreeNode): 'all' | 'some' | 'none' {
		const l = leaves(n);
		const c = l.filter((id) => checked.includes(id)).length;
		return c === 0 ? 'none' : c === l.length ? 'all' : 'some';
	}
	function toggleCheck(n: TreeNode) {
		const l = leaves(n);
		checked = checkState(n) === 'all' ? checked.filter((id) => !l.includes(id)) : [...new Set([...checked, ...l])];
	}

	async function focusRow(id: string) {
		focusId = id;
		await tick();
		root.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`)?.focus();
	}
	function pick(n: TreeNode) {
		if (n.disabled) return;
		selected = n.id;
		onselect?.(n);
	}
	function onKey(e: KeyboardEvent, i: number) {
		const r = rows[i], n = r.node;
		if (e.target !== e.currentTarget) return;
		if (e.key === 'ArrowDown') rows[i + 1] && focusRow(rows[i + 1].node.id);
		else if (e.key === 'ArrowUp') rows[i - 1] && focusRow(rows[i - 1].node.id);
		else if (e.key === 'Home') focusRow(rows[0].node.id);
		else if (e.key === 'End') focusRow(rows.at(-1)!.node.id);
		else if (e.key === 'ArrowRight') {
			if (expandable(n) && !expanded.includes(n.id)) expand(n);
			else if (expanded.includes(n.id) && rows[i + 1]?.parent === n) focusRow(rows[i + 1].node.id);
		} else if (e.key === 'ArrowLeft') {
			if (expanded.includes(n.id)) collapse(n);
			else if (r.parent) focusRow(r.parent.id);
		} else if (e.key === 'Enter') pick(n);
		else if (e.key === ' ') { checkable ? toggleCheck(n) : pick(n); }
		else return;
		e.preventDefault();
	}
</script>

<ul class="tree" role="tree" aria-label={label} aria-multiselectable={checkable || undefined} bind:this={root}>
	{#each rows as r, i (r.node.id)}
		{@const n = r.node}
		<!-- svelte-ignore a11y_click_events_have_key_events -->
		<li
			role="treeitem" data-id={n.id} aria-level={r.depth + 1} aria-setsize={r.size} aria-posinset={r.pos}
			aria-expanded={expandable(n) ? expanded.includes(n.id) : undefined} aria-selected={selected === n.id}
			aria-disabled={n.disabled} tabindex={n.id === tabbable ? 0 : -1} data-selected={selected === n.id}
			style:padding-inline-start="{r.depth * 18 + 4}px"
			onkeydown={(e) => onKey(e, i)} onfocus={() => (focusId = n.id)} onclick={() => { focusId = n.id; pick(n); }} ondblclick={() => expandable(n) && toggle(n)}
		>
			{#if expandable(n)}
				<button type="button" class="tw" tabindex="-1" aria-hidden="true" onclick={(e) => { e.stopPropagation(); toggle(n); }}>
					{#if loading.includes(n.id)}<Spinner size={14} />{:else}<Icon name={expanded.includes(n.id) ? 'chevron-down' : 'chevron-right'} />{/if}
				</button>
			{:else}<span class="tw"></span>{/if}
			{#if checkable}
				<span class="ck" onclick={(e) => e.stopPropagation()} role="presentation">
					<Checkbox tabindex={-1} aria-label="Select {n.label}" disabled={n.disabled} checked={checkState(n) === 'all'} indeterminate={checkState(n) === 'some'} onchange={() => toggleCheck(n)} />
				</span>
			{/if}
			{#if n.icon}<Icon name={n.icon} />{:else if expandable(n) || kids(n)}<Icon name="folder" />{:else}<Icon name="file" />{/if}
			<span class="lbl">{n.label}</span>
		</li>
	{/each}
</ul>

<style>
	.tree { margin: 0; padding: 4px; list-style: none; }
	li { display: flex; align-items: center; gap: 6px; height: 28px; padding-inline-end: 8px; border-radius: var(--tr-radius-sm); color: var(--tr-on-surface); cursor: default; outline: none; }
	li:hover { background: var(--tr-surface-container-high); }
	li[data-selected='true'] { background: color-mix(in srgb, var(--tr-primary-container) 60%, transparent); box-shadow: inset 3px 0 0 var(--tr-primary); }
	li:focus-visible { box-shadow: inset 0 0 0 2px var(--tr-primary); }
	li[aria-disabled='true'] { opacity: 0.45; }
	.tw { display: inline-grid; place-items: center; flex: none; width: 20px; height: 20px; padding: 0; border: 0; border-radius: var(--tr-radius-sm); background: none; color: var(--tr-on-surface-variant); cursor: pointer; }
	button.tw:hover { background: var(--tr-surface-container-highest); }
	.ck { display: inline-flex; }
	li > :global(svg) { color: var(--tr-on-surface-variant); }
	.lbl { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
