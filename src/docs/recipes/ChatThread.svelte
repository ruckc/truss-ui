<script lang="ts">
	import { onDestroy } from 'svelte';
	import { ChatThread, ChatMessage, ToolCall, ChatStatus, ChatComposer, QuestionForm, formatToolName, type QuestionAnswer } from '@ruckc/truss-chat';

	type Tool = { name: string; status: 'pending' | 'in_progress' | 'completed' | 'failed' };
	type Msg = { id: number; role: 'user' | 'assistant'; text: string; streaming?: boolean; tools?: Tool[] };

	const questions = [
		{ header: 'Scope', question: 'Which part of the app should I look at?', options: [{ label: 'Frontend', description: 'Components, styles and routes' }, { label: 'Backend', description: 'API handlers and the database' }] },
		{ question: 'What should I check?', multiSelect: true, options: [{ label: 'Types' }, { label: 'Tests', description: 'Unit and end-to-end' }, { label: 'Lint' }] }
	];

	let draft = $state('');
	let messages = $state<Msg[]>([{ id: 0, role: 'assistant', text: 'Hi! Ask me to **review** something. I will ask a couple of questions first.' }]);
	let status = $state<string | null>(null);
	let asking = $state(false);
	let busy = $state(false);
	let nextId = 1;
	const timers = new Set<ReturnType<typeof setTimeout>>();
	const later = (fn: () => void, ms: number) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };
	onDestroy(() => timers.forEach(clearTimeout));

	function send(text: string) {
		messages.push({ id: nextId++, role: 'user', text });
		busy = true;
		status = 'Starting…';
		later(() => (status = 'Thinking…'), 600);
		later(() => { status = null; asking = true; }, 1400);
	}

	function reply(note: string) {
		const text = `${note}\n\nHere is what I found:\n\n- one **unused** import\n- a missing \`await\`\n\n\`\`\`ts\nconst rows = await db.query(sql); // was missing await\n\`\`\``;
		const msg: Msg = { id: nextId++, role: 'assistant', text: '', streaming: true, tools: [{ name: 'mcp__repo__read_file', status: 'pending' }, { name: 'mcp__repo__run_tests', status: 'pending' }] };
		messages.push(msg);
		const m = messages[messages.length - 1];
		later(() => (m.tools![0].status = 'in_progress'), 200);
		later(() => { m.tools![0].status = 'completed'; m.tools![1].status = 'in_progress'; }, 900);
		later(() => (m.tools![1].status = 'completed'), 1600);
		const words = text.split(/(?<=\s)/);
		words.forEach((w, i) => later(() => (m.text += w), 400 + i * 45));
		later(() => { m.streaming = false; busy = false; }, 400 + words.length * 45 + 100);
	}

	const submit = (answers: QuestionAnswer[]) => {
		asking = false;
		reply(`Looking at **${answers[0].selected[0] ?? answers[0].other}**, checking ${answers[1].selected.join(', ').toLowerCase() || 'everything'}.`);
	};
	const skip = () => {
		asking = false;
		reply('No problem, I will use my defaults.');
	};

	const code = `<script lang="ts">
  import { ChatThread, ChatMessage, ToolCall, ChatStatus, ChatComposer, QuestionForm, formatToolName } from '@ruckc/truss-chat';
<\/script>

<ChatThread>
  {#each messages as m (m.id)}
    <ChatMessage role={m.role} text={m.text} streaming={m.streaming}>
      {#snippet tools()}
        {#each m.tools ?? [] as t}<ToolCall name={t.name} status={t.status} formatName={formatToolName} />{/each}
      {/snippet}
    </ChatMessage>
  {/each}
  {#if status}<ChatStatus label={status} />{/if}
  {#if asking}<QuestionForm {questions} onsubmit={submit} onskip={skip} />{/if}
</ChatThread>
<ChatComposer bind:value={draft} {busy} onsend={send} />`;
</script>

<h2>Recipe: a streaming conversation</h2>
<p>
	The thread fills the height you give its container (a flex column, or any box with a height), follows the newest message while a reply streams in, and stops following when
	you scroll up, showing <em>Jump to latest</em>. A message that flips <code>streaming</code> from <code>true</code> to <code>false</code> is announced once to screen readers, not word by word.
	This demo fakes the model: send any message, answer the questions, and watch the reply stream with its tool calls.
</p>
<div class="demo">
	<div class="chat">
		<ChatThread>
			{#each messages as m (m.id)}
				<ChatMessage role={m.role} text={m.text} streaming={m.streaming}>
					{#snippet tools()}
						{#each m.tools ?? [] as t (t.name)}<ToolCall name={t.name} status={t.status} formatName={formatToolName} />{/each}
					{/snippet}
				</ChatMessage>
			{/each}
			{#if status}<ChatStatus label={status} />{/if}
			{#if asking}<QuestionForm {questions} onsubmit={submit} onskip={skip} />{/if}
		</ChatThread>
		<ChatComposer bind:value={draft} {busy} onsend={send} placeholder="Ask for a review…" />
	</div>
</div>
<pre><code>{code}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
	.chat { display: flex; flex-direction: column; gap: 8px; height: 480px; }
</style>
