<script lang="ts">
	import { ChatThread, ChatMessage } from '@ruckc/truss-chat';

	let {
		showReasoning = $bindable(false),
		storageKey,
		reasoning = $bindable('Let me **think** about the `question`.\n\n- check the input\n- compare options'),
		streaming = $bindable(false),
		text = $bindable('The answer is 42.'),
		own = $bindable<boolean | undefined>(undefined),
		count = 2,
		onfinish
	}: { showReasoning?: boolean; storageKey?: string; reasoning?: string; streaming?: boolean; text?: string; own?: boolean | undefined; count?: number; onfinish?: () => void } = $props();
</script>

<div style="height: 360px; display: flex; flex-direction: column" data-testid="host">
	<ChatThread bind:showReasoning reasoningStorageKey={storageKey} data-testid="thread">
		{#each Array.from({ length: count }, (_, i) => i) as i (i)}
			<ChatMessage role="assistant" text="Earlier answer {i + 1}." reasoning="Earlier reasoning {i + 1}." data-testid="earlier-{i}" />
		{/each}
		<ChatMessage role="assistant" {text} {reasoning} {streaming} {onfinish} bind:showReasoning={own} announce data-testid="tail" />
		<ChatMessage role="assistant" text="No reasoning here." data-testid="plain" />
	</ChatThread>
</div>
