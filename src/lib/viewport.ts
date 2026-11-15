/**
 * Keeps overlays (Dialog, Drawer, FormDialog, BottomSheet and the bottom sheets built on them) usable while the on-screen keyboard is open.
 * While at least one user (an open overlay, or a page that called `useVisualViewport()`) is active, the visual viewport is mirrored into three CSS variables on `:root`:
 * `--tr-vvh` (its height, px), `--tr-vv-top` (its offset from the top of the layout viewport, px) and `--tr-keyboard-inset`
 * (the px at the bottom of the layout viewport hidden by the on-screen keyboard, 0 without one). The overlays' CSS reads them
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
		root.style.setProperty('--tr-keyboard-inset', `${keyboardInset(vv)}px`);
	};
	sync();
	vv.addEventListener('resize', sync);
	vv.addEventListener('scroll', sync);
	return () => {
		vv.removeEventListener('resize', sync);
		vv.removeEventListener('scroll', sync);
		root.style.removeProperty('--tr-vvh');
		root.style.removeProperty('--tr-vv-top');
		root.style.removeProperty('--tr-keyboard-inset');
	};
}

/** The px at the bottom of the layout viewport that the visual viewport does not cover (the on-screen keyboard), never negative. */
export function keyboardInset(vv: VisualViewport): number {
	return Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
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
 * Keep `--tr-vvh`, `--tr-vv-top` and `--tr-keyboard-inset` on `:root` for as long as a page needs them (ref-counted with the overlays,
 * so the variables go away when the last user releases). Call it from a component's setup or an effect and return the result as the cleanup,
 * or use it as an attachment (`{@attach useVisualViewport}`) or an action (`use:useVisualViewport`); the element is ignored.
 * Returns the release function, which also answers to `.destroy()`. Server-side and without `visualViewport` it does nothing.
 */
export function useVisualViewport(_node?: Element): (() => void) & { destroy(): void } {
	const release = acquireViewport();
	return Object.assign(() => release(), { destroy: () => release() });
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
