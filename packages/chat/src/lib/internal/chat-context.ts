import { getContext, setContext, type Snippet } from 'svelte';

/** What a ChatThread offers the messages inside it. */
export type ChatThreadContext = {
	/** Queue text for the thread's polite live region. */
	announce: (text: string) => void;
	/** Moves focus to the log, e.g. when a focused card inside it is removed (the log gets `tabindex="-1"` if it has no tab stop of its own). */
	focus: () => void;
	/** The thread-wide default for showing reasoning blocks. */
	readonly showReasoning: boolean;
	/** The user chose to show or hide reasoning: update the thread setting (and its storage). */
	setShowReasoning: (show: boolean) => void;
	/** The thread-wide default for rendering fenced code blocks in Markdown. */
	readonly code?: Snippet<[{ lang: string; text: string }]>;
	/** The thread-wide default for rendering Markdown links. */
	readonly link?: Snippet<[{ href: string; children: Snippet }]>;
	/** The thread-wide default for links within the site in Markdown. */
	readonly allowRelative?: boolean;
};

const KEY = Symbol('truss-chat-thread');
export const provideThread = (c: ChatThreadContext) => setContext(KEY, c);
export const useThread = () => getContext<ChatThreadContext | undefined>(KEY);
