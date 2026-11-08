<script lang="ts">
	import { tick, onMount } from 'svelte';
	import { Badge, Button, Checkbox, Icon, SegmentedControl, Tree } from '@ruckc/truss-ui';
	import type { TreeNode } from '@ruckc/truss-ui';
	import DiffView from './DiffView.svelte';
	import { buildTree, entriesFromPatch, entryFromInput, folderIds, totals, type DiffFileInput, type DiffStatus, type FileEntry } from './files.js';

	let {
		files = [],
		patch,
		viewed = $bindable([]),
		collapsed = $bindable([]),
		selected = $bindable(),
		layout = $bindable('unified'),
		persist,
		tree = true,
		context = 3,
		collapse = true,
		granularity = 'word',
		ignoreWhitespace = false,
		ignoreCase = false,
		highlight = true,
		maxLines = 200000,
		virtualize,
		detectMoves = false,
		label = 'Changed files',
		onviewed
	}: {
		/** The files, each with `old` and `new` text or a `patch`. */
		files?: DiffFileInput[];
		/** A whole `git diff` output; every file in it is listed. Used when `files` is empty. */
		patch?: string;
		/** Paths marked as viewed. Marking a file viewed collapses it; unmarking expands it. */
		viewed?: string[];
		/** Paths whose diff is hidden. */
		collapsed?: string[];
		/** The path of the file last picked in the tree or last navigated to. */
		selected?: string;
		layout?: 'unified' | 'split' | 'inline-word';
		/** localStorage key that remembers the layout across visits. */
		persist?: string;
		/** Show the changed-files tree beside the list. */
		tree?: boolean;
		context?: number;
		collapse?: boolean;
		granularity?: 'line' | 'word' | 'char';
		ignoreWhitespace?: boolean;
		ignoreCase?: boolean;
		highlight?: boolean;
		maxLines?: number;
		/** Virtual rendering of each file's rows: `true`, `false`, or the row count above which it starts (default 2000). */
		virtualize?: boolean | number;
		/** Mark blocks moved within a file. */
		detectMoves?: boolean;
		label?: string;
		onviewed?: (path: string, viewed: boolean) => void;
	} = $props();

	let root: HTMLDivElement;
	const views = $state<Record<string, { goto(where: 'first' | 'last'): boolean; focus(): void } | null | undefined>>({});
	let expanded = $state<string[]>([]);

	const entries = $derived<FileEntry[]>(files.length ? files.map((f) => entryFromInput(f, { ignoreWhitespace, ignoreCase })) : patch ? entriesFromPatch(patch) : []);
	const sum = $derived(totals(entries));
	const nodes = $derived<TreeNode[]>(buildTree(entries));
	// the tree opens fully whenever the set of files changes
	$effect(() => { expanded = folderIds(nodes); });
	const viewedSet = $derived(new Set(viewed));
	const collapsedSet = $derived(new Set(collapsed));
	const BADGE: Record<DiffStatus, 'success' | 'primary' | 'danger' | 'warning'> = { added: 'success', modified: 'primary', deleted: 'danger', renamed: 'warning' };
	const slug = (p: string) => p.replace(/[^\w-]/g, '_');
	const uid = $props.id();

	function toggle(path: string) {
		collapsed = collapsedSet.has(path) ? collapsed.filter((p) => p !== path) : [...collapsed, path];
	}
	function setViewed(path: string, on: boolean) {
		viewed = on ? [...viewed.filter((p) => p !== path), path] : viewed.filter((p) => p !== path);
		collapsed = on ? [...collapsed.filter((p) => p !== path), path] : collapsed.filter((p) => p !== path);
		onviewed?.(path, on);
	}
	async function reveal(path: string) {
		selected = path;
		if (collapsedSet.has(path)) collapsed = collapsed.filter((p) => p !== path);
		await tick();
		root.querySelector(`#${uid}-${slug(path)}`)?.scrollIntoView({ block: 'start' });
	}
	function onselect(n: TreeNode) {
		if (!n.children) reveal(n.id);
	}

	/** Moves to the next (or previous) file that has a change to show, starting after (or before) file `i`. */
	function hop(i: number, dir: 'next' | 'prev') {
		for (let j = i + (dir === 'next' ? 1 : -1); j >= 0 && j < entries.length; j += dir === 'next' ? 1 : -1) {
			const v = views[entries[j].path];
			if (v?.goto(dir === 'next' ? 'first' : 'last')) {
				selected = entries[j].path;
				v.focus();
				return true;
			}
		}
		return false;
	}
	// n / p while focus is on the file list or tree (not inside a diff, which handles them itself)
	function onkey(e: KeyboardEvent) {
		if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest('.dv, input, textarea, select, [contenteditable]')) return;
		if (e.key === 'n') { e.preventDefault(); hop(-1, 'next'); }
		else if (e.key === 'p') { e.preventDefault(); hop(entries.length, 'prev'); }
	}

	const KEY = 'truss-code:diff-layout:';
	onMount(() => {
		if (!persist) return;
		try {
			const v = localStorage.getItem(KEY + persist);
			if (v === 'unified' || v === 'split' || v === 'inline-word') layout = v;
		} catch { /* storage blocked */ }
	});
	function setLayout(v: string) {
		layout = v as 'unified' | 'split' | 'inline-word';
		if (persist) {
			try { localStorage.setItem(KEY + persist, layout); } catch { /* storage blocked */ }
		}
	}
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div bind:this={root} class="df" role="group" aria-label={label} onkeydown={onkey}>
	<div class="top">
		<span class="sum" data-testid="files-summary">{sum.files} {sum.files === 1 ? 'file' : 'files'} changed<span class="plus">+{sum.additions}</span><span class="minus">&minus;{sum.deletions}</span></span>
		<span class="prog" data-testid="viewed-count">{viewed.filter((p) => entries.some((e) => e.path === p)).length} of {sum.files} viewed</span>
		<span class="grow"></span>
		<SegmentedControl size="sm" label="Diff layout" value={layout} onchange={setLayout} options={[{ value: 'unified', label: 'Unified' }, { value: 'split', label: 'Split' }, { value: 'inline-word', label: 'Inline' }]} />
	</div>
	<div class="main">
		{#if tree && entries.length}
			<nav class="side" aria-label="Changed files">
				<Tree {nodes} bind:expanded {selected} {onselect} label="Changed files" />
			</nav>
		{/if}
		<div class="list">
			{#each entries as f, i (f.path)}
				{@const open = !collapsedSet.has(f.path)}
				<section id="{uid}-{slug(f.path)}" class="file" data-path={f.path} data-status={f.status} data-viewed={viewedSet.has(f.path)} aria-label={f.path}>
					<header class="fh">
						<Button variant="minimal" intent="neutral" size="sm" aria-expanded={open} aria-controls="{uid}-{slug(f.path)}-body" aria-label="{open ? 'Collapse' : 'Expand'} {f.path}" onclick={() => toggle(f.path)}>
							<Icon name={open ? 'chevron-down' : 'chevron-right'} />
						</Button>
						<Badge intent={BADGE[f.status]} dot={false}>{f.status}</Badge>
						<span class="path">{#if f.oldPath && f.oldPath !== f.path}<span class="old">{f.oldPath}</span> &rarr; {/if}<strong>{f.path}</strong></span>
						<span class="stats"><span class="plus">+{f.additions}</span><span class="minus">&minus;{f.deletions}</span></span>
						<Checkbox label="Viewed" checked={viewedSet.has(f.path)} oncheckedchange={(on) => setViewed(f.path, on)} aria-label="Viewed {f.path}" />
					</header>
					{#if open}
						<div id="{uid}-{slug(f.path)}-body" class="body">
							<DiffView
								bind:this={views[f.path]}
								old={f.old}
								new={f.new}
								file={f.file}
								path={f.path}
								bind:layout
								{context}
								{collapse}
								{granularity}
								{ignoreWhitespace}
								{ignoreCase}
								{highlight}
								{maxLines}
								{virtualize}
								{detectMoves}
								toolbar={false}
								label="Changes"
								onedge={(dir) => hop(i, dir)}
							/>
						</div>
					{/if}
				</section>
			{:else}
				<p class="empty" role="status">No files changed.</p>
			{/each}
		</div>
	</div>
</div>

<style>
	.df { border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); background: var(--tr-surface); overflow: hidden; }
	.top { display: flex; align-items: center; gap: var(--tr-space-3); padding: var(--tr-space-2) var(--tr-space-3); background: var(--tr-surface-container-low); border-bottom: 1px solid var(--tr-outline-variant); font-size: var(--tr-text-sm); }
	.grow { flex: 1; }
	.sum, .stats { display: inline-flex; gap: var(--tr-space-2); align-items: baseline; }
	.prog { color: var(--tr-on-surface-variant); }
	.plus { color: var(--tr-success); font-weight: 600; } .minus { color: var(--tr-danger); font-weight: 600; }
	.main { display: flex; align-items: flex-start; }
	.side { flex: 0 0 16rem; max-width: 40%; position: sticky; top: 0; max-height: 70vh; overflow: auto; border-right: 1px solid var(--tr-outline-variant); padding: var(--tr-space-2); }
	.list { flex: 1; min-width: 0; display: grid; gap: var(--tr-space-3); padding: var(--tr-space-3); }
	.file { border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); overflow: hidden; scroll-margin-top: var(--tr-space-3); }
	.file[data-viewed='true'] { opacity: 0.8; }
	.fh { display: flex; align-items: center; gap: var(--tr-space-2); padding: var(--tr-space-1) var(--tr-space-2); background: var(--tr-surface-container-low); font-size: var(--tr-text-sm); }
	.path { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: var(--tr-font-mono); }
	.old { color: var(--tr-on-surface-variant); }
	.body :global(.dv) { border: 0; border-radius: 0; border-top: 1px solid var(--tr-outline-variant); }
	.empty { margin: 0; padding: var(--tr-space-5); text-align: center; color: var(--tr-on-surface-variant); }
	@media (max-width: 720px) { .main { flex-direction: column; } .side { flex-basis: auto; max-width: none; width: 100%; position: static; border-right: 0; border-bottom: 1px solid var(--tr-outline-variant); } }
</style>
