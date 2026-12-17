<script lang="ts" module>
	import type { TimeValue } from '@ruckc/truss-ui';

	export type ChatSession = {
		/** A stable identifier, passed back to every callback and used for `selected`. */
		id: string;
		title: string;
		/** Archived conversations are hidden until `showArchived` is on. */
		archived?: boolean;
		/** A muted second line, e.g. "2 hours ago" or the last message. */
		meta?: string;
		/** When the conversation was last active: shown as a right-aligned, live, narrow relative time ("5m", "3h", "2d") on the title line. */
		time?: TimeValue;
	};

	export type ChatSessionsLabels = {
		/** Accessible name of the list and its heading. */
		conversations: string;
		/** Text of the switch that includes archived conversations. */
		showArchived: string;
		/** Badge on an archived conversation. */
		archived: string;
		/** Text of the Rename menu entry (and the name of the rename field). */
		rename: string;
		/** Text of the Archive menu entry. */
		archive: string;
		/** Text of the Unarchive menu entry. */
		unarchive: string;
		/** Accessible name of each row's menu button, followed by the conversation's title. */
		actions: string;
		/** Shown when nothing is listed. */
		empty: string;
		/** Text of the Delete menu entry (with `ondelete`) and of the button that confirms it. */
		delete: string;
		/** Title of the question asked before a conversation is deleted. */
		deleteTitle: string;
		/** The question itself; receives the conversation's title. */
		deleteMessage: (title: string) => string;
		/** Text of the button that keeps the conversation. */
		cancel: string;
		/** Announced while the promise of `ondelete` is pending; receives the conversation's title. */
		deleting: (title: string) => string;
		/** Announced when it rejects (show the reason yourself); receives the conversation's title. */
		deleteFailed: (title: string) => string;
	};
	const DEFAULTS: ChatSessionsLabels = {
		conversations: 'Conversations',
		showArchived: 'Show archived',
		archived: 'Archived',
		rename: 'Rename',
		archive: 'Archive',
		unarchive: 'Unarchive',
		actions: 'Actions',
		empty: 'No conversations',
		delete: 'Delete',
		deleteTitle: 'Delete conversation?',
		deleteMessage: (title) => `“${title}” will be deleted.`,
		cancel: 'Cancel',
		deleting: (title) => `Deleting “${title}”…`,
		deleteFailed: (title) => `“${title}” was not deleted`
	};
</script>

<script lang="ts">
	import { useLabels } from './labels.js';
	import { tick, untrack } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import type { HTMLAttributes } from 'svelte/elements';
	import { Button, Dialog, MenuButton, RelativeTime, Switch } from '@ruckc/truss-ui';
	import RenameField from './internal/RenameField.svelte';

	let {
		sessions,
		selected = $bindable(),
		showArchived = $bindable(false),
		onselect,
		onrename,
		onarchive,
		ondelete,
		label: labelProp,
		archivedLabel: archivedLabelProp,
		archivedText: archivedTextProp,
		renameLabel: renameLabelProp,
		archiveLabel: archiveLabelProp,
		unarchiveLabel: unarchiveLabelProp,
		actionsLabel: actionsLabelProp,
		empty: emptyProp,
		labels,
		class: klass = '',
		...rest
	}: Omit<HTMLAttributes<HTMLElement>, 'children' | 'class' | 'onselect'> & {
		/** The conversations, in the order to show them. */
		sessions: ChatSession[];
		/** The `id` of the open conversation (`aria-current`). Bindable; set when the reader picks one. */
		selected?: string;
		/** Whether archived conversations are listed. Bindable, driven by the "Show archived" switch; the switch only appears when something is archived. */
		showArchived?: boolean;
		/** The reader picked a conversation. */
		onselect?: (id: string) => void;
		/** The reader renamed a conversation, inline (double-click, F2) or from its menu. Receives the trimmed new title; a blank or unchanged title is dropped. You update `sessions`. */
		onrename?: (id: string, title: string) => void;
		/** The reader archived (`true`) or unarchived (`false`) a conversation from its menu. You update `sessions`; an archived one disappears unless `showArchived`. */
		onarchive?: (id: string, archived: boolean) => void;
		/** Adds Delete to each row's menu. Called with the conversation's id once the reader confirmed it in a dialog. You remove it from `sessions` (at once, or when your server has done it; the row stays until then) and, if it is the open one, change `selected`. Focus moves to the next row, else the previous one, else the heading.
		 * A returned promise (any thenable) marks the row busy and disables its Delete until it settles. When it rejects (or the callback throws) the failure is announced, Delete works again and nothing is thrown further: show the reason yourself. A promise that never settles keeps the row busy. When you return nothing the list knows of no wait: guard against a second delete of the same conversation yourself. */
		ondelete?: (id: string) => unknown;
		/** Accessible name of the list and its heading (default: "Conversations"). */
		label?: string;
		/** Text of the switch that includes archived conversations (default: "Show archived"). */
		archivedLabel?: string;
		/** Badge on an archived conversation (default: "Archived"). */
		archivedText?: string;
		/** Text of the Rename menu entry and the name of the rename field (default: "Rename"). */
		renameLabel?: string;
		/** Text of the Archive menu entry (default: "Archive"). */
		archiveLabel?: string;
		/** Text of the Unarchive menu entry (default: "Unarchive"). */
		unarchiveLabel?: string;
		/** Accessible name of each row's menu button, followed by the title (default: "Actions"). */
		actionsLabel?: string;
		/** Shown when nothing is listed (default: "No conversations"). */
		empty?: string;
		/** Other attributes (`data-testid`, `id`, ...) go to the root `<section>`. `class` is added to it. */
		class?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<ChatSessionsLabels>;
	} = $props();

	const L = useLabels('ChatSessions', DEFAULTS, () => labels);
	const label = $derived(labelProp ?? L.conversations);
	const archivedLabel = $derived(archivedLabelProp ?? L.showArchived);
	const archivedText = $derived(archivedTextProp ?? L.archived);
	const renameLabel = $derived(renameLabelProp ?? L.rename);
	const archiveLabel = $derived(archiveLabelProp ?? L.archive);
	const unarchiveLabel = $derived(unarchiveLabelProp ?? L.unarchive);
	const actionsLabel = $derived(actionsLabelProp ?? L.actions);
	const empty = $derived(emptyProp ?? L.empty);

	let editing = $state<string | undefined>();
	const shown = $derived(sessions.filter((s) => showArchived || !s.archived));
	const hasArchived = $derived(sessions.some((s) => s.archived));
	const uid = $props.id();

	let root: HTMLElement;
	/** Start renaming a conversation in place, e.g. from your own shortcut. */
	export function rename(id: string) {
		editing = id;
	}
	async function stop(id: string, title?: string) {
		if (title !== undefined) onrename?.(id, title);
		editing = undefined;
		await tick();
		root.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"] .pick`)?.focus();
	}
	function pick(id: string) {
		selected = id;
		onselect?.(id);
	}
	/** The conversation the delete dialog asks about (kept while the dialog closes). */
	let doomed = $state<ChatSession | undefined>();
	let asking = $state(false);
	/** The conversations whose `ondelete` promise is pending. */
	const pending = new SvelteSet<string>();
	let live = $state('');
	let said = 0;
	/** Says `message`; the function it returns takes it back, unless another one was said since. */
	function announce(message: string): () => void {
		const n = ++said;
		live = '';
		setTimeout(() => n === said && (live = message), 50);
		return () => {
			if (n !== said) return;
			said++;
			live = '';
		};
	}
	function ask(s: ChatSession) {
		doomed = s;
		asking = true;
	}
	async function remove() {
		const { id, title } = doomed!;
		const before = shown.map((s) => s.id);
		asking = false;
		if (!before.includes(id) || pending.has(id)) return; // already gone, or a second press
		settle(id, title);
		await tick();
		// still listed (the app removes it later): the closed dialog gave focus back to the row, and the effect below takes over
		if (!shown.some((s) => s.id === id)) recover(before, id);
	}
	/** Calls `ondelete` and keeps the row busy while its promise is pending. */
	async function settle(id: string, title: string) {
		let result: PromiseLike<unknown> | undefined;
		try {
			result = ondelete?.(id) as typeof result;
		} catch (e) {
			console.error(e); // a mistake in the app's code, not an answer of its server
			announce(L.deleteFailed(title));
			return;
		}
		if (typeof result?.then !== 'function') return;
		pending.add(id);
		const done = announce(L.deleting(title));
		try {
			await result;
			done();
		} catch {
			announce(L.deleteFailed(title)); // the app reports the reason
		} finally {
			pending.delete(id);
		}
	}
	/** Focus was in a row that is gone: the next row that is left takes it, else the previous one, else the heading. */
	function recover(before: string[], id: string) {
		const active = document.activeElement;
		// it already moved on (a button of the dialog that just closed still counts as focused until the next frame)
		if (active && active !== document.body && active.getClientRects().length) return;
		const at = before.indexOf(id);
		const near = [...before.slice(at + 1), ...before.slice(0, at).reverse()].find((x) => shown.some((s) => s.id === x));
		const heading = root.querySelector('h2')!;
		if (near === undefined) heading.tabIndex = -1;
		(near === undefined ? heading : root.querySelector<HTMLElement>(`[data-id="${CSS.escape(near)}"] .pick`))?.focus();
	}
	// a row that had focus goes away (deleted or archived, at once or when the server answered). A pre effect still sees where focus was.
	let listed: string[] = [];
	$effect.pre(() => {
		const before = listed;
		listed = shown.map((s) => s.id);
		const id = root?.contains(document.activeElement) ? document.activeElement!.closest<HTMLElement>('li[data-id]')?.dataset.id : undefined;
		// the dialog is about a row that went away meanwhile: there is nothing left to ask
		const asked = untrack(() => (asking ? doomed!.id : undefined));
		if (asked !== undefined && !listed.includes(asked)) {
			asking = false;
			tick().then(() => root && recover(before, asked));
		} else if (id !== undefined && !listed.includes(id)) tick().then(() => root && recover(before, id));
	});
	function key(e: KeyboardEvent, id: string) {
		if (e.key !== 'F2') return;
		e.preventDefault();
		editing = id;
	}
</script>

<section {...rest} bind:this={root} class={['sessions', klass]} aria-labelledby="{uid}-h">
	<header class="head">
		<h2 id="{uid}-h">{label}</h2>
		{#if hasArchived}<Switch bind:checked={showArchived} label={archivedLabel} />{/if}
	</header>
	{#if shown.length}
		<ul>
			{#each shown as s (s.id)}
				<li data-id={s.id} data-selected={selected === s.id} data-archived={!!s.archived} aria-busy={pending.has(s.id) || undefined}>
					{#if editing === s.id}
						<RenameField value={s.title} label={renameLabel} oncommit={(t) => stop(s.id, t)} oncancel={() => stop(s.id)} />
					{:else}
						<button type="button" class="pick" aria-current={selected === s.id ? 'true' : undefined} onclick={() => pick(s.id)} ondblclick={() => (editing = s.id)} onkeydown={(e) => key(e, s.id)}>
							<span class="line"><span class="title">{s.title}</span>{#if s.time !== undefined}<RelativeTime value={s.time} format="narrow" live class="time" />{/if}</span>
							{#if s.meta || s.archived}<span class="meta">{[s.archived && archivedText, s.meta].filter(Boolean).join(' · ')}</span>{/if}
						</button>
						<MenuButton
							label="{actionsLabel}, {s.title}"
							icon="more"
							iconOnly
							variant="minimal"
							size="sm"
							align="end"
							items={[
								{ label: renameLabel, icon: 'edit', onselect: () => (editing = s.id) },
								{ label: s.archived ? unarchiveLabel : archiveLabel, icon: s.archived ? 'inbox' : 'archive', onselect: () => onarchive?.(s.id, !s.archived) },
								...(ondelete ? [{ divider: true } as const, { label: L.delete, icon: 'trash' as const, danger: true, disabled: pending.has(s.id), onselect: () => ask(s) }] : [])
							]}
						/>
					{/if}
				</li>
			{/each}
		</ul>
	{:else}
		<p class="empty">{empty}</p>
	{/if}
	{#if ondelete}
		<Dialog bind:open={asking} title={L.deleteTitle} alert size="sm" closable={false}>
			<p class="ask">{doomed ? L.deleteMessage(doomed.title) : ''}</p>
			{#snippet footer()}
				<Button variant="minimal" intent="neutral" onclick={() => (asking = false)}>{L.cancel}</Button>
				<Button intent="danger" onclick={remove}>{L.delete}</Button>
			{/snippet}
		</Dialog>
		<div class="tr-visually-hidden" role="status" aria-live="polite" aria-atomic="true">{live}</div>
	{/if}
</section>

<style>
	.sessions { display: flex; flex-direction: column; gap: var(--tr-space-2); min-width: 0; }
	.head { display: flex; align-items: center; justify-content: space-between; gap: var(--tr-space-2); flex-wrap: wrap; }
	h2:focus-visible { outline: none; border-radius: var(--tr-radius-sm); box-shadow: var(--tr-focus-ring); }
	.ask { margin: 0; overflow-wrap: anywhere; }
	h2 { margin: 0; font-size: var(--tr-text-sm); font-weight: 600; color: var(--tr-on-surface-variant); }
	ul { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 2px; }
	li { display: flex; align-items: center; gap: var(--tr-space-1); min-width: 0; border-radius: var(--tr-radius-md); }
	li[aria-busy] .title { text-decoration: line-through; }
	li:hover { background: var(--tr-surface-container); }
	li[data-selected='true'] { background: var(--tr-primary-container); color: var(--tr-on-primary-container); }
	.pick { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; padding: var(--tr-space-1) var(--tr-space-2); border: 0; border-radius: var(--tr-radius-md); background: none; color: inherit; font: inherit; text-align: start; cursor: pointer; }
	.pick:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	.line { align-self: stretch; display: flex; align-items: baseline; justify-content: space-between; gap: var(--tr-space-2); min-width: 0; }
	.line .title { flex: 1; min-width: 0; }
	.line :global(.time) { flex: none; font-size: var(--tr-text-sm); color: var(--tr-on-surface-variant); font-variant-numeric: tabular-nums; }
	li[data-selected='true'] .line :global(.time) { color: inherit; }
	.title, .meta { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.meta { font-size: var(--tr-text-sm); color: var(--tr-on-surface-variant); }
	li[data-selected='true'] .meta { color: inherit; }
	li[data-archived='true'] .title { font-style: italic; }
	.empty { margin: 0; color: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); }
</style>
