# @ruckc/truss-chat

Chat building blocks for [Truss UI](https://truss.ruck.io): thread, messages, reasoning, tool calls, composer, status line and a question form.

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

## License

MIT
