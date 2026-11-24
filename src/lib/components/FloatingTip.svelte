<script lang="ts">
	import { csstext } from '../cssvars.js';
	import type { Snippet } from 'svelte';
	import { ensureId } from '../popover.js';

	/**
	 * A controlled, pointer-following tooltip for things that are not elements you can wrap: canvas and SVG marks, map features,
	 * chart hit-areas. You drive it from your own pointer handlers; it only positions and shows the bubble.
	 */
	let {
		open = false,
		x,
		y,
		container,
		text,
		children,
		id,
		offset = 12
	}: {
		/** Whether the tip is shown. */
		open?: boolean;
		/** Pointer position in px relative to the top-left of `container` (for a mouse event: `e.clientX - rect.left`, or `e.offsetX` when the event target is the container itself). */
		x: number;
		y: number;
		/** The element the coordinates are relative to. The tip flips to stay inside its bounds. */
		container: HTMLElement | null | undefined;
		/** Plain-text content. */
		text?: string;
		/** Rich (non-interactive) content; the tip is `pointer-events: none`, so put no links or buttons in it. */
		children?: Snippet;
		/** Set an `id` so the hovered element can reference the tip with `aria-describedby`. */
		id?: string;
		/** Gap in px between the pointer and the tip. */
		offset?: number;
	} = $props();

	const uid = $props.id();
	let tip = $state<HTMLDivElement>();
	let owner = $state<string>();
	let left = $state(0);
	let top = $state(0);
	let flipX = $state(false);
	let flipY = $state(false);
	let ready = $state(false);
	// built in script: template-string interpolation in markup would add unreachable `?? ''` branches
	const style = $derived(`left: ${left}px; top: ${top}px`);

	// Placed after render so the bubble's own size is known. Right/below the pointer by default, flipped when it would leave the container.
	$effect(() => {
		if (!tip || !container) {
			ready = false;
			return;
		}
		owner = ensureId(container, `${uid}-container`);
		const c = container.getBoundingClientRect();
		const t = tip.getBoundingClientRect();
		flipX = x + offset + t.width > c.width;
		flipY = y + offset + t.height > c.height;
		const l = flipX ? x - offset - t.width : x + offset;
		const tp = flipY ? y - offset - t.height : y + offset;
		left = c.left + Math.min(Math.max(0, l), Math.max(0, c.width - t.width));
		top = c.top + Math.min(Math.max(0, tp), Math.max(0, c.height - t.height));
		ready = true;
	});
</script>

{#if open}
	<div class="tip" role="tooltip" {id} data-tr-popover data-tr-owner={owner} bind:this={tip} {@attach csstext(() => style)} data-ready={ready} data-flip-x={flipX} data-flip-y={flipY}>
		{#if text}<span class="txt">{text}</span>{/if}
		{#if children}<span class="rich">{@render children()}</span>{/if}
	</div>
{/if}

<style>
	.tip {
		position: fixed; z-index: 200; max-width: 260px; padding: 4px 8px; pointer-events: none; visibility: hidden;
		display: flex; align-items: center; flex-wrap: wrap; gap: 4px 8px;
		background: var(--tr-on-surface); color: var(--tr-surface); border-radius: var(--tr-radius-sm);
		font: 500 var(--tr-text-sm) / 1.35 var(--tr-font-sans); box-shadow: var(--tr-elevation-2);
	}
	.tip[data-ready='true'] { visibility: visible; }
</style>
