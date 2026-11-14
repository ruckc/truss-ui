# @ruckc/truss-chat

Chat building blocks for [Truss UI](https://truss.ruck.io): thread, messages, reasoning, tool calls, composer, status line, a question form, a conversation list (`ChatSessions`) and a conversation title row (`ChatTitle`).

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

## License

MIT
