/**
 * Clipboard and share helpers. `DataTable.copyRows` uses `writeClipboard`; `copyText` and `shareOrCopy` add the toast.
 * Everything is safe to import on the server and returns `false` rather than throwing when the browser refuses.
 */
import { toasts } from './toast.svelte.js';

/**
 * Writes text to the clipboard: the async Clipboard API, then a hidden-textarea `execCommand('copy')` fallback
 * (insecure contexts, older engines). Resolves whether it worked. Focus returns to the element that had it.
 */
export async function writeClipboard(text: string): Promise<boolean> {
	try {
		await navigator.clipboard.writeText(text);
		return true;
	} catch {
		if (typeof document === 'undefined') return false;
		const back = document.activeElement as HTMLElement | null;
		const ta = document.createElement('textarea');
		ta.value = text;
		ta.setAttribute('readonly', '');
		ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
		document.body.appendChild(ta);
		ta.select();
		let ok = false;
		try { ok = document.execCommand('copy'); } catch { /* unavailable */ }
		ta.remove();
		back?.focus();
		return ok;
	}
}

export type CopyTextOptions = {
	/** Toast shown on success. Default `'Copied to the clipboard'`; `false` shows none. */
	success?: string | false;
	/** Toast shown when copying failed; the text itself is appended so the user can copy it by hand. Default `'Could not copy. Copy it manually:'`; `false` shows none. */
	failure?: string | false;
};

/** Copies `text` and confirms with a toast. When the clipboard is unavailable a toast that stays up shows the text so it can be selected by hand. Resolves whether it was copied. */
export async function copyText(text: string, opts: CopyTextOptions = {}): Promise<boolean> {
	const ok = await writeClipboard(text);
	if (ok) {
		if (opts.success !== false) toasts.success(opts.success ?? 'Copied to the clipboard');
	} else if (opts.failure !== false) {
		toasts.warning(`${opts.failure ?? 'Could not copy. Copy it manually:'} ${text}`, 0);
	}
	return ok;
}

export type ShareData = { title?: string; text?: string; url?: string };

/**
 * Opens the system share sheet (`navigator.share`) where there is one, else copies `url` (or `text`, or `title`) with
 * `copyText`. Resolves `'shared'`, `'copied'`, `'cancelled'` (the user dismissed the sheet) or `'failed'`.
 */
export async function shareOrCopy(data: ShareData, opts: CopyTextOptions = {}): Promise<'shared' | 'copied' | 'cancelled' | 'failed'> {
	if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
		try {
			await navigator.share(data);
			return 'shared';
		} catch (e) {
			if ((e as { name?: string } | null)?.name === 'AbortError') return 'cancelled';
			/* any other failure: fall through to copying */
		}
	}
	return (await copyText(data.url ?? data.text ?? data.title ?? '', opts)) ? 'copied' : 'failed';
}
