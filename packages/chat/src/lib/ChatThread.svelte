<script module lang="ts">
	export type ChatThreadLabels = {
		/** Accessible name of the scrolling log. */
		conversation: string;
		/** Text of the button shown once the reader has scrolled away from the latest message. */
		jump: string;
	};
	const DEFAULTS: ChatThreadLabels = { conversation: 'Conversation', jump: 'Jump to latest' };
</script>

<script lang="ts">
	import { useLabels } from './labels.js';
	import { scrollFocus } from './scrollfocus.js';
	import { onDestroy, onMount, type Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { Button } from '@ruckc/truss-ui';
	import { provideThread } from './internal/chat-context.js';

	let {
		label,
		jumpLabel,
		follow = $bindable(true),
		showReasoning = $bindable(false),
		reasoningStorageKey,
		code,
		link,
		allowRelative = false,
		class: klass = '',
		children,
		labels,
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'class' | 'role'> & {
		/** Accessible name of the scrolling log (default: "Conversation"). */
		label?: string;
		/** Text of the button shown once the reader has scrolled away from the latest message (default: "Jump to latest"). */
		jumpLabel?: string;
		/** Whether the thread is following the bottom. It sticks to the bottom while content grows, turns `false` when the reader scrolls up and `true` again at the bottom or on "Jump to latest". Bindable: set it to `true` to scroll to the latest message. */
		follow?: boolean;
		/**
		 * Whether the messages' reasoning blocks are shown. Bindable. Hidden (`false`) by default. It is the default for every `ChatMessage` in the thread, and the Show/Hide reasoning button on any message updates it,
		 * so one choice applies to the whole thread. A message that sets its own `showReasoning` overrides it. Precedence: the message's `showReasoning`, then this, then hidden.
		 */
		showReasoning?: boolean;
		/**
		 * A `localStorage` key that remembers the reader's choice across visits. When set, a stored `"true"` or `"false"` replaces `showReasoning` after mount (so server-rendered HTML shows the default), and every toggle by the reader is stored.
		 * Unavailable, blocked or throwing storage and unrecognised stored values are ignored. Changing `showReasoning` from code does not write to storage.
		 */
		reasoningStorageKey?: string;
		/** The default for every `ChatMessage`'s `code` snippet: renders a fenced code block in its Markdown (assistant text, reasoning), e.g. with `truss-code` or a copy button. A message's own `code` wins. */
		code?: Snippet<[{ lang: string; text: string }]>;
		/** The default for every `ChatMessage`'s `link` snippet: renders a Markdown link, e.g. for client-side routing. A message's own `link` wins. */
		link?: Snippet<[{ href: string; children: Snippet }]>;
		/** The default for every `ChatMessage` and `ProposalCard` in the thread: also render Markdown links within your site, `/` paths and `#` fragments (`allowRelative` of `Markdown`), e.g. for citations of your own pages. They open in the same tab, and reach `link` like the others. */
		allowRelative?: boolean;
		/** Other attributes (`data-testid`, `id`, `style`, ...) go to the root `<div>`. `class` is added to it. */
		class?: string;
		/** The messages: `ChatMessage`, `ChatStatus` and anything else. A `ChatMessage` inside reports its finished reply to the thread's live region. */
		children: Snippet;
			/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<ChatThreadLabels>;
	} = $props();

	const L = useLabels('ChatThread', DEFAULTS, () => labels);

	let log: HTMLDivElement;
	let content: HTMLDivElement;
	let live = $state('');
	let timer: ReturnType<typeof setTimeout>;

	/** Clears, then sets, so the same text can be announced twice in a row. */
	provideThread({
		announce(text) {
			live = '';
			clearTimeout(timer);
			timer = setTimeout(() => (live = text), 50);
		},
		focus() {
			if (!log.hasAttribute('tabindex')) log.setAttribute('tabindex', '-1');
			log.focus({ preventScroll: true });
		},
		get code() {
			return code;
		},
		get link() {
			return link;
		},
		get allowRelative() {
			return allowRelative;
		},
		get showReasoning() {
			return showReasoning;
		},
		setShowReasoning(show) {
			showReasoning = show;
			try {
				if (reasoningStorageKey) localStorage.setItem(reasoningStorageKey, String(show));
			} catch {
				/* storage unavailable or full: the choice still applies to this visit */
			}
		}
	});
	onMount(() => {
		try {
			const stored = reasoningStorageKey ? localStorage.getItem(reasoningStorageKey) : null;
			if (stored === 'true' || stored === 'false') showReasoning = stored === 'true';
		} catch {
			/* storage unavailable: keep the default */
		}
	});
	onDestroy(() => clearTimeout(timer));

	// the handlers take their element as an argument: a scroll or resize that is already queued can arrive after the thread is gone
	// Only a scroll *up* means the reader left the bottom. A scroll event is delivered after the fact, so the one caused by
	// pinning can arrive once streamed content has already grown the log: judged by position alone it would look like
	// "not at the bottom" and stop following mid-stream.
	let lastTop = 0;
	const pin = (el: HTMLElement) => {
		el.scrollTop = el.scrollHeight;
		lastTop = el.scrollTop;
	};
	const onscroll = (e: Event & { currentTarget: HTMLElement }) => {
		const el = e.currentTarget;
		const top = el.scrollTop;
		if (el.scrollHeight - top - el.clientHeight <= 8) follow = true;
		else if (top < lastTop) follow = false;
		lastTop = top;
	};
	const jump = () => {
		follow = true;
		pin(log);
	};

	// The pill floats over the bottom of the log. A QuestionForm card there has interactive content (the options) under it, and
	// on a phone a card taller than the log leaves nowhere else for the pill to go: so it steps aside while focus is inside a
	// card or a card reaches the pill's strip. It comes back as soon as the cards are out of the strip, e.g. once scrolled past.
	const FORM = '[data-tr-question-form]';
	const STRIP = 64; // the pill's height plus its bottom offset, with some slack
	let formFocus = $state(false);
	let formNear = $state(false);
	const stepAside = $derived(formFocus || formNear);
	function measure() {
		if (!log) return; // an observer callback queued before the thread went away
		const r = log.getBoundingClientRect();
		formNear = [...log.querySelectorAll(FORM)].some((f) => {
			const b = f.getBoundingClientRect();
			return b.height > 0 && b.bottom > r.bottom - STRIP && b.top < r.bottom;
		});
	}
	const infocus = (e: FocusEvent) => (formFocus = !!(e.target as Element).closest(FORM));
	const outfocus = (e: FocusEvent) => (formFocus = !!(e.relatedTarget as Element | null)?.closest(FORM));
	$effect(() => {
		measure();
		const ro = new ResizeObserver(measure);
		ro.observe(content);
		ro.observe(log);
		const mo = new MutationObserver(measure);
		mo.observe(content, { childList: true, subtree: true });
		return () => { ro.disconnect(); mo.disconnect(); };
	});

	// following: scroll now (mount, jump, `follow` set from outside) and again whenever the content or the viewport resizes
	$effect(() => {
		if (follow) pin(log);
	});
	$effect(() => {
		const el = log;
		const ro = new ResizeObserver(() => follow && pin(el));
		ro.observe(content);
		ro.observe(el);
		return () => ro.disconnect();
	});
</script>

<div {...rest} class={['thread', klass]}>
	<!-- aria-live="off": a log is implicitly polite, which would announce every streamed token; finished replies go through the live region below instead -->
	<div class="log" role="log" aria-live="off" aria-label={label ?? L.conversation} bind:this={log} onscroll={(e) => { onscroll(e); measure(); }} onfocusin={infocus} onfocusout={outfocus} {@attach scrollFocus(() => ({ role: false }))}>
		<div class="content" bind:this={content}>{@render children()}</div>
	</div>
	{#if !follow && !stepAside}
		<div class="jump"><Button size="sm" variant="tonal" icon="arrow-down" onclick={jump}>{jumpLabel ?? L.jump}</Button></div>
	{/if}
	<div class="tr-visually-hidden" role="status" aria-live="polite" aria-atomic="true">{live}</div>
</div>

<style>
	.thread { position: relative; display: flex; flex-direction: column; flex: 1; min-height: 0; min-width: 0; }
	.log { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; border-radius: var(--tr-radius-md); }
	.log:focus-visible { outline: none; box-shadow: inset var(--tr-focus-ring); }
	.content { display: flex; flex-direction: column; gap: var(--tr-space-4); padding: var(--tr-space-3); min-width: 0; }
	.jump { position: absolute; inset-inline: 0; bottom: var(--tr-space-3); display: flex; justify-content: center; pointer-events: none; }
	.jump :global(.tr-btn) { pointer-events: auto; box-shadow: var(--tr-elevation-2); }
</style>
