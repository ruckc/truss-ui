import { getContext, setContext } from 'svelte';

/** What a ChatThread offers the messages inside it. */
export type ChatThreadContext = {
	/** Queue text for the thread's polite live region. */
	announce: (text: string) => void;
	/** The thread-wide default for showing reasoning blocks. */
	readonly showReasoning: boolean;
	/** The user chose to show or hide reasoning: update the thread setting (and its storage). */
	setShowReasoning: (show: boolean) => void;
};

const KEY = Symbol('truss-chat-thread');
export const provideThread = (c: ChatThreadContext) => setContext(KEY, c);
export const useThread = () => getContext<ChatThreadContext | undefined>(KEY);
