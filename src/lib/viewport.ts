/**
 * Keeps modal overlays (Dialog, Drawer, FormDialog and the bottom sheets built on them) usable while the on-screen keyboard is open.
 * While at least one overlay is open, the visual viewport is mirrored into two CSS variables on `:root`:
 * `--tr-vvh` (its height, px) and `--tr-vv-top` (its offset from the top of the layout viewport, px). The overlays' CSS reads them
 * with `100dvh` and `0px` as the fallback, so nothing changes without them. The tracking is ref-counted and removes the variables
 * again when the last overlay closes. Server-side and where `visualViewport` is missing it does nothing.
 */
import { getVisualViewport, scrollIntoViewIfPossible } from './env.js';

let users = 0;
let stop: (() => void) | undefined;

function start(vv: VisualViewport): () => void {
	const root = document.documentElement;
	const sync = () => {
		root.style.setProperty('--tr-vvh', `${vv.height}px`);
		root.style.setProperty('--tr-vv-top', `${vv.offsetTop}px`);
	};
	sync();
	vv.addEventListener('resize', sync);
	vv.addEventListener('scroll', sync);
	return () => {
		vv.removeEventListener('resize', sync);
		vv.removeEventListener('scroll', sync);
		root.style.removeProperty('--tr-vvh');
		root.style.removeProperty('--tr-vv-top');
	};
}

/** Starts tracking the visual viewport (first caller) and returns the release function (the last release stops it). */
export function acquireViewport(): () => void {
	const vv = getVisualViewport();
	if (!vv) return () => {};
	if (users++ === 0) stop = start(vv);
	let done = false;
	return () => {
		if (done) return;
		done = true;
		if (--users === 0) { stop?.(); stop = undefined; }
	};
}

/**
 * Tracks the viewport for an open overlay `el` and, on `focusin` inside it, scrolls the focused control into view
 * (`block: 'nearest'`) once the viewport has settled: on the next visual-viewport resize, or after a short timeout when the
 * keyboard was already up. Returns the cleanup function (use it as an effect's return value).
 */
export function trackOverlay(el: HTMLElement): () => void {
	const release = acquireViewport();
	const vv = getVisualViewport();
	let cancel: (() => void) | undefined;
	const onfocusin = (e: FocusEvent) => {
		const target = e.target as Element;
		cancel?.();
		const go = () => {
			cancel?.();
			requestAnimationFrame(() => { if (target.isConnected) scrollIntoViewIfPossible(target, { block: 'nearest' }); });
		};
		const t = setTimeout(go, 300);
		vv?.addEventListener('resize', go, { once: true });
		cancel = () => { clearTimeout(t); vv?.removeEventListener('resize', go); cancel = undefined; };
	};
	el.addEventListener('focusin', onfocusin);
	return () => {
		el.removeEventListener('focusin', onfocusin);
		cancel?.();
		release();
	};
}
