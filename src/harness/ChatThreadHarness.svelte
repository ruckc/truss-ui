<script lang="ts">
	import { ChatThread, ChatMessage } from '@ruckc/truss-chat';

	let {
		count = 3,
		tail = $bindable(''),
		streaming = $bindable(false),
		follow = $bindable(true),
		height = 240,
		announceLast = false,
		onfinish
	}: { count?: number; tail?: string; streaming?: boolean; follow?: boolean; height?: number; announceLast?: boolean; onfinish?: () => void } = $props();
</script>

<div style="height: {height}px; display: flex; flex-direction: column" data-testid="host">
	<ChatThread bind:follow data-testid="thread">
		{#each Array.from({ length: count }, (_, i) => i) as i (i)}
			<ChatMessage role={i % 2 ? 'assistant' : 'user'} text={`Message ${i + 1}\nsecond line of ${i + 1}\nthird line of ${i + 1}`} />
		{/each}
		<ChatMessage role="assistant" text={tail} {streaming} {onfinish} announce={announceLast} data-testid="tail" />
	</ChatThread>
</div>
