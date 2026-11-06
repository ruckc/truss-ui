<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * Anchored surface. By default place it inside a `position: relative` wrapper (`.tr-anchor`); it anchors to its
	 * parent, flips above when there is no room below, and closes on outside press or Escape.
	 * With `fixed` + `anchor` it positions against the viewport instead, so it can escape clipping/scrolling ancestors
	 * (tables, panels) — render it anywhere.
	 */
	let {
		open = $bindable(false),
		onclose,
		align = 'start',
		fixed = false,
		anchor,
		children
	}: {
		open?: boolean;
		/** `refocus` is true when closed by Escape, so the owner can return focus to its trigger. */
		onclose?: (refocus: boolean) => void;
		align?: 'start' | 'end';
		/** Viewport-fixed positioning against `anchor`. */
		fixed?: boolean;
		anchor?: HTMLElement | null;
		children: Snippet;
	} = $props();

	let el = $state<HTMLDivElement>();
	let flip = $state(false);
	let pos = $state({ top: 0, left: 0, minWidth: 0 });

	function close(refocus: boolean) {
		open = false;
		onclose?.(refocus);
	}

	$effect(() => {
		if (!open || !el) return;
		const host = fixed && anchor ? anchor : el.parentElement!;
		const place = () => {
			const r = host.getBoundingClientRect();
			const h = el!.offsetHeight, w = el!.offsetWidth;
			const above = r.bottom + h + 8 > window.innerHeight && r.top > h + 8;
			if (fixed) {
				const left = align === 'end' ? r.right - w : r.left;
				pos = { top: above ? r.top - h - 4 : r.bottom + 4, left: Math.min(Math.max(4, left), window.innerWidth - w - 4), minWidth: r.width };
			}
			flip = above;
		};
		place();
		const down = (e: PointerEvent) => {
			const t = e.target as Node;
			if (!host.contains(t) && !el!.contains(t)) close(false);
		};
		const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); close(true); } };
		window.addEventListener('pointerdown', down);
		// Fixed popovers may live outside the anchor's subtree, so listen globally
		const keyTarget: EventTarget = fixed ? window : host;
		keyTarget.addEventListener('keydown', key as EventListener);
		if (fixed) { window.addEventListener('scroll', place, true); window.addEventListener('resize', place); }
		return () => {
			window.removeEventListener('pointerdown', down);
			keyTarget.removeEventListener('keydown', key as EventListener);
			if (fixed) { window.removeEventListener('scroll', place, true); window.removeEventListener('resize', place); }
		};
	});
</script>

{#if open}
	<div
		class="tr-popover" bind:this={el} data-flip={flip} data-align={align} data-fixed={fixed}
		style:top={fixed ? `${pos.top}px` : undefined} style:left={fixed ? `${pos.left}px` : undefined} style:min-width={fixed ? `${pos.minWidth}px` : undefined}
	>{@render children()}</div>
{/if}

<style>
	.tr-popover {
		position: absolute; z-index: 50; top: calc(100% + 4px); left: 0; min-width: 100%;
		background: var(--tr-surface-container-low); border: 1px solid var(--tr-outline-variant);
		border-radius: var(--tr-radius-md); box-shadow: var(--tr-elevation-2);
		animation: rise var(--tr-dur) var(--tr-ease);
	}
	.tr-popover[data-align='end'] { left: auto; right: 0; }
	.tr-popover[data-flip='true'] { top: auto; bottom: calc(100% + 4px); }
	.tr-popover[data-fixed='true'] { position: fixed; z-index: 300; right: auto; bottom: auto; }
	@keyframes rise { from { opacity: 0; transform: translateY(-4px); } }
</style>
