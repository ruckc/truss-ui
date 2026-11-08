<script lang="ts">
	import { ChatMessage, ChatThread, ToolCall } from '@ruckc/truss-chat';
	import { Markdown } from '@ruckc/truss-markdown';

	const reply = 'You can sort with `Array.prototype.toSorted`:\n\n```ts\nconst sorted = items.toSorted((a, b) => a.n - b.n);\n```\n\nSee [MDN](https://developer.mozilla.org/) for details.';

	const code = `<!-- assistant text is Markdown by default; user text is plain -->
<ChatMessage role="user" text="Sort my **items**" />
<ChatMessage role="assistant" text={reply} />

<!-- opt in or out per message -->
<ChatMessage role="user" text={text} markdown />
<ChatMessage role="assistant" text={text} plain />

<!-- take over the body: your own renderer, highlighter or link handling -->
<ChatMessage role="assistant">
  {#snippet content()}<Markdown text={reply} {code} {link} />{/snippet}
</ChatMessage>

<!-- tool calls under the text, and a streaming state -->
<ChatMessage role="assistant" text={partial} streaming onfinish={() => (busy = false)}>
  {#snippet tools()}<ToolCall name="read_file" status="completed" />{/snippet}
</ChatMessage>`;
	const thought = 'The user wants a **sort**.\n\n- numbers: compare with `a - b`\n- keep the original array';
	const reasoningCode = `<!-- reasoning streams like text and is hidden behind a Show/Hide reasoning button -->
<ChatMessage role="assistant" text={answer} reasoning={thinking} {streaming} />

<!-- one setting for the whole thread, remembered per browser; any message's button updates it -->
<ChatThread bind:showReasoning reasoningStorageKey="chat:show-reasoning">
  <ChatMessage role="assistant" text={answer} reasoning={thinking} />
</ChatThread>

<!-- or control a single message: this prop wins over the thread -->
<ChatMessage role="assistant" text={answer} reasoning={thinking} bind:showReasoning={open} />`;
</script>

<h2>Recipe: rendering a message</h2>
<p>
	<code>text</code> is rendered as Markdown for assistant messages and as plain text, with whitespace and line breaks kept, for user messages, since people type literal asterisks and underscores.
	Rendering never injects HTML: the Markdown is parsed to a tree and drawn with Svelte elements, so <code>&lt;script&gt;</code> and <code>javascript:</code> links come out as text.
	Set <code>markdown</code> to render a user message too, or <code>plain</code> to show an assistant message as written. The <code>content</code> snippet (or <code>children</code>) replaces the
	body entirely; use it to pass the <code>code</code> and <code>link</code> overrides of <code>Markdown</code>, or your own component.
</p>
<div class="demo">
	<ChatMessage role="user" text="Sort my **items** (this stays plain)" />
	<ChatMessage role="assistant" text={reply}>
		{#snippet tools()}<ToolCall name="mcp__docs__search_web" status="completed" />{/snippet}
	</ChatMessage>
	<ChatMessage role="assistant" plain text={'plain: **not bold**\n  keeps   spacing'} />
	<ChatMessage role="assistant">
		{#snippet content()}<Markdown text="Rendered through a **content** snippet." />{/snippet}
	</ChatMessage>
	<ChatMessage role="assistant" text="Streaming reply" streaming />
</div>
<pre><code>{code}</code></pre>
<p>
	<code>streaming</code> sets <code>aria-busy</code> and shows a typing indicator (turn it off with <code>typing=&#123;false&#125;</code>). When it turns <code>false</code>, <code>onfinish</code> fires and,
	inside a <code>ChatThread</code>, the reply is announced once to screen readers (the first 300 characters). For a reply that arrives whole, set <code>announce</code> to have it read when it appears.
</p>

<h3>Reasoning</h3>
<p>
	<code>reasoning</code> is the model's thinking, streamed incrementally like <code>text</code> and drawn as Markdown in a subdued block (muted colour, left border, smaller text) above the answer.
	It is <strong>hidden by default</strong> behind a <em>Show reasoning</em> / <em>Hide reasoning</em> button (<code>aria-expanded</code>, <code>aria-controls</code>); while it is hidden and the reply is <code>streaming</code> the button says <em>Thinking…</em>.
	Whether it is shown is decided in this order: the message's own <code>showReasoning</code> if set, then the <code>showReasoning</code> of the enclosing <code>ChatThread</code>, then hidden.
	Without an own value, the button updates the thread's setting, so one choice covers every message, and <code>reasoningStorageKey</code> on the thread keeps it in <code>localStorage</code> (SSR-safe; unavailable storage is ignored).
	Reasoning is never read out by the thread's live region: only the answer is announced.
</p>
<div class="demo">
	<ChatThread>
		<ChatMessage role="assistant" text="Use `toSorted` with a comparator." reasoning={thought} />
	</ChatThread>
</div>
<pre><code>{reasoningCode}</code></pre>

<style>
	.demo { display: flex; flex-direction: column; gap: 12px; margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
