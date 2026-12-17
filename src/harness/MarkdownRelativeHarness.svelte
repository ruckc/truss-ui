<script lang="ts">
	import { ChatMessage, ChatThread, Comment, CommentThread, ProposalCard } from '@ruckc/truss-chat';

	/** #381: `allowRelative` through the chat components. `own` is the message's own setting inside a thread. */
	let { text, via = 'message', allowRelative, own, snippet = false }: { text: string; via?: 'message' | 'reasoning' | 'thread' | 'comment' | 'proposal' | 'thread-proposal'; allowRelative?: boolean; own?: boolean; snippet?: boolean } = $props();
	const link = $derived(snippet ? custom : undefined);
</script>

{#snippet custom(l: { href: string; children: import('svelte').Snippet })}
	<a data-testid="custom-link" data-href={l.href} href="#route">{@render l.children()}</a>
{/snippet}

{#if via === 'message'}
	<ChatMessage {text} {link} {allowRelative} />
{:else if via === 'reasoning'}
	<ChatMessage reasoning={text} showReasoning {link} {allowRelative} />
{:else if via === 'thread'}
	<ChatThread {link} {allowRelative}><ChatMessage {text} allowRelative={own} /></ChatThread>
{:else if via === 'comment'}
	<CommentThread><Comment author="Ada" {text} {link} {allowRelative} /></CommentThread>
{:else if via === 'proposal'}
	<ProposalCard {text} {link} {allowRelative} onpost={() => {}} />
{:else}
	<ChatThread {link} {allowRelative}><ProposalCard {text} onpost={() => {}} /></ChatThread>
{/if}
