<script lang="ts">
	import { ChatMessage, ChatThread } from '@ruckc/truss-chat';
	import { Markdown } from '@ruckc/truss-markdown';
	import { CodeBlock } from '@ruckc/truss-code';

	let { text, via = 'markdown' }: { text: string; via?: 'markdown' | 'message' | 'codeblock' | 'prop' | 'thread' | 'both' } = $props();
</script>

{#snippet link(l: { href: string; children: import('svelte').Snippet })}
	<a data-testid="custom-link" data-href={l.href} href="#route">{@render l.children()}</a>
{/snippet}
{#snippet code(c: { lang: string; text: string })}
	<figure data-testid="custom-code" data-lang={c.lang}>{c.text}</figure>
{/snippet}
{#snippet ownCode(c: { lang: string; text: string })}
	<figure data-testid="own-code" data-lang={c.lang}>{c.text}</figure>
{/snippet}

{#snippet fence(c: { lang: string; text: string })}
	<CodeBlock code={c.text} language={c.lang} copy />
{/snippet}

{#if via === 'codeblock'}
	<Markdown {text} code={fence} />
{:else if via === 'message'}
	<ChatMessage>
		{#snippet content()}<Markdown {text} {code} {link} />{/snippet}
	</ChatMessage>
{:else if via === 'prop'}
	<ChatMessage {text} {code} {link} reasoning={text} showReasoning />
{:else if via === 'thread'}
	<ChatThread {code} {link}><ChatMessage {text} /></ChatThread>
{:else if via === 'both'}
	<ChatThread {code} {link}><ChatMessage {text} code={ownCode} /></ChatThread>
{:else}
	<Markdown {text} {code} {link} />
{/if}
