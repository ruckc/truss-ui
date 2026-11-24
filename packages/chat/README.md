# @ruckc/truss-chat

Chat building blocks for [Truss UI](https://truss.ruck.io): thread, messages, an issue-style comment thread (`CommentThread`, `Comment`, `ThreadEvent`), reasoning, tool calls, composer, status line, a question form, a conversation list (`ChatSessions`) and a conversation title row (`ChatTitle`).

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

A conversation list with select, rename and archive (the component never edits `sessions`; apply the change in the callbacks):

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
/>
```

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

## License

MIT
