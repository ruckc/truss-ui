import { getVisualViewport } from './env.js';

/**
 * @internal Height limits for menus (#455). A floating surface (Popover, ContextMenu, a submenu) works out how much room it has on the side it
 * opens and, when its Menu is taller, sets `--tr-menu-max-h` (the room for its content box) and `data-tr-menu-fit` on itself; the Menu that is its
 * direct child (`[data-tr-fit]`) then caps its height there and scrolls.
 */

/** Space kept between a height-limited menu and the edge of the viewport, in px. */
export const MENU_MARGIN = 8;

/** The bottom of the visible viewport in layout-viewport (`position: fixed`) coordinates: above an on-screen keyboard where the browser reports one. */
export function viewBottom(): number {
	const vv = getVisualViewport();
	return vv ? Math.min(innerHeight, vv.offsetTop + vv.height) : innerHeight;
}

/** The height `el` would have if the Menu directly inside it (`:scope > [data-tr-fit]`) were not limited: its current height plus what that menu scrolls. */
export function naturalHeight(el: HTMLElement): number {
	const sc = el.querySelector<HTMLElement>(':scope > [data-tr-fit]');
	return el.offsetHeight + (sc ? sc.scrollHeight - sc.clientHeight : 0);
}

/** Calls `fn` when the window or the visual viewport (an on-screen keyboard, pinch zoom) is resized; returns the function that stops it. */
export function onViewportResize(fn: () => void): () => void {
	const vv = getVisualViewport();
	addEventListener('resize', fn);
	vv?.addEventListener('resize', fn);
	return () => {
		removeEventListener('resize', fn);
		vv?.removeEventListener('resize', fn);
	};
}
