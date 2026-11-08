export type MarkerSeverity = 'error' | 'warning' | 'info' | 'hint';

/** A diagnostic. Lines and columns are 1-based. `endLine`/`endCol` default to the end of the start word. */
export interface CodeMarker {
	line: number;
	col: number;
	endLine?: number;
	endCol?: number;
	severity: MarkerSeverity;
	message: string;
	/** Optional rule or source label, shown next to the message. */
	source?: string;
	code?: string;
}

/** A note anchored to a line of a diff. Add whatever else your `annotation` snippet needs (an id, a thread, a severity). */
export interface DiffAnnotation {
	/** 1-based line number on the chosen side. */
	line: number;
	/** Which file the number belongs to; defaults to `new`. */
	side?: 'old' | 'new';
	[key: string]: unknown;
}

export type CompletionKind = 'text' | 'keyword' | 'function' | 'method' | 'variable' | 'field' | 'class' | 'interface' | 'module' | 'property' | 'constant' | 'snippet' | 'value' | 'table' | 'column';

export interface CompletionItem {
	label: string;
	/** Text inserted; defaults to the label. */
	insertText?: string;
	kind?: CompletionKind;
	detail?: string;
	documentation?: string;
	/** Sort key (lower first); defaults to the label. */
	sortText?: string;
	/** `insertText` is a snippet with `$1`/`${1:name}` tab stops. */
	snippet?: boolean;
}

/** What a `completions` callback gets: the caret and the text before it. */
export interface CompletionContext {
	/** The whole document. */
	value: string;
	language: string;
	path?: string;
	line: number;
	col: number;
	/** The word being typed (may be empty). */
	word: string;
	/** The text of the current line before the caret. */
	prefix: string;
}
