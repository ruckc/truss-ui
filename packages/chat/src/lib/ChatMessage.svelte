<script lang="ts">
	import { untrack, type Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { Markdown } from '@ruckc/truss-markdown';
	import { useThread } from './internal/chat-context.js';

	let {
		role = 'assistant',
		text,
		content,
		plain = false,
		markdown,
		streaming = false,
		typing = true,
		announce = false,
		label,
		onfinish,
		tools,
		class: klass = '',
		children,
		...rest
	}: Omit<HTMLAttributes<HTMLElement>, 'children' | 'class'> & {
		/** `user` messages are right-aligned bubbles; `assistant` messages are full-width prose. */
		role?: 'user' | 'assistant';
		/** The message text. Assistant messages render it as Markdown (paragraphs, headings, emphasis, code, lists, quotes, http/https/mailto links; nothing is injected as HTML), user messages as plain text with whitespace and line breaks preserved. See `plain` and `markdown`. Used when neither `content` nor `children` is given. */
		text?: string;
		/** The message body in place of `text`, chosen per message: `{#snippet content()}<Markdown text={m.text} />{/snippet}`. Takes precedence over `children`, `plain` and `markdown`. */
		content?: Snippet;
		/** The reply is still arriving. Sets `aria-busy`. When it turns `false` the message is finished: `onfinish` fires and, inside a `ChatThread`, the reply is announced once to screen readers. */
		streaming?: boolean;
		/** Show a typing indicator while `streaming`. */
		typing?: boolean;
		/** Announce the message when it first appears (inside a `ChatThread`), for a reply delivered whole instead of streamed. */
		announce?: boolean;
		/** Accessible name, and the speaker named in the announcement. Defaults to "You" or "Assistant". */
		label?: string;
		/** Called once when `streaming` changes from `true` to `false`. */
		onfinish?: () => void;
		/** Tool calls (typically `ToolCall` rows) shown under the text. */
		tools?: Snippet;
		/** Other attributes (`data-testid`, `id`, ...) go to the root `<article>`. `class` is added to it. */
		class?: string;
		/** Show `text` as plain text even for an assistant message. */
		plain?: boolean;
		/** Render `text` as Markdown even for a user message (they are plain text by default, since people type literal asterisks and underscores). Ignored when `plain` is set. */
		markdown?: boolean;
		/** The message body in place of `text`, for anything it cannot express. Same as `content`. */
		children?: Snippet;
	} = $props();

	const thread = useThread();
	let body: HTMLDivElement;
	const rich = $derived(!plain && (markdown ?? role === 'assistant'));
	const name = $derived(label ?? (role === 'user' ? 'You' : 'Assistant'));

	/** At most this many characters are read out; the full reply stays in the log. */
	const MAX = 300;
	function speak() {
		const said = body.textContent!.replace(/\s+/g, ' ').trim();
		thread?.announce(`${name}: ${said.length > MAX ? `${said.slice(0, MAX)}…` : said}`);
	}

	let was = false;
	$effect(() => {
		const now = streaming;
		if (was && !now)
			untrack(() => {
				onfinish?.();
				if (role === 'assistant') speak();
			});
		was = now;
	});
	$effect(() => {
		if (announce) untrack(speak);
	});
</script>

<article {...rest} class={['msg', klass]} data-role={role} data-streaming={streaming} aria-label={name} aria-busy={streaming}>
	<div class="body" bind:this={body}>
		{#if content}{@render content()}{:else if children}{@render children()}{:else if text}{#if rich}<Markdown {text} />{:else}<div class="plain">{text}</div>{/if}{/if}
		{#if streaming && typing}<span class="typing" aria-hidden="true"><i></i><i></i><i></i></span>{/if}
	</div>
	{#if tools}<div class="tools">{@render tools()}</div>{/if}
</article>

<style>
	.msg { display: flex; flex-direction: column; gap: var(--tr-space-2); min-width: 0; max-width: 100%; }
	.msg[data-role='user'] { align-self: flex-end; align-items: flex-end; max-width: min(85%, 60ch); }
	.body { min-width: 0; max-width: 100%; overflow-wrap: anywhere; line-height: 1.5; color: var(--tr-on-surface); }
	[data-role='user'] .body { padding: var(--tr-space-2) var(--tr-space-3); border-radius: var(--tr-radius-lg) var(--tr-radius-lg) var(--tr-radius-sm) var(--tr-radius-lg); background: var(--tr-primary-container); color: var(--tr-on-primary-container); }
	[data-role='assistant'] .body { width: 100%; }
	[data-role='user'] .body :global(a) { color: inherit; }
	.plain { white-space: pre-wrap; }
	.tools { display: flex; flex-direction: column; gap: var(--tr-space-1); width: 100%; min-width: 0; }

	.typing { display: inline-flex; gap: 4px; align-items: center; height: 1.5em; vertical-align: bottom; }
	.typing i { width: 6px; height: 6px; border-radius: 50%; background: var(--tr-on-surface-variant); animation: bounce 1.2s infinite ease-in-out; }
	.typing i:nth-child(2) { animation-delay: 0.15s; }
	.typing i:nth-child(3) { animation-delay: 0.3s; }
	@keyframes bounce { 0%, 60%, 100% { opacity: 0.35; transform: translateY(0); } 30% { opacity: 1; transform: translateY(-3px); } }
	@media (prefers-reduced-motion: reduce) { .typing i { animation: none; opacity: 0.7; } }
</style>
