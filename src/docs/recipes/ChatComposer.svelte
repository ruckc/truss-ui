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
</ChatComposer>`;
</script>

<h2>Recipe: the composer</h2>
<p>
	The field grows with its text up to <code>maxRows</code> and then scrolls. <kbd>Enter</kbd> sends and <kbd>Shift</kbd>+<kbd>Enter</kbd> adds a newline (or, with <code>sendOn="mod-enter"</code>,
	<kbd>Ctrl</kbd>/<kbd>Cmd</kbd>+<kbd>Enter</kbd> sends). The <kbd>Enter</kbd> that confirms an IME candidate never sends. <code>onsend</code> receives the trimmed text and the field is cleared.
	While <code>busy</code> the send button shows a spinner and nothing is sent, but you can keep typing the next message. The text is at least 16px on touch screens so browsers do not zoom on focus.
</p>
<div class="demo">
	<ChatComposer bind:value {busy} onsend={send}>
		{#snippet actions()}<Button variant="minimal" icon="paperclip" aria-label="Attach" />{/snippet}
	</ChatComposer>
	{#if sent.length}<p class="log">Sent: {sent.map((s) => JSON.stringify(s)).join(', ')}</p>{/if}
</div>
<pre><code>{code}</code></pre>

<style>
	.demo { max-width: 520px; margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
	.log { margin: 8px 0 0; color: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); overflow-wrap: anywhere; }
</style>
