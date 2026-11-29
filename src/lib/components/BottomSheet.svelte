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
	import { sheetHandle, snapCss as css, snapForKey, snapSizes, type Snap } from '../sheet.js';
	import { getVisualViewport } from '../env.js';
	import { useVisualViewport } from '../viewport.js';
	setPageNav(null); // a Page inside does not inherit the layout's nav line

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

	let el = $state<HTMLElement>();
	let probe = $state<HTMLElement>();
	let dragH = $state<number>();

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

	/** The px of each snap right now (percentages resolve against the probe, which is as tall as the room available). */
	const sizes = () => snapSizes(snaps, probe!.offsetHeight);
	const go = (i: number) => (snap = Math.min(Math.max(0, i), last));
	const handle = sheetHandle({ el: () => el!, sizes, drag: (h) => (dragH = h), go });
	$effect(() => () => handle.dispose());

	function onhandlekey(e: KeyboardEvent) {
		const to = snapForKey(e.key, cur, last);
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
		onpointerdown={handle.pointerdown} onclick={() => handle.click(cur, last)} onkeydown={onhandlekey}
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
		transition: height var(--tr-dur-move) var(--tr-ease);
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
</style>
