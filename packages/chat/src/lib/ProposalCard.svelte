<script lang="ts" module>
	export type ProposalCardLabels = {
		/** Accessible name of the card when it has no `title`. */
		proposal: string;
		/** Button that sends the draft. */
		post: string;
		/** Button that opens the draft in the editor. */
		edit: string;
		/** Button that throws the proposal away. */
		discard: string;
		/** Button that keeps the edited text. */
		save: string;
		/** Button that leaves the editor without keeping the edit. */
		cancel: string;
		/** Accessible name of the editor's text field. */
		editor: string;
		/** Announced when a post starts waiting for the returned promise. */
		posting: string;
		/** The status that replaces the actions once posted, also announced. */
		posted: string;
		/** Announced when the returned promise rejects (show the reason with `error`). */
		postFailed: string;
	};
	const DEFAULTS: ProposalCardLabels = {
		proposal: 'Proposed action',
		post: 'Post',
		edit: 'Edit',
		discard: 'Discard',
		save: 'Save',
		cancel: 'Cancel',
		editor: 'Edit the proposal',
		posting: 'Posting…',
		posted: 'Posted',
		postFailed: 'Posting failed'
	};
</script>

<script lang="ts">
	import { useLabels } from './labels.js';
	import { tick, untrack, type Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { Button, Icon, Textarea, consumeEscape } from '@ruckc/truss-ui';
	import { Markdown } from '@ruckc/truss-markdown';
	import { useThread } from './internal/chat-context.js';
	import { inCommentList, setCommentList } from './internal/comment-context.js';

	let {
		text,
		title,
		busy = false,
		error,
		editable = true,
		draft = $bindable(),
		editing = $bindable(false),
		posted = $bindable(false),
		onpost,
		ondiscard,
		onsave,
		actions,
		code,
		link,
		allowRelative,
		labels,
		class: klass = '',
		...rest
	}: Omit<HTMLAttributes<HTMLElement>, 'children' | 'class' | 'title'> & {
		/** The proposed text, rendered as Markdown (nothing is injected as HTML). A new `text` replaces the draft (unless the editor is open: then Cancel shows the new text, Save keeps the edit) and leaves the posted state. Persist what `onsave` gives you into it. */
		text: string;
		/** A short title or kind shown above the body ("Proposed comment"). It names the card; without it the card is named "Proposed action". An `aria-label` or `aria-labelledby` you pass wins over both. */
		title?: string;
		/**
		 * Disables every action (they stay focusable), makes the editor read-only and shows a spinner on Post, for a wait the card does not know about.
		 * It does not hold back `posted`: a synchronous `onpost` is posted at once. To keep the card busy until the post is done, return the promise from `onpost`.
		 */
		busy?: boolean;
		/** Why the last post failed, shown in the card as an alert. The card clears its busy state on failure; report the error here, and clear it yourself when the user retries. */
		error?: string;
		/** Show the Edit button (default `true`). */
		editable?: boolean;
		/**
		 * The edited text. Bindable. `undefined` (the default) while the card shows `text` unedited; while the editor is open it is the text being typed, so binding it with `editing` keeps an edit in progress across navigation.
		 * A restored `draft` wins over a `text` that changed while the card was away.
		 */
		draft?: string;
		/** The editor is open. Bindable. */
		editing?: boolean;
		/** `onpost` succeeded (it returned, or its promise resolved): Post is replaced by a "Posted" status and the built-in actions are hidden. Bindable: set it back to `false` to offer the actions again; a new `text` resets it too. Usually you remove the card once posted instead. */
		posted?: boolean;
		/**
		 * Called by Post with the current text (the draft, else `text`). Named `onpost`, not `onsend` (ChatComposer's: send what the user typed) or `onsubmit` (a DOM form event): the user publishes what the agent proposed.
		 * A returned promise (any thenable) keeps the card busy until it settles: when it resolves the card is `posted`; when it rejects, busy ends, the failure is announced and nothing is thrown further. A synchronous throw is treated the same.
		 * So rethrow after handling an error (set `error`), or the card treats the post as done. A second Post while one is pending or after `posted` does nothing.
		 */
		onpost: (text: string) => unknown;
		/** Called by Discard. Without it there is no Discard button. */
		ondiscard?: () => void;
		/** Called by Save with the edited text, only when it differs from the text the editor opened with. Save is disabled for a blank text. Persist it into `text`. */
		onsave?: (text: string) => void;
		/** Extra buttons after the built-in ones, shown in every state (decide with the arguments): the current text, whether the card is busy, editing, or posted. */
		actions?: Snippet<[{ text: string; busy: boolean; editing: boolean; posted: boolean }]>;
		/** Renders a fenced code block of the Markdown in place of the default `<pre><code>`, e.g. with `truss-code`. Defaults to the thread's `code` inside a `ChatThread`. */
		code?: Snippet<[{ lang: string; text: string }]>;
		/** Renders a Markdown link in place of the default `<a>`, e.g. for client-side routing. Defaults to the thread's `link` inside a `ChatThread`. */
		link?: Snippet<[{ href: string; children: Snippet }]>;
		/** Also render the Markdown's links within your site, `/` paths and `#` fragments (`allowRelative` of `Markdown`). Defaults to the thread's `allowRelative` inside a `ChatThread`. They open in the same tab, and reach `link` like the others. */
		allowRelative?: boolean;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<ProposalCardLabels>;
		/** Other attributes (`data-testid`, `id`, `aria-label`, ...) go to the root `<article>`. `class` is added to it. */
		class?: string;
	} = $props();

	const L = useLabels('ProposalCard', DEFAULTS, () => labels);
	const thread = useThread();
	const listItem = inCommentList();
	setCommentList(false); // a card in `actions` (or a dialog opened from there) is not an entry of the list
	const codeSnippet = $derived(code ?? thread?.code);
	const linkSnippet = $derived(link ?? thread?.link);
	const relative = $derived(allowRelative ?? thread?.allowRelative);
	const id = $props.id();
	/** A name the consumer gave wins over the title and the default. */
	const named = $derived(rest['aria-label'] !== undefined || rest['aria-labelledby'] !== undefined);

	let pending = $state(false);
	let live = $state('');
	let root: HTMLElement;
	let status = $state<HTMLElement>();
	/** Set before `onpost` runs, so a second activation in the same task cannot post twice. */
	let latch = false;
	/** The draft before the editor opened (Cancel and an unchanged Save restore it) and the text it opened with (Save compares). */
	let before: string | undefined;
	let opened: string | undefined;
	/** `text` changed while the editor was open: Cancel shows the new text. */
	let stale = false;
	/** Focus is inside the card (for the hand-off to the thread when the card is removed). */
	let inside = false;
	let destroyed = false;

	const working = $derived(busy || pending);
	const current = $derived(draft ?? text);
	const blank = $derived(!current.trim());
	const hasFocus = () => root.contains(document.activeElement);
	const lost = () => document.activeElement === null || document.activeElement === document.body;

	// a new `text` from the agent replaces the draft (not under an open editor) and leaves the posted state
	let seen = untrack(() => text);
	$effect.pre(() => {
		const t = text;
		if (t === seen) return;
		seen = t;
		untrack(() => {
			posted = false;
			if (editing) stale = true;
			else draft = undefined;
		});
	});

	// leaving the posted state (a new text, or the consumer resets `posted`): focus on the "Posted" status moves to Post.
	// A pre effect runs before the status is removed, so it can still see the focus there.
	let wasPosted = untrack(() => posted);
	$effect.pre(() => {
		const p = posted;
		if (wasPosted && !p && status && status === document.activeElement) moveFocus('[data-proposal-post]');
		wasPosted = p;
	});

	function announce(message: string) {
		if (thread) return thread.announce(message);
		live = '';
		setTimeout(() => (live = message), 50);
	}
	async function moveFocus(selector: string) {
		await tick();
		root?.querySelector<HTMLElement>(selector)?.focus();
	}
	function edit() {
		before = draft;
		opened = current;
		draft = current;
		editing = true;
		moveFocus('textarea');
	}
	function close() {
		editing = false;
		stale = false;
		moveFocus('[data-proposal-edit]');
	}
	function cancel() {
		draft = stale ? undefined : before;
		close();
	}
	function save() {
		const value = current;
		const changed = value !== (opened ?? seen);
		if (!changed) draft = stale ? undefined : before; // nothing was edited: show what was there before (or the agent's newer text)
		close();
		if (changed) onsave?.(value);
	}
	async function post() {
		if (working || posted || latch || blank) return;
		latch = true;
		try {
			const result = onpost(current) as PromiseLike<unknown> | undefined;
			if (typeof result?.then === 'function') {
				pending = true;
				announce(L.posting);
				await result;
			}
			if (destroyed) return;
			const focused = hasFocus(); // judged when the post completes: a late resolve does not pull focus back
			posted = true;
			announce(L.posted);
			await tick();
			if (focused && lost()) status?.focus();
		} catch {
			if (!destroyed) announce(L.postFailed); // the consumer reports the reason through `error`
		} finally {
			pending = false;
			latch = false;
		}
	}
	function onkeydown(e: KeyboardEvent) {
		if (e.isComposing) return;
		if (e.key === 'Escape') {
			consumeEscape(e); // used up here, even while busy: it must not also close a surrounding dialog or drawer
			if (!working) cancel();
		} else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
			e.preventDefault();
			if (!working && !blank) save();
		}
	}
	const onfocusin = () => (inside = true);
	const onfocusout = (e: FocusEvent) => {
		const to = e.relatedTarget as Node | null;
		if (to) inside = root.contains(to);
		// focus left to nothing (a click on the page): forget it, unless the card itself is being removed
		else queueMicrotask(() => root?.isConnected && !hasFocus() && (inside = false));
	};
	// removed while it had focus (the consumer dropped it once posted): inside a ChatThread, focus goes to the log, not to <body>
	$effect(() => () => {
		destroyed = true;
		if (inside && thread) queueMicrotask(() => lost() && thread.focus());
	});
</script>

{#snippet card()}
	<article
		{...rest}
		bind:this={root}
		data-tr-proposal-card
		class={['pc', klass]}
		data-posted={posted || undefined}
		data-busy={working || undefined}
		aria-labelledby={named ? rest['aria-labelledby'] : title ? `${id}-t` : undefined}
		aria-label={named ? rest['aria-label'] : title ? undefined : L.proposal}
		{onfocusin}
		{onfocusout}
	>
		{#if title}<strong class="title" id="{id}-t">{title}</strong>{/if}
		{#if editing}
			<Textarea bind:value={() => current, (v) => (draft = v)} aria-label={L.editor} autosize rows={3} maxRows={16} readonly={working} {onkeydown} />
		{:else}
			<div class="body"><Markdown text={current} code={codeSnippet} link={linkSnippet} allowRelative={relative} /></div>
		{/if}
		{#if error}<p class="error" role="alert">{error}</p>{/if}
		<div class="actions">
			{#if posted}
				<span class="posted" tabindex="-1" bind:this={status}><Icon name="tick" />{L.posted}</span>
			{:else if editing}
				<Button size="sm" icon="save" disabled={working || blank} focusableWhenDisabled onclick={save}>{L.save}</Button>
				<Button size="sm" variant="outlined" disabled={working} focusableWhenDisabled onclick={cancel}>{L.cancel}</Button>
			{:else}
				<Button size="sm" icon="send" loading={working} disabled={blank} focusableWhenDisabled onclick={post} data-proposal-post>{L.post}</Button>
				{#if editable}<Button size="sm" variant="outlined" icon="edit" disabled={working} focusableWhenDisabled onclick={edit} data-proposal-edit>{L.edit}</Button>{/if}
				{#if ondiscard}<Button size="sm" variant="minimal" intent="neutral" icon="trash" disabled={working} focusableWhenDisabled onclick={() => ondiscard!()}>{L.discard}</Button>{/if}
			{/if}
			{#if actions}{@render actions({ text: current, busy: working, editing, posted })}{/if}
		</div>
		<!-- not aria-busy on the card: a live region inside a busy one may be held back; the Post button carries aria-busy -->
		{#if !thread}<div class="tr-visually-hidden" role="status" aria-live="polite" aria-atomic="true">{live}</div>{/if}
	</article>
{/snippet}

{#if listItem}<li class="pc-item">{@render card()}</li>{:else}{@render card()}{/if}

<style>
	/* the attention frame of QuestionForm: something here waits for the user */
	.pc { display: flex; flex-direction: column; gap: var(--tr-space-3); min-width: 0; max-width: 100%; box-sizing: border-box; padding: var(--tr-space-4); border: 2px solid var(--tr-primary); border-radius: var(--tr-radius-lg); background: var(--tr-surface-container-low); }
	.pc[data-posted] { border-color: var(--tr-outline-variant); }
	.pc-item { display: block; min-width: 0; max-width: 100%; }
	.title { color: var(--tr-primary-text, var(--tr-primary)); font-size: var(--tr-text-sm); font-weight: 600; overflow-wrap: anywhere; }
	.body { min-width: 0; max-width: 100%; overflow-wrap: anywhere; line-height: 1.5; color: var(--tr-on-surface); }
	.error { margin: 0; color: var(--tr-danger); font-size: var(--tr-text-sm); overflow-wrap: anywhere; }
	.actions { display: flex; flex-wrap: wrap; align-items: center; gap: var(--tr-space-2); }
	.posted { display: inline-flex; align-items: center; gap: var(--tr-space-1); min-height: var(--tr-control-h-sm); color: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); font-weight: 600; }
	.posted :global(svg) { color: var(--tr-success); }
	.posted:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); border-radius: var(--tr-radius-sm); }
</style>
