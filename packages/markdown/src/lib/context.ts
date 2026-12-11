import { getContext, setContext, type Component, type ComponentProps, type Snippet } from 'svelte';
import type { LogView } from '@ruckc/truss-ui';

/** The options a log fence hands to `LogView` (everything but its text). */
export type MarkdownLogOptions = Omit<ComponentProps<typeof LogView>, 'text'>;
/** The fence languages rendered by `LogView` unless `logLanguages` says otherwise. */
// `console` is left out: by convention (GitHub, most docs) it is a shell session with `$` prompts, which keeps its bash highlighting
export const LOG_LANGUAGES: readonly string[] = ['log', 'output'];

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

/** The built-in texts of `Math` (the component name for `configureLabels` and `setLabels` is `Math`). */
export type MathLabels = {
	/** Read before the TeX source when it could not be converted (the error state). */
	invalid: string;
	/** Accessible name of a display equation's scrollable region, while it is too wide for its column (the `label` prop wins). */
	equation: string;
};
export const MATH_DEFAULTS: MathLabels = {
	invalid: 'Invalid TeX',
	equation: 'Equation'
};

/**
 * What `Markdown` needs from a math component: `Math` from `@ruckc/truss-markdown/math` (or your own). Declared here so that `Markdown`
 * takes the component as a prop and never imports Temml itself.
 */
export type MarkdownMath = Component<{ tex: string; display?: boolean; class?: string }>;

/** What a `Markdown` root hands to the nodes below it, read lazily so the overrides stay reactive. */
export type MarkdownContext = {
	readonly labels: Partial<MarkdownLabels> | undefined;
	readonly headingOffset: number;
	readonly code: Snippet<[{ lang: string; text: string }]> | undefined;
	readonly link: Snippet<[{ href: string; children: Snippet }]> | undefined;
	readonly logLanguages: readonly string[];
	readonly plainFences: 'code' | 'log';
	readonly logOptions: MarkdownLogOptions | undefined;
	readonly math: MarkdownMath | undefined;
};

const KEY = Symbol('truss-markdown');
export const provide = (c: MarkdownContext) => setContext(KEY, c);
export const use = () => getContext<MarkdownContext>(KEY);
