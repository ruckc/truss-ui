import type * as Monaco from 'monaco-editor';

/** Editor options that `configureCodeEditor` can set for every `CodeEditor`. Each is the prop of the same name. */
export interface CodeEditorDefaults {
	minimap?: boolean;
	lineNumbers?: boolean;
	wordWrap?: boolean;
	screenReader?: 'auto' | 'on' | 'off';
	autoSurround?: 'languageDefined' | 'quotes' | 'brackets' | 'never';
	autoClosingBrackets?: 'always' | 'languageDefined' | 'beforeWhitespace' | 'never';
	autoClosingQuotes?: 'always' | 'languageDefined' | 'beforeWhitespace' | 'never';
	/** Monaco options applied to every editor beneath each editor's own `options` (the two are merged key by key). */
	options?: Monaco.editor.IStandaloneEditorConstructionOptions;
}

let current = $state.raw<CodeEditorDefaults>({});

/**
 * Sets app-wide defaults for the `CodeEditor` props listed in `CodeEditorDefaults`, e.g. `configureCodeEditor({ autoSurround: 'never' })`.
 * A prop passed to an editor still wins. The call replaces the previous defaults (`configureCodeEditor({})` clears them) and
 * reaches editors that are already mounted. Call it once at startup.
 */
export function configureCodeEditor(defaults: CodeEditorDefaults): void {
	current = { ...defaults };
}

/** The defaults set by `configureCodeEditor` (reactive). */
export const codeEditorDefaults = (): CodeEditorDefaults => current;
