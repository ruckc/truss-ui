import type { Attachment } from 'svelte/attachments';

/**
 * @internal Reports, in a microtask or later, whether an image that is `complete` loaded or failed. One with a `naturalWidth` loaded. One without may be an SVG
 * that has no size of its own, which some browsers give none, so it has failed only if it cannot be decoded either. Nothing is reported once the returned
 * function was called, or when the image has another source by then (its events tell about that one).
 */
export function settled(img: HTMLImageElement, load: () => void, error: () => void): () => void {
	let live = true;
	const source = () => `${img.getAttribute('src')} ${img.getAttribute('srcset')} ${img.currentSrc}`;
	const was = source();
	const tell = (report: () => void) => () => { if (live && source() === was) report(); };
	// no decode() (jsdom, which apps' own unit tests often run components in): an image without a size counts as failed, as an `error` event would say
	const decoded = img.naturalWidth > 0 ? Promise.resolve() : typeof img.decode === 'function' ? img.decode() : Promise.reject(new Error('cannot tell'));
	decoded.then(tell(load), tell(error));
	return () => { live = false; };
}

/**
 * @internal Watches an `<img>` for `load` and `error` with listeners added on the client. Use it instead of `onload` / `onerror` on a
 * server-rendered image: for those Svelte's server render writes inline `onload="this.__e=event"` handlers (to replay the event after hydration),
 * which a Content-Security-Policy without `script-src-attr 'unsafe-inline'` blocks (#373). A spread or a `use:` action on an `<img>` writes them
 * too. An image that settled before the listeners were added fires neither event, so it is reported when attached (see `settled`). A cached image can
 * report that way and then fire `load` as well, so the callbacks must be safe to run twice. They run from a listener or a microtask, so what they read does
 * not re-run the attachment, and never once it is detached.
 */
export function settle(load: (img: HTMLImageElement) => void, error: (img: HTMLImageElement) => void): Attachment<HTMLImageElement> {
	return (img) => {
		let stop: (() => void) | undefined;
		const ok = () => load(img);
		const fail = () => error(img);
		img.addEventListener('load', ok);
		img.addEventListener('error', fail);
		// an empty `src` is `complete` too, with nothing to load: leave it to the events
		if (img.complete && img.getAttribute('src')) stop = settled(img, ok, fail);
		return () => {
			stop?.();
			img.removeEventListener('load', ok);
			img.removeEventListener('error', fail);
		};
	};
}
