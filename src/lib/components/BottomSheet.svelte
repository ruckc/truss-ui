<script module lang="ts">
	export type BottomSheetLabels = {
		/** Accessible name of the sheet (a landmark). */
		sheet: string;
		/** Accessible name of the drag handle button. */
		resize: string;
	};
	const DEFAULTS: BottomSheetLabels = { sheet: 'Sheet', resize: 'Resize sheet' };
</script>

<script lang="ts">
	import { setPageNav } from '../page-nav.js';
	import { useLabels } from '../labels.js';
	import { cssvars } from '../cssvars.js';
	import { scrollFocus } from '../scrollfocus.js';
	import SsrStyle from './SsrStyle.svelte';
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { startDrag } from '../drag.js';
	import { getVisualViewport } from '../env.js';
	import { useVisualViewport } from '../viewport.js';
	setPageNav(null); // a Page inside does not inherit the layout's nav line

	/** A snap point: a number is px, `"50%"` a share of the room above the keyboard and below the top safe area. */
	type Snap = number | `${number}%`;

	let {
		snap = $bindable(0),
		snaps = [120, '50%', '100%'],
		height = $bindable(0),
		inset = $bindable(0),
		label,
		handleLabel,
		labels,
		class: klass,
		children,
		...rest
	}: {
		/** Index into `snaps` the sheet rests at. Dragging, tapping the handle, the arrow keys and Escape change it. */
		snap?: number;
		/** Resting heights, smallest first (at least one): px numbers or percentage strings (of the visible viewport minus the top safe area). The first is the peek. */
		snaps?: Snap[];
		/** Output: the sheet's visible height in px, following the drag and the animation. */
		height?: number;
		/** Output: px the sheet covers from the bottom of the layout viewport (its height plus the on-screen keyboard), for padding the content behind it. */
		inset?: number;
		/** Accessible name of the sheet region (default “Sheet”). Wins over `labels.sheet`. */
		label?: string;
		/** Accessible name of the drag handle button (default “Resize sheet”). Wins over `labels.resize`. */
		handleLabel?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<BottomSheetLabels>;
		class?: string;
		children: Snippet;
	} & Omit<HTMLAttributes<HTMLElement>, 'children' | 'class'> = $props();

	const L = useLabels('BottomSheet', DEFAULTS, () => labels);
	const uid = $props.id();
	const last = $derived(Math.max(0, snaps.length - 1));
	const cur = $derived(Math.min(Math.max(0, Math.round(snap) || 0), last));
	const css = (s: Snap) => (typeof s === 'number' ? `min(${Math.max(0, s)}px, var(--avail))` : `calc(var(--avail) * ${parseFloat(s) / 100})`);

	let el = $state<HTMLElement>();
	let probe = $state<HTMLElement>();
	let dragH = $state<number>();
	let suppress = false;
	let stop: (() => void) | undefined;

	// While mounted, mirror the visual viewport into --tr-vvh / --tr-vv-top / --tr-keyboard-inset (ref-counted with the overlays)
	$effect(() => useVisualViewport());

	// Publish the visible height and the covered inset; re-measure when the keyboard moves the sheet without resizing it
	const track = (node: HTMLElement) => {
		const measure = () => {
			height = node.offsetHeight;
			inset = height + (parseFloat(getComputedStyle(node).bottom) || 0);
		};
		measure();
		const ro = new ResizeObserver(measure);
		ro.observe(node);
		const vv = getVisualViewport();
		vv?.addEventListener('resize', measure);
		vv?.addEventListener('scroll', measure);
		return () => {
			ro.disconnect();
			vv?.removeEventListener('resize', measure);
			vv?.removeEventListener('scroll', measure);
		};
	};

	$effect(() => () => stop?.());

	/** The px of each snap right now (percentages resolve against the probe, which is as tall as the room available). */
	const sizes = () => {
		const avail = probe!.offsetHeight;
		return snaps.map((s) => (typeof s === 'number' ? Math.min(Math.max(0, s), avail) : (avail * parseFloat(s)) / 100));
	};
	const nearest = (h: number) => {
		const px = sizes();
		let best = 0;
		for (let i = 1; i < px.length; i++) if (Math.abs(px[i] - h) < Math.abs(px[best] - h)) best = i;
		return best;
	};
	const go = (i: number) => (snap = Math.min(Math.max(0, i), last));

	function onpointerdown(e: PointerEvent) {
		if (stop) return;
		const start = el!.offsetHeight;
		const px = sizes();
		const lo = Math.min(...px), hi = Math.max(...px);
		let samples: { t: number; y: number }[] = [];
		let moved = false;
		const finish = () => { stop = undefined; dragH = undefined; };
		stop = startDrag(e, {
			threshold: 4,
			cursor: 'grabbing',
			move(ev, _dx, dy) {
				moved = true;
				dragH = Math.min(Math.max(start - dy, lo), hi);
				samples.push({ t: ev.timeStamp, y: ev.clientY });
				samples = samples.filter((s) => ev.timeStamp - s.t <= 100);
			},
			end(ev, cancelled) {
				const h = dragH ?? start;
				if (moved) { suppress = true; setTimeout(() => (suppress = false)); }
				// velocity (px/ms, downward positive) over the last 100ms; a pointer that rested before release carries none
				const a = samples[0], b = samples[samples.length - 1];
				const v = !cancelled && a && b && b.t > a.t && ev.timeStamp - b.t < 80 ? (b.y - a.y) / (b.t - a.t) : 0;
				if (moved) go(nearest(h - v * 200));
				finish();
			}
		});
		// a press that is not a drag (a mouse button other than the primary) leaves `stop` unset
	}

	function onclick() {
		if (suppress) return;
		go(cur >= last ? 0 : cur + 1);
	}

	function onhandlekey(e: KeyboardEvent) {
		const k = e.key;
		const to = k === 'ArrowUp' ? cur + 1 : k === 'ArrowDown' ? cur - 1 : k === 'Home' ? 0 : k === 'End' ? last : undefined;
		if (to === undefined) return;
		e.preventDefault();
		go(to);
	}

	function onkeydown(e: KeyboardEvent) {
		if (e.key !== 'Escape' || e.defaultPrevented || cur === 0) return;
		if ((e.target as Element).closest('dialog[open], [data-tr-popover]')) return;
		e.preventDefault();
		go(cur - 1);
	}
</script>

<SsrStyle {uid} rules={{ '': { '--h': dragH !== undefined ? `${dragH}px` : css(snaps[cur]) } }} />
<!-- svelte-ignore a11y_no_noninteractive_element_interactions: Escape is a shortcut on top of the always-available handle button -->
<section
	{...rest} bind:this={el} data-sv={uid} class={['tr-bottom-sheet', klass]} aria-label={label ?? L.sheet} data-snap={cur} data-dragging={dragH !== undefined}
 {@attach cssvars(() => ({ '--h': dragH !== undefined ? `${dragH}px` : css(snaps[cur]) }))} {onkeydown} {@attach track}
>
	<button
		type="button" class="handle" aria-label={handleLabel ?? L.resize} aria-expanded={cur > 0} aria-controls="{uid}-body"
		onpointerdown={onpointerdown} {onclick} onkeydown={onhandlekey}
	></button>
	<div class="body" id="{uid}-body" {@attach scrollFocus()}>{@render children()}</div>
	<div class="probe" bind:this={probe} aria-hidden="true"></div>
</section>

<style>
	.tr-bottom-sheet {
		--avail: max(0px, calc(var(--tr-vvh, 100dvh) - env(safe-area-inset-top, 0px)));
		position: fixed; left: 0; right: 0; bottom: var(--tr-keyboard-inset, 0px); z-index: 30; box-sizing: border-box;
		height: var(--h); max-height: var(--avail); display: flex; flex-direction: column; overflow: hidden;
		padding: 0 env(safe-area-inset-right, 0px) 0 env(safe-area-inset-left, 0px);
		background: var(--tr-surface-container-low); color: var(--tr-on-surface); border: 1px solid var(--tr-outline-variant); border-bottom: 0;
		border-radius: var(--tr-radius-lg) var(--tr-radius-lg) 0 0; box-shadow: var(--tr-elevation-4);
		transition: height var(--tr-dur) var(--tr-ease);
	}
	.tr-bottom-sheet[data-dragging='true'] { transition: none; }
	/* No child elements: the grip is a pseudo-element, so every touch lands on the button and its implicit pointer capture stays put */
	.handle { position: relative; flex: none; width: 100%; height: 28px; padding: 0; border: 0; background: transparent; cursor: grab; touch-action: none; }
	.handle::before { content: ''; position: absolute; left: 50%; top: 10px; width: 40px; height: 5px; margin-left: -20px; border-radius: 3px; background: var(--tr-outline); transition: background-color var(--tr-dur) var(--tr-ease); }
	.handle:hover::before { background: var(--tr-on-surface-variant); }
	.handle:focus-visible { outline: none; box-shadow: inset 0 0 0 2px var(--tr-primary); }
	.body:focus-visible { outline: 2px solid var(--tr-primary); outline-offset: -2px; }
	.body { flex: 1; min-height: 0; overflow: auto; overscroll-behavior: contain; padding: 0 16px calc(12px + env(safe-area-inset-bottom, 0px)); }
	.probe { position: absolute; left: 0; bottom: 0; width: 0; height: var(--avail); visibility: hidden; pointer-events: none; }
	@media (prefers-reduced-motion: reduce) { .tr-bottom-sheet, .handle::before { transition: none; } }
</style>
