import { getContext, setContext, type Snippet } from 'svelte';

/** What a `Markdown` root hands to the nodes below it, read lazily so the overrides stay reactive. */
export type MarkdownContext = {
	readonly headingOffset: number;
	readonly code: Snippet<[{ lang: string; text: string }]> | undefined;
	readonly link: Snippet<[{ href: string; children: Snippet }]> | undefined;
};

const KEY = Symbol('truss-markdown');
export const provide = (c: MarkdownContext) => setContext(KEY, c);
export const use = () => getContext<MarkdownContext>(KEY);
