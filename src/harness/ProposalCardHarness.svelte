<script lang="ts">
	import { ChatThread, CommentThread, Comment, ProposalCard } from '@ruckc/truss-chat';
	import { Button, Dialog } from '#lib';
	import { FR } from './french';
	import { fn } from './kit';

	/**
	 * #361: a ProposalCard as gcit wires it. `async` makes `onpost` return a promise that the test settles with `__h.call('resolve')`
	 * or `__h.call('reject')`; `readme` wires `onpost` exactly as the package README does (set `error`, rethrow, remove on success).
	 * `host` puts the card in a ChatThread (whose `code` snippet the Markdown inherits), a CommentThread, a Comment inside one
	 * (`nested`), a Dialog opened from a Comment (`nested-dialog`) or an open Dialog. `actions` adds an extra button that shows its
	 * arguments; `__h.call('remove')` unmounts the card and `__h.call('remount')` mounts a new one with the same bound state.
	 */
	let {
		text = 'Reply to the reporter:\n\nThe export **times out** after 30 s; bump `timeout` in the job.\n\n```sh\nnpm run export\n```',
		title = false,
		busy = false,
		error = $bindable(),
		editable = true,
		draft = $bindable(),
		editing = $bindable(false),
		posted = $bindable(false),
		discard = true,
		save = true,
		actions = false,
		async = false,
		readme = false,
		host = 'none',
		named = false,
		labels = false
	}: { text?: string; title?: boolean; busy?: boolean; error?: string; editable?: boolean; draft?: string; editing?: boolean; posted?: boolean; discard?: boolean; save?: boolean; actions?: boolean; async?: boolean; readme?: boolean; host?: 'none' | 'thread' | 'comments' | 'composer' | 'nested' | 'nested-dialog' | 'dialog'; named?: boolean; labels?: boolean } = $props();

	let settle: { resolve: () => void; reject: (e: unknown) => void } | undefined;
	/** Settles the promise the last Post returned. */
	export const resolve = () => settle?.resolve();
	export const reject = () => settle?.reject(new Error('The server said no'));
	let shown = $state(true);
	let generation = $state(0);
	export const remove = () => (shown = false);
	export const remount = () => generation++;
	let dialogOpen = $state(true);
	const posts = fn('post');
	const extra = fn('extra');
	const removed = fn('removed');
	const request = () => new Promise<void>((resolve, reject) => (settle = { resolve, reject }));
	const api = { postComment: (t: string) => (posts(t), request()) };
	// the README's wiring, verbatim apart from the names
	const readmePost = async (t: string) => {
		error = undefined;
		try {
			await api.postComment(t);
			shown = false;
			removed();
		} catch (e) {
			error = (e as Error).message;
			throw e;
		}
	};
	const onpost = (t: string) => {
		if (readme) return readmePost(t);
		posts(t);
		if (async) return request();
	};
</script>

{#snippet code({ lang, text }: { lang: string; text: string })}<pre data-testid="thread-code" data-lang={lang}>{text}</pre>{/snippet}
{#snippet extras(a: { text: string; busy: boolean; editing: boolean; posted: boolean })}<Button size="sm" variant="minimal" disabled={a.busy} focusableWhenDisabled onclick={() => extra(a)}>Copy</Button>{/snippet}

{#snippet card()}
	{#if shown}
		{#key generation}
			<ProposalCard
				{text}
				title={title ? 'Proposed comment' : undefined}
				{busy}
				{error}
				{editable}
				bind:draft
				bind:editing
				bind:posted
				{onpost}
				ondiscard={discard ? fn('discard') : undefined}
				onsave={save ? fn('save') : undefined}
				actions={actions ? extras : undefined}
				labels={labels ? FR.ProposalCard : undefined}
				aria-label={named ? 'Reply suggestion' : undefined}
				data-testid="card"
			/>
		{/key}
	{/if}
{/snippet}

<div style="width: 360px" data-testid="host">
	{#if host === 'thread'}
		<div style="height: 420px; display: flex; flex-direction: column"><ChatThread {code}>{@render card()}</ChatThread></div>
	{:else if host === 'comments'}
		<CommentThread label="Issue 42">
			<Comment author="Dana Customer" text="The export fails." />
			{@render card()}
		</CommentThread>
	{:else if host === 'composer'}
		<CommentThread label="Issue 42">
			<Comment author="Dana Customer" text="The export fails." />
			{#snippet composer()}{@render card()}{/snippet}
		</CommentThread>
	{:else if host === 'nested' || host === 'nested-dialog'}
		<CommentThread label="Issue 42">
			<Comment author="Triage Bot">
				{#if host === 'nested'}{@render card()}{:else}<Dialog bind:open={dialogOpen} title="Review">{@render card()}</Dialog>{/if}
			</Comment>
		</CommentThread>
	{:else if host === 'dialog'}
		<Dialog bind:open={dialogOpen} title="Review" onclose={fn('dialogclose')}>{@render card()}</Dialog>
	{:else}
		{@render card()}
	{/if}
</div>
