import { getContext, setContext, type Snippet } from 'svelte';

/** The built-in texts of the rendered Markdown (the component name for `configureLabels` and `setLabels` is `Markdown`). */
export type MarkdownLabels = {
	/** Accessible name and tooltip of a code block's copy button. */
	copyCode: string;
	/** Live-region text after a successful copy. */
	copied: string;
	/** Live-region text when copying failed. */
	copyFailed: string;
	/** Name shown for a code block without a language, and used in its accessible name. */
	plainText: string;
	/** Accessible name of a code block's scrollable region: its language (or `plainText`). */
	codeRegion: (language: string) => string;
	/** Accessible name of a table's scrollable region: how many columns and rows it has. */
	table: (columns: number, rows: number) => string;
};
export const MARKDOWN_DEFAULTS: MarkdownLabels = {
	copyCode: 'Copy code',
	copied: 'Copied',
	copyFailed: 'Copy failed',
	plainText: 'text',
	codeRegion: (language) => `${language} code`,
	table: (columns, rows) => `Table, ${columns} ${columns === 1 ? 'column' : 'columns'}, ${rows} ${rows === 1 ? 'row' : 'rows'}`
};

/** What a `Markdown` root hands to the nodes below it, read lazily so the overrides stay reactive. */
export type MarkdownContext = {
	readonly labels: Partial<MarkdownLabels> | undefined;
	readonly headingOffset: number;
	readonly code: Snippet<[{ lang: string; text: string }]> | undefined;
	readonly link: Snippet<[{ href: string; children: Snippet }]> | undefined;
};

const KEY = Symbol('truss-markdown');
export const provide = (c: MarkdownContext) => setContext(KEY, c);
export const use = () => getContext<MarkdownContext>(KEY);
