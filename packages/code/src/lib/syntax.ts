import { highlight, type Seg } from './highlight.js';
import { fallbackHighlight } from './fallback.js';
import { loadMonaco, ensureLanguage } from './monaco.js';

/**
 * Colours `text` for the read-only views: with Monaco's tokenizers when a loader is registered and loads, and with the small built-in
 * tokenizer otherwise (no loader, a failed load, or Monaco failing on this input).
 */
export async function highlightText(text: string, language: string): Promise<Seg[][]> {
	try {
		const m = await loadMonaco();
		await ensureLanguage(m, language);
		return await highlight(m, text, language);
	} catch {
		return fallbackHighlight(text, language);
	}
}
