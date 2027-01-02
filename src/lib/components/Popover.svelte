<script lang="ts">
	import { setPageNav } from '../page-nav.js';
	setPageNav(null); // a Page inside does not inherit the layout's nav line
	import { cssvars } from '../cssvars.js';
	import type { Snippet } from 'svelte';
	import { ensureId, consumeEscape } from '../popover.js';
	import { showTopLayer, observeResize } from '../env.js';
	import { MENU_MARGIN, naturalHeight, viewBottom, viewTop, onViewportResize } from '../menu-fit.js';

	/**
	 * Anchored surface. By default it is shown in the browser's top layer (`popover="manual"`) and positioned against the
	 * viewport next to its `anchor` (or its parent element), so no `overflow: hidden` / scrolling ancestor, transform or
	 * stacking context can clip or cover it, including inside a modal `<dialog>`. It follows the anchor while any ancestor
	 * scrolls, flips above when there is no room below, clamps to the viewport, and closes on outside press or Escape.
	 * `fixed={false}` opts out into the legacy in-flow mode: an absolutely positioned child of a `position: relative`
	 * wrapper (`.tr-anchor`), which ancestors can clip.
	 */
	let {
		open = $bindable(false),
		onclose,
		align = 'start',
		fixed = true,
		matchWidth = false,
		fitContent = false,
		width,
		minWidth,
		maxWidth,
		anchor,
		placement,
		owner,
		children
	}: {
		open?: boolean;
		/** `refocus` is true when closed by Escape, so the owner can return focus to its trigger. */
		onclose?: (refocus: boolean) => void;
		/** The edge of the anchor the popover lines up with: `start` and `end` follow the text direction (`end` is the right edge in LTR, the left edge in RTL). */
		align?: 'start' | 'end';
		/** Top-layer, viewport-fixed positioning (the default); `false` keeps the legacy in-flow absolute mode. */
		fixed?: boolean;
		/** Make the popover exactly as wide as the anchor (at least `minWidth`) instead of at least as wide. */
		matchWidth?: boolean;
		/** Size to the content instead of growing to the anchor's width (`minWidth` still applies), e.g. a time list under a wide field. Pair it with `align="end"` to line it up with a trailing button. Ignored when `matchWidth` is set, which wins. */
		fitContent?: boolean;
		/**
		 * A width of its own instead of the anchor's: a number is a fixed width in px (the anchor's width is then no floor; `minWidth` still
		 * applies), `'content'` is the content's natural width (`max-content`) and still at least the anchor's width and `minWidth` (unless
		 * `fitContent`). Either way `maxWidth` and the viewport (less 8px, in both the `fixed` and the in-flow mode) cap it, and long content wraps
		 * there. Ignored when `matchWidth` is set.
		 */
		width?: number | 'content';
		/** Minimum width in px, on top of the anchor's width. */
		minWidth?: number;
		/** The widest the popover grows: a number (px) or a CSS length or percentage (`'none'` adds no cap of its own). It is also never wider than the viewport less 8px. A minimum width (the anchor's, `minWidth`) wins over it, as in CSS. */
		maxWidth?: number | string;
		anchor?: HTMLElement | null;
		/** Side of the anchor to open on (flips to the opposite side when there is no room). Applies to `fixed` popovers only; unset keeps the default below-the-anchor placement with `align`. */
		placement?: 'top' | 'bottom' | 'left' | 'right';
		/** `id` of the element that owns this popover (written to `data-tr-owner`). Defaults to the anchor's / parent's `id`, which is generated when it has none. */
		owner?: string;
		children: Snippet;
	} = $props();

	const uid = $props.id();
	let ownerId = $state<string>();
	let el = $state<HTMLDivElement>();
	let flip = $state(false);
	let side = $state<string>();
	let pos = $state({ top: 0, left: 0, minWidth: 0 });
	/** #455: the height a Menu directly inside may take (content box, px), set only when it is taller than the room on the side it opens. */
	let cap = $state<number>();
	const clamp = (v: number, size: number, view: number) => Math.min(Math.max(4, v), Math.max(4, view - size - 4));
	/** The anchor's width is no floor: `fitContent`, or a fixed `width` in px. */
	const fitted = $derived(!matchWidth && (fitContent || typeof width === 'number'));
	/** The CSS `width` of the own-width modes (`matchWidth` is set from the anchor while placing). */
	const ownWidth = $derived(matchWidth || width == null ? undefined : width === 'content' ? 'max-content' : `${width}px`);
	// `none` / `auto` are not lengths (they would break `min()`): no cap of its own, the viewport's still applies
	const maxCss = $derived(maxWidth == null || maxWidth === 'none' || maxWidth === 'auto' ? undefined : typeof maxWidth === 'number' ? `${maxWidth}px` : maxWidth);

	function close(refocus: boolean) {
		open = false;
		onclose?.(refocus);
	}

	$effect(() => {
		if (!open || !el) return;
		if (fixed) showTopLayer(el);
		const host = fixed && anchor ? anchor : el.parentElement!;
		ownerId = owner ?? ensureId(host, `${uid}-owner`);
		// `matchWidth` wins over `fitContent` and `width`: the popover is the anchor's width
		const fit = fitted;
		// never wider than the viewport, whatever the anchor's width or `minWidth` ask for
		const floor = (anchorW: number) => Math.min(Math.max(fit ? 0 : anchorW, minWidth ?? 0), Math.max(0, window.innerWidth - 8));
		// the side a menu opened on: kept while only the visual viewport (the keyboard animating) or the content size changes, so it does not jump under
		// the finger (its own height limit changing would otherwise flip it); chosen again when the window is resized or the page scrolls
		let menuAbove = false;
		const place = (keepSide = false) => {
			const r = host.getBoundingClientRect();
			// align is logical: in RTL the start edge is the anchor's right edge
			const right = (align === 'end') !== (getComputedStyle(host).direction === 'rtl');
			// a Menu directly inside (#455) is measured at its full height: it may be limited and scrolling now
			const menu = !!el!.querySelector(':scope > [data-tr-fit]');
			const h = naturalHeight(el!), w = el!.offsetWidth;
			if (fixed && placement) {
				let p = placement;
				if (p === 'top' && r.top < h + 8 && r.bottom + h + 8 <= window.innerHeight) p = 'bottom';
				else if (p === 'bottom' && r.bottom + h + 8 > window.innerHeight && r.top >= h + 8) p = 'top';
				else if (p === 'left' && r.left < w + 8 && r.right + w + 8 <= window.innerWidth) p = 'right';
				else if (p === 'right' && r.right + w + 8 > window.innerWidth && r.left >= w + 8) p = 'left';
				const horizontal = p === 'left' || p === 'right';
				const left = horizontal ? (p === 'left' ? r.left - w - 4 : r.right + 4) : right ? r.right - w : r.left;
				const top = horizontal ? r.top : p === 'top' ? r.top - h - 4 : r.bottom + 4;
				pos = { top: Math.min(Math.max(4, top), Math.max(4, window.innerHeight - h - 4)), left: Math.min(Math.max(4, left), Math.max(4, window.innerWidth - w - 4)), minWidth: horizontal ? 0 : floor(r.width) };
				side = p;
				cap = undefined;
				return;
			}
			// the visible viewport's bottom (above an on-screen keyboard) for a menu
			const vh = menu ? viewBottom() : window.innerHeight;
			let above = r.bottom + h + 8 > vh && r.top > h + 8;
			let fitH = h, limit: number | undefined;
			if (menu) {
				// a menu that fits on neither side opens on the side with more room and scrolls inside it
				const down = vh - r.bottom - 4 - MENU_MARGIN, up = r.top - viewTop() - 4 - MENU_MARGIN;
				above = menuAbove = keepSide ? menuAbove : h > down && (h <= up || up > down);
				const room = above ? up : down;
				if (h > room) { fitH = Math.max(0, room); limit = Math.max(0, room - (el!.offsetHeight - el!.clientHeight)); }
			}
			if (fixed) {
				const left = right ? r.right - w : r.left;
				pos = { top: clamp(above ? r.top - fitH - 4 : r.bottom + 4, fitH, vh), left: clamp(left, w, window.innerWidth), minWidth: floor(r.width) };
			}
			flip = above;
			cap = limit;
		};
		place();
		const down = (e: PointerEvent) => {
			const t = e.target as Node;
			if (!host.contains(t) && !el!.contains(t)) close(false);
		};
		// Escape closes only the topmost layer: the one used here is marked (`consumeEscape`), so a layer underneath (a docked
		// Drawer, the sidebar peek) leaves it alone; those decide once the keydown has reached `window` (`afterEscape`), after this.
		const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) { consumeEscape(e); close(true); } };
		window.addEventListener('pointerdown', down);
		// Fixed popovers may live outside the anchor's subtree, so listen globally
		const keyTarget: EventTarget = fixed && anchor ? window : host;
		keyTarget.addEventListener('keydown', key as EventListener);
		// scrolling inside the popover (a long menu) moves nothing
		const scrolled = (e: Event) => { if (!el!.contains(e.target as Node)) place(); };
		const stopViewport = onViewportResize((visualOnly) => place(visualOnly));
		if (fixed) window.addEventListener('scroll', scrolled, true);
		// Content that changes size while open (e.g. loaded asynchronously) moves the edge it grows from
		const stopResize = fixed ? observeResize(el, () => place(true)) : undefined;
		return () => {
			stopResize?.();
			window.removeEventListener('pointerdown', down);
			keyTarget.removeEventListener('keydown', key as EventListener);
			stopViewport();
			if (fixed) window.removeEventListener('scroll', scrolled, true);
		};
	});
</script>

{#if open}
	<div
		class="tr-popover" bind:this={el} data-tr-popover data-tr-owner={ownerId} data-flip={flip} data-align={align} data-fit={fitted || undefined} data-fixed={fixed} data-placement={placement ? side : undefined} data-tr-menu-fit={cap != null || undefined}
	 {@attach cssvars(() => ({ '--tr-menu-max-h': cap != null ? `${cap}px` : undefined }))} {@attach cssvars(() => ({ 'top': fixed ? `${pos.top}px` : undefined }))} {@attach cssvars(() => ({ 'left': fixed ? `${pos.left}px` : undefined }))} {@attach cssvars(() => ({ 'min-width': fixed ? `${pos.minWidth}px` : undefined }))} {@attach cssvars(() => ({ 'width': fixed && matchWidth ? `${pos.minWidth}px` : ownWidth }))} {@attach cssvars(() => ({ 'max-width': maxCss ? `min(${maxCss}, 100vw - 8px)` : !fixed && ownWidth ? 'calc(100vw - 8px)' : undefined }))}
		popover={fixed ? 'manual' : undefined}
	>{@render children()}</div>
{/if}

<style>
	.tr-popover {
		position: absolute; z-index: 50; top: calc(100% + 4px); left: 0; min-width: 100%;
		background: var(--tr-overlay-bg, var(--tr-surface-container-low)); border: 1px solid var(--tr-outline-variant);
		border-radius: var(--tr-radius-menu, var(--tr-radius-md)); box-shadow: var(--tr-elevation-2);
		animation: rise var(--tr-popup-enter-dur, var(--tr-dur)) var(--tr-popup-enter-ease, var(--tr-ease));
	}
	.tr-popover[data-align='end'] { left: auto; right: 0; }
	/* the in-flow (fixed=false) mode follows the text direction too */
	.tr-popover:dir(rtl) { left: auto; right: 0; }
	.tr-popover[data-align='end']:dir(rtl) { left: 0; right: auto; }
	.tr-popover[data-fit] { min-width: 0; }
	.tr-popover[data-flip='true'] { top: auto; bottom: calc(100% + 4px); }
	.tr-popover[data-fixed='true'] { position: fixed; z-index: 300; right: auto; bottom: auto; margin: 0; padding: 0; overflow: visible; max-width: calc(100vw - 8px); }
	@keyframes rise { from { opacity: 0; transform: translateY(calc(var(--tr-popup-enter-y, -4px) * var(--tr-motion-distance))) scale(calc(1 - var(--tr-popup-enter-scale, 0) * var(--tr-motion-distance))); } }
</style>
