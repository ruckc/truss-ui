<script lang="ts">
	import { ChatMessage } from '@ruckc/truss-chat';
	import { Markdown } from '@ruckc/truss-markdown';

	let { text, via = 'markdown' }: { text: string; via?: 'markdown' | 'message' } = $props();
</script>

{#snippet link(l: { href: string; children: import('svelte').Snippet })}
	<a data-testid="custom-link" data-href={l.href} href="#route">{@render l.children()}</a>
{/snippet}
{#snippet code(c: { lang: string; text: string })}
	<figure data-testid="custom-code" data-lang={c.lang}>{c.text}</figure>
{/snippet}

{#if via === 'message'}
	<ChatMessage>
		{#snippet content()}<Markdown {text} {code} {link} />{/snippet}
	</ChatMessage>
{:else}
	<Markdown {text} {code} {link} />
{/if}
