import { modalOpened, modalClosed } from './tipguard.js';

/**
 * Feature-detecting wrappers for browser APIs that some environments lack (jsdom, happy-dom, older engines).
 * Each one uses the real API when it exists and degrades gracefully otherwise, so components mount and open in a
 * unit-test DOM without stubs. Real browsers always take the native path. Reusable by any component or package.
 */

/** Opens a `<dialog>` modally (and closes every open tooltip: the page behind it is inert). Without `showModal()` it falls back to setting `open` (no top layer, no backdrop). */
export function openModal(dialog: HTMLDialogElement): void {
	modalOpened(); // the page behind is inert: no hover or focus tip may stay open over it
	if (typeof dialog.showModal === 'function') dialog.showModal();
	else dialog.setAttribute('open', '');
}

/** Closes a `<dialog>`. Without `close()` it removes `open` and fires the `close` event the way the browser does. */
export function closeModal(dialog: HTMLDialogElement): void {
	modalClosed();
	if (typeof dialog.close === 'function') dialog.close();
	else if (dialog.hasAttribute('open')) {
		dialog.removeAttribute('open');
		dialog.dispatchEvent(new Event('close'));
	}
}

/** Shows an element in the top layer (`popover="manual"`). A no-op where the Popover API is missing. */
export function showTopLayer(el: HTMLElement): void {
	if (typeof el.showPopover === 'function') el.showPopover();
}

/** `el.scrollIntoView(options)` where the environment implements it. */
export function scrollIntoViewIfPossible(el: Element | null | undefined, options?: ScrollIntoViewOptions): void {
	if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView(options);
}

/** Observes `el`'s size; returns the disconnect function. Without `ResizeObserver` it observes nothing. */
export function observeResize(el: Element, callback: () => void): () => void {
	if (typeof ResizeObserver === 'undefined') return () => {};
	const ro = new ResizeObserver(callback);
	ro.observe(el);
	return () => ro.disconnect();
}

/** Whether a media query matches. `false` where `matchMedia` is missing. */
export function mediaMatches(query: string): boolean {
	return typeof matchMedia === 'function' && matchMedia(query).matches;
}

/** Whether the user asked for reduced motion (`prefers-reduced-motion: reduce`), read live; `false` where `matchMedia` is missing. */
export function prefersReducedMotion(): boolean {
	return mediaMatches('(prefers-reduced-motion: reduce)');
}

/** The `behavior` for a programmatic scroll: `smooth`, or `auto` (instant) under reduced motion. */
export function scrollBehavior(): ScrollBehavior {
	return prefersReducedMotion() ? 'auto' : 'smooth';
}

/**
 * Subscribes to a media query; calls `callback` with the new match state and returns the unsubscribe function.
 * Where `matchMedia` is missing it never fires.
 */
export function watchMedia(query: string, callback: (matches: boolean) => void): () => void {
	if (typeof matchMedia !== 'function') return () => {};
	const mq = matchMedia(query);
	const onchange = (e: MediaQueryListEvent) => callback(e.matches);
	mq.addEventListener('change', onchange);
	return () => mq.removeEventListener('change', onchange);
}

/** `window.visualViewport` where it exists (not in jsdom, older engines or on the server), else `null`. */
export function getVisualViewport(): VisualViewport | null {
	return (typeof window !== "undefined" && window.visualViewport) || null;
}
