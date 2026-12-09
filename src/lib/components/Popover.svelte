<script lang="ts">
	import { setPageNav } from '../page-nav.js';
	setPageNav(null); // a Page inside does not inherit the layout's nav line
	import { cssvars } from '../cssvars.js';
	import type { Snippet } from 'svelte';
	import { ensureId, consumeEscape } from '../popover.js';
	import { showTopLayer, observeResize } from '../env.js';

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
		minWidth,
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
		/** Minimum width in px, on top of the anchor's width. */
		minWidth?: number;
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
	const clamp = (v: number, size: number, view: number) => Math.min(Math.max(4, v), Math.max(4, view - size - 4));

	function close(refocus: boolean) {
		open = false;
		onclose?.(refocus);
	}

	$effect(() => {
		if (!open || !el) return;
		if (fixed) showTopLayer(el);
		const host = fixed && anchor ? anchor : el.parentElement!;
		ownerId = owner ?? ensureId(host, `${uid}-owner`);
		// `matchWidth` wins over `fitContent`: the popover is the anchor's width
		const fit = fitContent && !matchWidth;
		const place = () => {
			const r = host.getBoundingClientRect();
			// align is logical: in RTL the start edge is the anchor's right edge
			const right = (align === 'end') !== (getComputedStyle(host).direction === 'rtl');
			const h = el!.offsetHeight, w = el!.offsetWidth;
			const above = r.bottom + h + 8 > window.innerHeight && r.top > h + 8;
			if (fixed && placement) {
				let p = placement;
				if (p === 'top' && r.top < h + 8 && r.bottom + h + 8 <= window.innerHeight) p = 'bottom';
				else if (p === 'bottom' && r.bottom + h + 8 > window.innerHeight && r.top >= h + 8) p = 'top';
				else if (p === 'left' && r.left < w + 8 && r.right + w + 8 <= window.innerWidth) p = 'right';
				else if (p === 'right' && r.right + w + 8 > window.innerWidth && r.left >= w + 8) p = 'left';
				const horizontal = p === 'left' || p === 'right';
				const left = horizontal ? (p === 'left' ? r.left - w - 4 : r.right + 4) : right ? r.right - w : r.left;
				const top = horizontal ? r.top : p === 'top' ? r.top - h - 4 : r.bottom + 4;
				pos = { top: Math.min(Math.max(4, top), Math.max(4, window.innerHeight - h - 4)), left: Math.min(Math.max(4, left), Math.max(4, window.innerWidth - w - 4)), minWidth: horizontal ? 0 : Math.max(fit ? 0 : r.width, minWidth ?? 0) };
				side = p;
				return;
			}
			if (fixed) {
				const left = right ? r.right - w : r.left;
				pos = { top: clamp(above ? r.top - h - 4 : r.bottom + 4, h, window.innerHeight), left: clamp(left, w, window.innerWidth), minWidth: Math.max(fit ? 0 : r.width, minWidth ?? 0) };
			}
			flip = above;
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
		if (fixed) { window.addEventListener('scroll', place, true); window.addEventListener('resize', place); }
		// Content that changes size while open (e.g. loaded asynchronously) moves the edge it grows from
		const stopResize = fixed ? observeResize(el, place) : undefined;
		return () => {
			stopResize?.();
			window.removeEventListener('pointerdown', down);
			keyTarget.removeEventListener('keydown', key as EventListener);
			if (fixed) { window.removeEventListener('scroll', place, true); window.removeEventListener('resize', place); }
		};
	});
</script>

{#if open}
	<div
		class="tr-popover" bind:this={el} data-tr-popover data-tr-owner={ownerId} data-flip={flip} data-align={align} data-fit={(fitContent && !matchWidth) || undefined} data-fixed={fixed} data-placement={placement ? side : undefined}
	 {@attach cssvars(() => ({ 'top': fixed ? `${pos.top}px` : undefined }))} {@attach cssvars(() => ({ 'left': fixed ? `${pos.left}px` : undefined }))} {@attach cssvars(() => ({ 'min-width': fixed ? `${pos.minWidth}px` : undefined }))} {@attach cssvars(() => ({ 'width': fixed && matchWidth ? `${pos.minWidth}px` : undefined }))}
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
