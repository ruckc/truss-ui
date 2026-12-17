# @ruckc/truss-chat

Chat building blocks for [Truss UI](https://truss.ruck.io): thread, messages, an issue-style comment thread (`CommentThread`, `Comment`, `ThreadEvent`), a proposed-action card (`ProposalCard`), reasoning, tool calls, composer, status line, a question form, a conversation list (`ChatSessions`) and a conversation title row (`ChatTitle`).

Docs: <https://truss.ruck.io/docs/packages>

## Install

```sh
npm install @ruckc/truss-chat @ruckc/truss-ui @ruckc/truss-markdown
```

`svelte` (^5.20) and `@ruckc/truss-ui` are peer dependencies; message text is rendered with `@ruckc/truss-markdown`.

## Usage

```svelte
<script lang="ts">
	import { ChatThread, ChatMessage, ChatComposer } from '@ruckc/truss-chat';
	let value = $state('');
</script>

<ChatThread>
	<ChatMessage role="user" text="Hello" />
	<ChatMessage role="assistant" text="Hi! How can I help?" />
</ChatThread>
<ChatComposer bind:value onsend={(text) => console.log(text)} />
```

A conversation list with select, rename, archive and, with `ondelete`, delete after a confirmation (the component never edits `sessions`; apply the change in the callbacks):

```svelte
<script lang="ts">
	import { ChatSessions, type ChatSession } from '@ruckc/truss-chat';
	let sessions = $state<ChatSession[]>([{ id: 'a', title: 'Trip plan' }, { id: 'b', title: 'Budget' }]);
	let selected = $state('a');
</script>

<ChatSessions
	{sessions}
	bind:selected
	onrename={(id, title) => (sessions = sessions.map((s) => (s.id === id ? { ...s, title } : s)))}
	onarchive={(id, archived) => (sessions = sessions.map((s) => (s.id === id ? { ...s, archived } : s)))}
	ondelete={(id) => (sessions = sessions.filter((s) => s.id !== id))}
/>
```

Return the promise of your request from `ondelete` and the row is busy, with Delete disabled, until it settles. When it rejects the failure is announced and the reader can try again; show the reason yourself. A promise that never settles keeps the row busy, so give your request a timeout. If you return nothing, guard against a second delete of the same conversation yourself.

Links in Markdown text open only `http`, `https` and `mailto` addresses. Set `allowRelative` on `ChatThread` (or on one `ChatMessage`, `Comment` or `ProposalCard`) to also link to pages of your own app, e.g. citations like `[Station 123](/records/abc)`: `/` paths and `#` fragments, opened in the same tab. Anything that could leave your origin stays text.

An issue-tracker thread (comments between people and a bot, oldest first, with status lines and a reply box). It is a separate set from `ChatMessage` on purpose: a comment has an author with avatar, a role badge and a time, and the thread is a list of articles, not a live log of user/assistant turns.

```svelte
<script lang="ts">
	import { CommentThread, Comment, ThreadEvent, ChatComposer } from '@ruckc/truss-chat';
	let value = $state('');
</script>

<CommentThread label="Issue 42">
	<Comment author="Dana" role="Customer" time="2026-11-20T09:00:00Z" text="The export **times out**." />
	<Comment author="Truss Bot" role="Bot" roleIntent="accent" avatar="/bot.png" time={Date.now() - 300_000} text="Looking into it." />
	<ThreadEvent intent="success" text="Solution shared" time={Date.now()} />
	{#snippet composer()}<ChatComposer bind:value onsend={(text) => post(text)} placeholder="Reply" />{/snippet}
</CommentThread>
```

Markdown is rendered from the parsed tree (no `{@html}`), times use `RelativeTime` (the server renders the absolute UTC time, the browser the relative text once mounted, the title is always the absolute time), and `tone="self"` tints the reader's own comments.

A proposed action (a comment the agent drafted) that the user posts, edits or discards. The body is Markdown; Edit swaps it for a text field (focused, prefilled with the draft) with Save and Cancel, where Escape cancels and Ctrl/Cmd+Enter saves, and focus returns to Edit. Without a `title` the card is named "Proposed action" (an `aria-label` you pass wins).

```svelte
<script lang="ts">
	import { ProposalCard } from '@ruckc/truss-chat';
	let error = $state<string>();
</script>

<ProposalCard
	title="Proposed comment"
	text={proposal.text}
	{error}
	onpost={async (text) => {
		error = undefined;
		try {
			await api.postComment(text);
			remove(proposal);
		} catch (e) {
			error = e.message;
			throw e; // rethrow, or the card treats the post as done and shows "Posted"
		}
	}}
	ondiscard={() => remove(proposal)}
	onsave={(text) => (proposal.text = text)}
/>
```

- **Post** calls `onpost` once with the current text; another Post while it is pending, or after it succeeded, does nothing. Return the promise: the card is busy until it settles (every button is disabled but stays focusable, Post shows a spinner, the editor is read-only). The `busy` prop does the same for a wait the card does not know about, but it does not hold back the posted state. When the promise resolves (or `onpost` returns without one) the card is `posted`: a "Posted" status replaces the actions (bind `posted` and set it to `false` to offer them again; a new `text` resets it). When it rejects, the card clears busy and announces the failure; the rejection goes no further. So **rethrow** after handling an error, as above, or the card treats the post as done. Show the reason with `error` (an alert in the card) and clear it yourself when the user retries.
- **Edit, Save, Cancel**: `onsave` is called with the edited text when it changed; persist it into `text`. Save is disabled for a blank text. If `text` changes while the editor is open, Cancel shows the new text and Save keeps the edit. Bind `draft` and `editing` to keep an edit in progress across navigation; a restored `draft` wins over a `text` that changed while the card was away.
- **Announcements** ("Posting…", "Posted", "Posting failed") go through the `ChatThread` live region, or a status region in the card outside a thread. Inside a `CommentThread` the card is a list item (only as a direct entry: nested in a `Comment` it stays an article).
- **Removing the card.** Usually you remove it once posted or discarded. If it had focus, move focus somewhere sensible: the next proposal card, the message it answers, or the composer. Inside a `ChatThread` a removed card that had focus hands it to the thread's log rather than letting it fall to the page.

## License

MIT
