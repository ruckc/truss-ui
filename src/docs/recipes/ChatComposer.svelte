<script lang="ts">
	import { ChatComposer } from '@ruckc/truss-chat';
	import { Button } from '@ruckc/truss-ui';

	let value = $state('');
	let sent = $state<string[]>([]);
	let busy = $state(false);
	const send = (text: string) => {
		sent.push(text);
		busy = true;
		setTimeout(() => (busy = false), 1200);
	};
	const code = `<ChatComposer bind:value {busy} onsend={(text) => ask(text)} />

<!-- Ctrl/Cmd+Enter sends, Enter adds a newline -->
<ChatComposer bind:value sendOn="mod-enter" maxRows={6} placeholder="Message the agent" />

<!-- extra buttons beside the send button -->
<ChatComposer bind:value onsend={ask}>
  {#snippet actions()}<Button variant="minimal" icon="paperclip" aria-label="Attach" />{/snippet}
</ChatComposer>

<!-- key hook: preventDefault() skips the built-in send/newline handling (history, completion, Esc-to-stop) -->
<ChatComposer bind:this={composer} bind:value onkeydown={(e) => { if (e.key === 'ArrowUp' && !value) { e.preventDefault(); value = last; } }} />

<!-- focus and caret control, and untrimmed text (onsend gets the raw draft as its second argument either way) -->
composer.focus();
composer.select(value.length);   // caret at the end; select(1, 4) selects a range
<ChatComposer bind:value trim={false} onsend={(text, raw) => ask(text)} />

<!-- attributes on the textarea and the send button, a taller starting field, and Stop instead of the spinner while busy -->
<ChatComposer bind:value {busy} minRows={2} onsend={ask} onstop={() => abort()}
  inputAttrs={{ 'data-testid': 'prompt', 'aria-keyshortcuts': 'Control+K', title: 'Ask the agent' }}
  sendAttrs={{ 'data-testid': 'send', title: 'Send (Enter)' }} />`;
</script>

<h2>Recipe: the composer</h2>
<p>
	The field grows with its text up to <code>maxRows</code> and then scrolls. <kbd>Enter</kbd> sends and <kbd>Shift</kbd>+<kbd>Enter</kbd> adds a newline (or, with <code>sendOn="mod-enter"</code>,
	<kbd>Ctrl</kbd>/<kbd>Cmd</kbd>+<kbd>Enter</kbd> sends). The <kbd>Enter</kbd> that confirms an IME candidate never sends. <code>onsend</code> receives the trimmed text and the field is cleared.
	While <code>busy</code> the send button shows a spinner and nothing is sent, but you can keep typing the next message. <code>onkeydown</code> runs first on every keydown (also during IME composition, so check <code>e.isComposing</code>); <code>e.preventDefault()</code> skips the built-in handling.
	<code>inputAttrs</code> and <code>sendAttrs</code> put attributes (<code>data-testid</code>, <code>title</code>, <code>aria-keyshortcuts</code>) on the textarea and the send button, since other attributes go to the root. <code>minRows</code> sets the starting height (default 1).
	With <code>onstop</code>, an enabled Stop button replaces the send button while <code>busy</code>; without it the spinner stays.
	<code>focus()</code> and <code>select(start?, end?)</code> are exported; <code>trim={'{'}false{'}'}</code> sends the text untrimmed. The text is at least 16px on touch screens so browsers do not zoom on focus.
</p>
<div class="demo">
	<ChatComposer bind:value {busy} onsend={send} onstop={() => (busy = false)} minRows={2}>
		{#snippet actions()}<Button variant="minimal" icon="paperclip" aria-label="Attach" />{/snippet}
	</ChatComposer>
	{#if sent.length}<p class="log">Sent: {sent.map((s) => JSON.stringify(s)).join(', ')}</p>{/if}
</div>
<pre><code>{code}</code></pre>

<style>
	.demo { max-width: 520px; margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
	.log { margin: 8px 0 0; color: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); overflow-wrap: anywhere; }
</style>
