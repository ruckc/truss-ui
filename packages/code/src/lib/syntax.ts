import { highlight, type Seg } from './highlight.js';
import { fallbackHighlight } from './fallback.js';
import { loadMonaco, ensureLanguage, isMonacoLoaded } from './monaco.js';
import { codeEditorDefaults, type Highlighter } from './editor-defaults.svelte.js';

/** The highlighter in effect: the view's own, else the app-wide one, else `fallback` (each view's default). */
export const effectiveHighlighter = (own: Highlighter | undefined, fallback: Highlighter): Highlighter => own ?? codeEditorDefaults().highlighter ?? fallback;

/**
 * Colours `text` for the read-only views: with Monaco's tokenizers when a loader is registered and loads, and with the small built-in
 * tokenizer otherwise (no loader, a failed load, or Monaco failing on this input). `lite` never touches Monaco, and `auto` uses it only when
 * it is already loaded.
 */
export async function highlightText(text: string, language: string, mode: Highlighter = effectiveHighlighter(undefined, 'monaco')): Promise<Seg[][]> {
	if (mode === 'lite' || (mode === 'auto' && !isMonacoLoaded())) return fallbackHighlight(text, language);
	try {
		const m = await loadMonaco();
		await ensureLanguage(m, language);
		return await highlight(m, text, language);
	} catch {
		return fallbackHighlight(text, language);
	}
}
