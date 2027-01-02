import { getVisualViewport } from './env.js';

/**
 * @internal Height limits for menus (#455). A floating surface (Popover, ContextMenu, a submenu) works out how much room it has on the side it
 * opens and, when its Menu is taller, sets `--tr-menu-max-h` (the room for its content box) and `data-tr-menu-fit` on itself; the Menu that is its
 * direct child (`[data-tr-fit]`) then caps its height there and scrolls. Not re-exported from the package index.
 */

/** Space kept between a height-limited menu and the edge of the viewport, in px. */
export const MENU_MARGIN = 8;

/** Menu type-ahead: keys typed within this many ms of each other build one search. A setting object so the browser tests can lengthen it on slow runners. */
export const typeahead = { ms: 500 };
/** Sets `typeahead.ms` (the harness exposes this to the tests). */
export function setTypeaheadMs(ms: number): void {
	typeahead.ms = ms;
}

/** The top of the visible viewport in layout-viewport (`position: fixed`) coordinates: below what iOS scrolls out of view when the keyboard opens. */
export function viewTop(): number {
	const vv = getVisualViewport();
	return vv ? Math.max(0, vv.offsetTop) : 0;
}

/** The bottom of the visible viewport in layout-viewport (`position: fixed`) coordinates: above an on-screen keyboard where the browser reports one. */
export function viewBottom(): number {
	const vv = getVisualViewport();
	return vv ? Math.min(innerHeight, vv.offsetTop + vv.height) : innerHeight;
}

/** The height `el` would have if the Menu directly inside it (`:scope > [data-tr-fit]`) were not limited: its current height plus what that menu scrolls. */
export function naturalHeight(el: HTMLElement): number {
	// only a direct child: a Menu nested in other content (the DataTable column popover's sections) is not limited
	const sc = el.querySelector<HTMLElement>(':scope > [data-tr-fit]');
	return el.offsetHeight + (sc ? sc.scrollHeight - sc.clientHeight : 0);
}

/**
 * Calls `fn` once per animation frame after the window or the visual viewport (an on-screen keyboard, pinch zoom, iOS panning) is resized or the
 * visual viewport scrolls; `visualOnly` is true when only the visual viewport changed in that frame. Returns the function that stops it.
 */
export function onViewportResize(fn: (visualOnly: boolean) => void): () => void {
	const vv = getVisualViewport();
	let raf = 0, win = false;
	const queue = (fromWindow: boolean) => {
		win ||= fromWindow;
		if (raf) return;
		raf = requestAnimationFrame(() => {
			const visualOnly = !win;
			raf = 0;
			win = false;
			fn(visualOnly);
		});
	};
	const onWin = () => queue(true), onVv = () => queue(false);
	addEventListener('resize', onWin);
	vv?.addEventListener('resize', onVv);
	vv?.addEventListener('scroll', onVv);
	return () => {
		cancelAnimationFrame(raf);
		removeEventListener('resize', onWin);
		vv?.removeEventListener('resize', onVv);
		vv?.removeEventListener('scroll', onVv);
	};
}
