<script module lang="ts">
	export type CarouselLabels = {
		/** Accessible name of the previous button. */
		previous: string;
		/** Accessible name of the next button. */
		next: string;
		/** Accessible name of the button that stops the automatic slide show. */
		pause: string;
		/** Accessible name of the button that starts the automatic slide show. */
		play: string;
		/** Accessible name of slide `i` of `n` (0-based `i`). */
		slide: (i: number, n: number) => string;
		/** Accessible name of the group of dots. */
		choose: string;
		/** Accessible name of the dot of the slide number `n` (1-based). */
		goTo: (n: number) => string;
	};
	const DEFAULTS: CarouselLabels = {
		previous: 'Previous slide',
		next: 'Next slide',
		pause: 'Stop automatic slide show',
		play: 'Start automatic slide show',
		slide: (i, n) => `${i + 1} of ${n}`,
		choose: 'Choose a slide',
		goTo: (n) => `Go to slide ${n}`
	};
</script>

<script lang="ts" generics="T">
	import { useLabels } from '../labels.js';
	import { cssvars } from '../cssvars.js';
	import SsrStyle from './SsrStyle.svelte';
	const uid = $props.id();
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import Button from './Button.svelte';
	import { mediaMatches, watchMedia } from '../env.js';
	import { stepIndex } from '../media.js';

	/**
	 * A one-slide-at-a-time carousel after the WAI-ARIA carousel pattern: a `region` with `aria-roledescription="carousel"`, each slide a
	 * `group` with `aria-roledescription="slide"` named "2 of 5", previous and next buttons, a row of dots, and a live region that is
	 * `off` while the carousel rotates by itself and `polite` otherwise. The slides sit in a scroll-snap strip, so a touch swipe or a
	 * trackpad scrolls natively; only the current slide is interactive (the others are `inert`).
	 *
	 * Automatic rotation (`autoplay`) shows a pause/start button, stops while the pointer is over the carousel or focus is inside it,
	 * stops while the tab is hidden, and never runs under `prefers-reduced-motion`. Scrolling between slides is instant under reduced motion.
	 */
	let {
		items,
		slide,
		label,
		index = $bindable(0),
		loop = true,
		autoplay = false,
		interval = 5000,
		dots = true,
		arrows = true,
		ratio,
		prevLabel,
		nextLabel,
		pauseLabel,
		playLabel,
		slideLabel,
		labels,
		onchange,
		class: klass = '',
		...rest
	}: {
		/** One entry per slide; each is passed to `slide`. */
		items: T[];
		/** Renders a slide from its item and index. */
		slide: Snippet<[T, number]>;
		/** Accessible name of the carousel, for example "Featured stories". */
		label: string;
		/** The current slide (0-based). Bindable; follows buttons, dots, swipes and autoplay. */
		index?: number;
		/** Wrap from the last slide to the first and back (the buttons never disable). Off holds at both ends. */
		loop?: boolean;
		/** Rotate by itself. A start/stop button appears. Off under `prefers-reduced-motion`. */
		autoplay?: boolean;
		/** Milliseconds each slide stays when `autoplay` runs. */
		interval?: number;
		/** Show a dot per slide to jump to it. */
		dots?: boolean;
		/** Show the previous and next buttons. */
		arrows?: boolean;
		/** Fix the slide height with an aspect ratio (width over height). Without it the slides are as tall as their content. */
		ratio?: number;
		/** Accessible name of the previous button (default “Previous slide”). Wins over `labels.previous`. */
		prevLabel?: string;
		/** Accessible name of the next button (default “Next slide”). Wins over `labels.next`. */
		nextLabel?: string;
		/** Accessible name of the stop button (default “Stop automatic slide show”). Wins over `labels.pause`. */
		pauseLabel?: string;
		/** Accessible name of the start button (default “Start automatic slide show”). Wins over `labels.play`. */
		playLabel?: string;
		/** The accessible name of slide `i` of `n` (0-based). Wins over `labels.slide`. */
		slideLabel?: (i: number, n: number) => string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<CarouselLabels>;
		/** Called with the new index when the user (or autoplay) moves to another slide. */
		onchange?: (index: number) => void;
		class?: string;
	} & Omit<HTMLAttributes<HTMLElement>, 'children' | 'onchange' | 'role'> = $props();

	const L = useLabels('Carousel', DEFAULTS, () => labels);
	let vp = $state<HTMLElement>();
	let hover = $state(false);
	let inside = $state(false);
	let hidden = $state(false);
	let reduced = $state(false);
	let stopped = $state(false);
	/** The visitor pressed Start: rotation then runs even over a hovered or focused carousel (they just used a control in it). */
	let forced = $state(false);
	let settle: ReturnType<typeof setTimeout> | undefined;

	const count = $derived(items.length);
	const at = $derived(stepIndex(index, 0, count, false));
	const auto = $derived(autoplay && !reduced && count > 1);
	const rotating = $derived(auto && !stopped);
	const running = $derived(rotating && !hidden && (forced || (!hover && !inside)));

	$effect(() => {
		reduced = mediaMatches('(prefers-reduced-motion: reduce)');
		const off = watchMedia('(prefers-reduced-motion: reduce)', (m) => (reduced = m));
		hidden = document.hidden;
		const vis = () => (hidden = document.hidden);
		document.addEventListener('visibilitychange', vis);
		return () => { off(); document.removeEventListener('visibilitychange', vis); clearTimeout(settle); };
	});

	function go(step: number) {
		const next = stepIndex(at, step, count, loop);
		if (next === at) return;
		index = next;
		onchange?.(next);
	}
	function jump(i: number) {
		if (i === at) return;
		index = i;
		onchange?.(i);
	}

	// the strip follows `index` (first paint instantly, later moves smoothly unless reduced motion says otherwise: the CSS decides)
	let placed = false;
	/**
	 * The slide the strip is scrolling to because `index` changed. Until the strip gets there, its position is the carousel's own
	 * move in flight, not a swipe, so it must not set `index`. A move overtaken by the next one (autoplay faster than a smooth scroll
	 * on a busy page) ends with a `scrollend` part-way. Reading the strip at that point sent `index` back to the slide it was
	 * leaving, over and over, so autoplay stalled. The visitor's own input on the strip hands control back to them.
	 * This is a slide, not an offset. A slide's real width can be fractional while `clientWidth` is rounded, so slide i rests up to
	 * i/2 px away from i × clientWidth. An offset compared within 1 px stopped matching after a few slides, and every later scroll
	 * (find-in-page and scrollIntoView included) was then ignored.
	 */
	let own: number | undefined;
	/** The slide nearest a scroll offset (NaN once the strip is gone, which fails every range check). */
	const slideAt = (pos: number) => Math.round(pos / Math.max(1, Number(vp?.clientWidth)));
	const rtl = () => getComputedStyle(vp!).direction === 'rtl';
	/** How far the strip is scrolled from its first slide. Right to left, `scrollLeft` runs from 0 down to negative values (#366). */
	const offset = () => Math.abs(Number(vp?.scrollLeft));
	$effect(() => {
		const v = vp!;
		const target = at;
		// a settle timer from an earlier scroll must not undo this move
		clearTimeout(settle);
		const left = target * v.clientWidth;
		// already there (within the rounding of clientWidth, see `own`)
		if (Math.abs(offset() - left) <= 1 + target / 2) { placed = true; own = undefined; return; }
		own = target;
		// the mandatory snap lands it exactly on the slide
		v.scrollTo({ left: rtl() ? -left : left, behavior: placed ? 'auto' : 'instant' });
		placed = true;
	});
	// Input that scrolls the strip: a wheel or trackpad, a touch, or a middle-button autoscroll. A plain press does not count: the
	// strip shows no scrollbar and a mouse cannot drag it, so a click on a slide's content during the carousel's own move is not a swipe.
	const userScroll = () => (own = undefined);
	const userPress = (e: PointerEvent) => { if (e.button === 1) userScroll(); };
	// and `index` follows the strip once a swipe or a scroll has settled
	function settled() {
		const i = slideAt(offset());
		if (own !== undefined) {
			if (i === own) own = undefined;
			return;
		}
		if (i !== at && i >= 0 && i < count) jump(i);
	}
	// `scrollend` fires once a scroll, smooth movement and snapping included, has come to rest. A pause between `scroll` events
	// is no such sign: on a busy main thread a smooth move can go 90 ms without a frame. Browsers without `scrollend` fall back
	// to that pause.
	const hasScrollEnd = typeof window !== 'undefined' && 'onscrollend' in window;
	function scrolled() {
		if (hasScrollEnd) return;
		clearTimeout(settle);
		settle = setTimeout(settled, 90);
	}

	// autoplay: one timer per slide, restarted by every change of slide or pause state
	$effect(() => {
		at;
		if (!running) return;
		const t = setTimeout(() => go(1), interval);
		return () => clearTimeout(t);
	});

	function key(e: KeyboardEvent) {
		if (e.altKey || e.ctrlKey || e.metaKey) return;
		// the arrows go the way the slides lie: right to left, ArrowLeft is the next slide
		const back = rtl() ? 'ArrowRight' : 'ArrowLeft';
		if (e.key === back) go(-1);
		else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') go(1);
		else if (e.key === 'Home') jump(0);
		else if (e.key === 'End') jump(count - 1);
		else return;
		e.preventDefault();
	}
</script>

<section
	class="car {klass}"
	{...rest}
	aria-roledescription="carousel"
	aria-label={label}
	data-rotating={running}
	onpointerenter={() => (hover = true)}
	onpointerleave={() => (hover = false)}
	onfocusin={() => (inside = true)}
	onfocusout={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) inside = false; }}
>
	<div class="top">
		{#if auto}
			<Button variant="minimal" intent="neutral" size="sm" icon={stopped ? 'play' : 'pause'} aria-label={stopped ? (playLabel ?? L.play) : (pauseLabel ?? L.pause)} onclick={() => { stopped = !stopped; forced = !stopped; }} />
		{/if}
	</div>
	<div class="frame">
		<SsrStyle {uid} rules={{ '': { 'aspect-ratio': ratio } }} />
		<!-- the strip scrolls sideways, so it takes focus (arrow keys move between slides) -->
		<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_static_element_interactions -->
		<div
			bind:this={vp} class="vp" data-sv={uid} tabindex="0" aria-live={rotating ? 'off' : 'polite'} aria-atomic="false"
		 {@attach cssvars(() => ({ 'aspect-ratio': ratio }))} onscroll={scrolled} onscrollend={settled} onkeydown={key}
		 onpointerdown={userPress} ontouchstart={userScroll} onwheel={userScroll}
		>
			{#each items as item, i (i)}
				<div class="sl" role="group" aria-roledescription="slide" aria-label={(slideLabel ?? L.slide)(i, count)} inert={i !== at} data-current={i === at}>
					{@render slide(item, i)}
				</div>
			{/each}
		</div>
		{#if arrows && count > 1}
			<div class="btn prev"><Button variant="tonal" size="sm" icon="chevron-left" aria-label={prevLabel ?? L.previous} disabled={!loop && at === 0} onclick={() => go(-1)} /></div>
			<div class="btn next"><Button variant="tonal" size="sm" icon="chevron-right" aria-label={nextLabel ?? L.next} disabled={!loop && at === count - 1} onclick={() => go(1)} /></div>
		{/if}
	</div>
	{#if dots && count > 1}
		<div class="dots" role="group" aria-label={L.choose}>
			{#each items as _, i (i)}
				<button type="button" class="dot" aria-label={L.goTo(i + 1)} aria-current={i === at ? 'true' : undefined} onclick={() => jump(i)}></button>
			{/each}
		</div>
	{/if}
</section>

<style>
	.car { display: flex; flex-direction: column; gap: var(--tr-space-2); min-width: 0; }
	.top:empty { display: none; }
	.top { display: flex; justify-content: flex-end; }
	.frame { position: relative; min-width: 0; }
	.vp {
		display: flex; overflow-x: auto; scroll-snap-type: x mandatory; scroll-behavior: smooth; overscroll-behavior-x: contain;
		scrollbar-width: none; border-radius: var(--tr-radius-md);
	}
	.vp::-webkit-scrollbar { display: none; }
	.vp:focus-visible { outline: 2px solid var(--tr-primary); outline-offset: 2px; }
	.sl { flex: 0 0 100%; min-width: 0; scroll-snap-align: start; scroll-snap-stop: always; }
	.btn { position: absolute; top: 50%; transform: translateY(-50%); z-index: 1; }
	.prev { inset-inline-start: var(--tr-space-2); }
	.next { inset-inline-end: var(--tr-space-2); }
	/* right to left the previous button is on the right: its chevron points that way */
	.car:dir(rtl) .btn :global(svg) { transform: scaleX(-1); }
	/* the same from the `dir` attribute: Chrome's :dir(rtl) misses elements added later under a root whose `dir` came from a prop (see TransportRange) */
	@scope ([dir='rtl']) to ([dir='ltr'], [dir='auto']) {
		.btn :global(svg) { transform: scaleX(-1); }
	}
	.dots { display: flex; justify-content: center; gap: var(--tr-space-1); }
	/* the dot is a small circle inside a 24px square hit area */
	.dot { position: relative; width: 24px; height: 24px; padding: 0; border: 0; background: none; cursor: pointer; border-radius: 50%; }
	.dot::before { content: ''; position: absolute; inset: 7px; border-radius: 50%; background: var(--tr-outline); transition: background var(--tr-dur) var(--tr-ease), transform var(--tr-dur-move) var(--tr-ease); }
	.dot:hover::before { background: var(--tr-on-surface-variant); }
	.dot[aria-current='true']::before { background: var(--tr-primary); transform: scale(1.25); }
	.dot:focus-visible { outline: 2px solid var(--tr-primary); outline-offset: -2px; }
	@media (prefers-reduced-motion: reduce) { .vp { scroll-behavior: auto; } }
</style>
