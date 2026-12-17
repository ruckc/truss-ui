<script module lang="ts">
	export type ChatMessageLabels = {
		/** Name of a `user` message when `label` is not set. */
		you: string;
		/** Name of an `assistant` message when `label` is not set. */
		assistant: string;
		/** Button that unfolds the reasoning. */
		showReasoning: string;
		/** Button that folds the reasoning. */
		hideReasoning: string;
		/** Text beside the reasoning button while the reply is streaming and the reasoning is folded. */
		thinking: string;
		/** Text read out by the thread's live region when a message finishes: the speaker and the (cut) message. */
		announcement: (name: string, text: string) => string;
	};
	const DEFAULTS: ChatMessageLabels = {
		you: 'You',
		assistant: 'Assistant',
		showReasoning: 'Show reasoning',
		hideReasoning: 'Hide reasoning',
		thinking: 'Thinking…',
		announcement: (name, text) => `${name}: ${text}`
	};
</script>

<script lang="ts">
	import { useLabels } from './labels.js';
	import { untrack, type Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { Icon } from '@ruckc/truss-ui';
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
		reasoning,
		showReasoning = $bindable(),
		code,
		link,
		allowRelative,
		class: klass = '',
		children,
		labels,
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
		/**
		 * The model's reasoning or thinking, streamed incrementally like `text` (pass the text so far). Rendered as Markdown in a subdued block (muted colour, left border, smaller text) above the answer,
		 * behind a "Show reasoning" / "Hide reasoning" button. It is hidden by default (see `showReasoning`), and while it is hidden and `streaming` the button shows "Thinking…". Reasoning is never announced by the thread's live region, only the answer is.
		 */
		reasoning?: string;
		/**
		 * Whether the reasoning is shown. Bindable. Leave it `undefined` (the default) to follow the thread: `ChatThread`'s `showReasoning`, which is hidden unless set, and which this message's button updates for every message.
		 * Set it to `true` or `false` to control this message alone: the button then changes only this value. Precedence: this prop, then the thread's setting, then hidden.
		 */
		showReasoning?: boolean;
		/** Renders a fenced code block of the Markdown (`text`, `reasoning`) in place of the default `<pre><code>`, e.g. with `truss-code`. Receives the language (empty when none) and the code. Defaults to the thread's `code`. */
		code?: Snippet<[{ lang: string; text: string }]>;
		/** Renders a Markdown link in place of the default `<a>`, e.g. for client-side routing. Only http, https and mailto links reach it (and links within the site, with `allowRelative`); `children` is the link text. Defaults to the thread's `link`. */
		link?: Snippet<[{ href: string; children: Snippet }]>;
		/** Also render the Markdown's links within your site, `/` paths and `#` fragments (`allowRelative` of `Markdown`). Defaults to the thread's `allowRelative`. They open in the same tab, and reach `link` like the others. */
		allowRelative?: boolean;
		/** Other attributes (`data-testid`, `id`, ...) go to the root `<article>`. `class` is added to it. */
		class?: string;
		/** Show `text` as plain text even for an assistant message. */
		plain?: boolean;
		/** Render `text` as Markdown even for a user message (they are plain text by default, since people type literal asterisks and underscores). Ignored when `plain` is set. */
		markdown?: boolean;
		/** The message body in place of `text`, for anything it cannot express. Same as `content`. */
		children?: Snippet;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<ChatMessageLabels>;
	} = $props();

	const L = useLabels('ChatMessage', DEFAULTS, () => labels);

	const thread = useThread();
	let body: HTMLDivElement;
	const codeSnippet = $derived(code ?? thread?.code);
	const linkSnippet = $derived(link ?? thread?.link);
	const relative = $derived(allowRelative ?? thread?.allowRelative);
	const rich = $derived(!plain && (markdown ?? role === 'assistant'));
	let localShow = $state(false);
	const shown = $derived(showReasoning ?? (thread ? thread.showReasoning : localShow));
	function toggleReasoning() {
		const next = !shown;
		if (showReasoning !== undefined) showReasoning = next;
		else if (thread) thread.setShowReasoning(next);
		else localShow = next;
	}
	const rid = $props.id();
	const name = $derived(label ?? (role === 'user' ? L.you : L.assistant));

	/** At most this many characters are read out; the full reply stays in the log. */
	const MAX = 300;
	function speak() {
		const said = body.textContent!.replace(/\s+/g, ' ').trim();
		thread?.announce(L.announcement(name, said.length > MAX ? `${said.slice(0, MAX)}…` : said));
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
	{#if reasoning}
		<div class="reasoning" data-open={shown}>
			<button type="button" class="rtoggle" aria-expanded={shown} aria-controls="{rid}-reasoning" onclick={toggleReasoning}>
				<span class="chev" data-open={shown}><Icon name="chevron-down" /></span>
				{shown ? L.hideReasoning : L.showReasoning}
				{#if streaming && !shown}<span class="thinking">{L.thinking}</span>{/if}
			</button>
			<div class="rbody" id="{rid}-reasoning" hidden={!shown}>{#if shown}<Markdown text={reasoning} code={codeSnippet} link={linkSnippet} allowRelative={relative} />{/if}</div>
		</div>
	{/if}
	<div class="body" bind:this={body}>
		{#if content}{@render content()}{:else if children}{@render children()}{:else if text}{#if rich}<Markdown {text} code={codeSnippet} link={linkSnippet} allowRelative={relative} />{:else}<div class="plain">{text}</div>{/if}{/if}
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
	.reasoning { min-width: 0; max-width: 100%; width: 100%; font-size: var(--tr-text-sm); color: var(--tr-on-surface-variant); }
	.rtoggle { display: inline-flex; align-items: center; gap: var(--tr-space-1); min-height: var(--tr-control-h-sm); max-width: 100%; padding: 0 var(--tr-space-1); border: 0; border-radius: var(--tr-radius-sm); background: none; color: inherit; font: inherit; cursor: pointer; }
	.rtoggle:hover { color: var(--tr-on-surface); }
	.rtoggle:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	.chev { display: inline-flex; transition: transform var(--tr-dur-move) var(--tr-ease); }
	.chev[data-open='true'] { transform: rotate(180deg); }
	.thinking { font-style: italic; opacity: 0.85; animation: pulse 1.6s infinite ease-in-out; }
	.rbody { margin-top: var(--tr-space-1); padding-inline-start: var(--tr-space-3); border-inline-start: 2px solid var(--tr-outline-variant); min-width: 0; overflow-wrap: anywhere; line-height: 1.5; }
	@keyframes pulse { 0%, 100% { opacity: 0.5; } 50% { opacity: 1; } }
	.tools { display: flex; flex-direction: column; gap: var(--tr-space-1); width: 100%; min-width: 0; }

	.typing { display: inline-flex; gap: 4px; align-items: center; height: 1.5em; vertical-align: bottom; }
	.typing i { width: 6px; height: 6px; border-radius: 50%; background: var(--tr-on-surface-variant); animation: bounce 1.2s infinite ease-in-out; }
	.typing i:nth-child(2) { animation-delay: 0.15s; }
	.typing i:nth-child(3) { animation-delay: 0.3s; }
	@keyframes bounce { 0%, 60%, 100% { opacity: 0.35; transform: translateY(0); } 30% { opacity: 1; transform: translateY(calc(-3px * var(--tr-motion-distance))); } }
</style>
