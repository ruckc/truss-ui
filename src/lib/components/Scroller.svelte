<script lang="ts">
	import SsrStyle from './SsrStyle.svelte';
	import { cssvars } from '../cssvars.js';
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import Button from './Button.svelte';

	/**
	 * A horizontal strip of media or cards that scrolls sideways, with optional scroll snapping.
	 *
	 * The scroll area is a `role="region"` named by `label`. It joins the tab order (`tabindex="0"`) only
	 * while its content overflows, so keyboard users can scroll it with the arrow keys and nothing is
	 * focusable when everything fits. Overflow is measured with a `ResizeObserver`, so the server render
	 * and the first paint show a plain, unfocusable region. Images inside the strip fill their item and
	 * take rounded corners from the radius tokens. With reduced motion, scrolling is instant.
	 */
	const uid = $props.id();
	let {
		label,
		itemWidth,
		gap = 3,
		snap = 'start',
		controls = false,
		fade = true,
		prevLabel = 'Previous',
		nextLabel = 'Next',
		class: klass = '',
		children,
		...rest
	}: {
		/** Accessible name of the scroll region, for example "Library screenshots". */
		label: string;
		/** A CSS length (`260px`, `70%`, `18rem`) applied to each direct child as a fixed `width`. Without it, children keep their natural width. */
		itemWidth?: string;
		/** Space between items: a spacing token step, 1 to 12 (`--tr-space-N`). */
		gap?: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;
		/** Where items settle after a scroll: against the `start` edge, in the `center`, or `none` for free scrolling. */
		snap?: 'start' | 'center' | 'none';
		/** Show previous and next buttons while the content overflows. They sit over the strip and disable at each end. */
		controls?: boolean;
		/** Fade the edges that have more content beyond them. Only applies while the content overflows. */
		fade?: boolean;
		/** Accessible name of the previous button. */
		prevLabel?: string;
		/** Accessible name of the next button. */
		nextLabel?: string;
		/** Extra class names for the root element. */
		class?: string;
		/** The items. Each direct child is one item. */
		children?: Snippet;
	} & Omit<HTMLAttributes<HTMLDivElement>, 'children'> = $props();

	let viewport = $state<HTMLElement>();
	let track = $state<HTMLElement>();
	let overflows = $state(false);
	let atStart = $state(true);
	let atEnd = $state(true);

	function measure() {
		// a smooth scroll still running when the strip unmounts fires one more scroll event after the binding is cleared
		const v = viewport;
		if (!v) return;
		overflows = v.scrollWidth > v.clientWidth + 1;
		const x = Math.abs(v.scrollLeft);
		atStart = x <= 1;
		atEnd = x + v.clientWidth >= v.scrollWidth - 1;
	}

	$effect(() => {
		const ro = new ResizeObserver(measure);
		ro.observe(viewport!);
		ro.observe(track!);
		return () => ro.disconnect();
	});

	/** Scroll by most of a viewport; the CSS `scroll-behavior` makes it smooth, or instant under reduced motion. */
	function page(dir: 1 | -1) {
		viewport!.scrollBy({ left: dir * viewport!.clientWidth * 0.8 });
	}
</script>

<div class="sc {klass}" data-overflow={overflows} {...rest}>
	<div
		bind:this={viewport}
		class="vp"
		role="region"
		aria-label={label}
		{...overflows ? { tabindex: 0 } : {}}
		data-snap={snap}
		data-fade-start={fade && overflows && !atStart}
		data-fade-end={fade && overflows && !atEnd}
		onscroll={measure}
	>
		<SsrStyle {uid} rules={{ '': { '--_item': itemWidth } }} />
		<div bind:this={track} class="track" data-fixed={itemWidth ? '' : undefined} data-gap={gap} data-sv={uid} {@attach cssvars(() => ({ '--_item': itemWidth }))}>{@render children?.()}</div>
	</div>
	{#if controls && overflows}
		<div class="btn prev"><Button variant="tonal" size="sm" icon="chevron-left" aria-label={prevLabel} disabled={atStart} onclick={() => page(-1)} /></div>
		<div class="btn next"><Button variant="tonal" size="sm" icon="chevron-right" aria-label={nextLabel} disabled={atEnd} onclick={() => page(1)} /></div>
	{/if}
</div>

<style>
	.track[data-gap='1'] { --_gap: var(--tr-space-1); }
	.track[data-gap='2'] { --_gap: var(--tr-space-2); }
	.track[data-gap='3'] { --_gap: var(--tr-space-3); }
	.track[data-gap='4'] { --_gap: var(--tr-space-4); }
	.track[data-gap='5'] { --_gap: var(--tr-space-5); }
	.track[data-gap='6'] { --_gap: var(--tr-space-6); }
	.track[data-gap='7'] { --_gap: var(--tr-space-7); }
	.track[data-gap='8'] { --_gap: var(--tr-space-8); }
	.track[data-gap='9'] { --_gap: var(--tr-space-9); }
	.track[data-gap='10'] { --_gap: var(--tr-space-10); }
	.track[data-gap='11'] { --_gap: var(--tr-space-11); }
	.track[data-gap='12'] { --_gap: var(--tr-space-12); }
	.sc { position: relative; min-width: 0; }
	.vp {
		overflow-x: auto;
		overscroll-behavior-x: contain;
		scroll-behavior: smooth;
		scrollbar-width: thin;
		border-radius: var(--tr-radius-md);
	}
	.vp[data-snap='start'], .vp[data-snap='center'] { scroll-snap-type: x mandatory; }
	.vp:focus-visible { outline: 2px solid var(--tr-primary); outline-offset: -2px; }
	.track { display: flex; gap: var(--_gap); width: max-content; min-width: 100%; }
	.track > :global(*) { flex: none; }
	.track[data-fixed] > :global(*) { width: var(--_item); max-width: none; }
	.vp[data-snap='start'] .track > :global(*) { scroll-snap-align: start; }
	.vp[data-snap='center'] .track > :global(*) { scroll-snap-align: center; }
	.track :global(img) { display: block; max-width: 100%; height: auto; border-radius: var(--tr-radius-md); }
	.track[data-fixed] > :global(:not(img) img) { width: 100%; }

	/* edge fades: mask the sides that still have content beyond them */
	.vp[data-fade-start='true'] { mask-image: linear-gradient(to right, transparent, #000 var(--tr-space-9)); }
	.vp[data-fade-end='true'] { mask-image: linear-gradient(to left, transparent, #000 var(--tr-space-9)); }
	.vp[data-fade-start='true'][data-fade-end='true'] { mask-image: linear-gradient(to right, transparent, #000 var(--tr-space-9), #000 calc(100% - var(--tr-space-9)), transparent); }

	.btn { position: absolute; top: 50%; transform: translateY(-50%); z-index: 1; }
	.prev { inset-inline-start: var(--tr-space-2); }
	.next { inset-inline-end: var(--tr-space-2); }

	@media (prefers-reduced-motion: reduce) { .vp { scroll-behavior: auto; } }
</style>
