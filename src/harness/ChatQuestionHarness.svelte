<script lang="ts">
	import { ChatThread, ChatMessage, QuestionForm } from '@ruckc/truss-chat';

	/** A thread with a QuestionForm card taller than the thread, for the "Jump to latest" pill (#219). */
	let { follow = $bindable(true), height = 420, options = 14, before = 6, after = 0 }: { follow?: boolean; height?: number; options?: number; before?: number; after?: number } = $props();
	const questions = $derived([{ header: 'Plan', question: 'Which of these should we do first?', options: Array.from({ length: options }, (_, i) => ({ label: `Option ${i + 1}`, description: `What option ${i + 1} would change` })) }]);
</script>

<div style="height: {height}px; display: flex; flex-direction: column" data-testid="host">
	<ChatThread bind:follow>
		{#each Array.from({ length: before }, (_, i) => i) as i (i)}
			<ChatMessage role={i % 2 ? 'assistant' : 'user'} text={`Message ${i + 1}\nsecond line of ${i + 1}\nthird line of ${i + 1}`} />
		{/each}
		<QuestionForm {questions} onskip={() => {}} onsubmit={() => {}} />
		{#each Array.from({ length: after }, (_, i) => i) as i (i)}
			<ChatMessage role="assistant" text={`Later ${i + 1}\nsecond line\nthird line`} />
		{/each}
	</ChatThread>
</div>
