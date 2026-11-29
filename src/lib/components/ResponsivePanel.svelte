<script module lang="ts">
	export type ResponsivePanelLabels = {
		/** Accessible name of the panel (a landmark region). */
		panel: string;
		/** Accessible name of the drag handle button shown while the panel is a bottom sheet. */
		resize: string;
	};
	const DEFAULTS: ResponsivePanelLabels = { panel: 'Panel', resize: 'Resize panel' };
</script>

<script lang="ts">
	import { setPageNav } from '../page-nav.js';
	import { useLabels } from '../labels.js';
	import { cssvars } from '../cssvars.js';
	import { scrollFocus } from '../scrollfocus.js';
	import { narrowBreakpoint } from '../breakpoints.js';
	import SsrStyle from './SsrStyle.svelte';
	import GeneratedStyle from './GeneratedStyle.svelte';
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { sheetHandle, snapCss, snapForKey, snapSizes, type Snap } from '../sheet.js';
	import { getVisualViewport } from '../env.js';
	import { useVisualViewport } from '../viewport.js';
	setPageNav(null); // a Page inside does not inherit the layout's nav line

	let {
		side = 'left',
		width = '360px',
		sheetBelow = narrowBreakpoint(),
		snap = $bindable(0),
		snaps = [120, '50%', '100%'],
		sheet = $bindable(false),
		height = $bindable(0),
		inset = $bindable(0),
		label,
		handleLabel,
		labels,
		class: klass,
		children,
		...rest
	}: {
		/** Which edge the side panel sits on while the viewport is wide. Place the panel in a row flex (or grid) parent next to the content, before it for `left` and after it for `right`. */
		side?: 'left' | 'right';
		/** CSS width of the side panel (default `"360px"`); it never exceeds its parent. */
		width?: string;
		/**
		 * Viewport width at or below which the panel is a bottom sheet (`max-width`, inclusive): px, or any CSS length (`"40rem"`). Default: the app-wide narrow breakpoint (640, see `configureBreakpoints`).
		 * The switch is a media query in a generated `<style>`, so the server render is already right for the device and nothing moves after hydration.
		 */
		sheetBelow?: number | string;
		/** As a bottom sheet: the index into `snaps` it rests at. Dragging, tapping the handle, the arrow keys and Escape change it; it is kept while the panel is a side panel. */
		snap?: number;
		/** As a bottom sheet: resting heights, smallest first (at least one): px numbers or percentage strings (of the visible viewport minus the top safe area). The first is the peek. */
		snaps?: Snap[];
		/** Output: `true` while the panel renders as a bottom sheet. Read after mount (it is `false` in the server render); the layout itself never waits for it. */
		sheet?: boolean;
		/** Output: the panel's visible height in px (following the drag and the animation while it is a sheet). */
		height?: number;
		/** Output: px the sheet covers from the bottom of the layout viewport (its height plus the on-screen keyboard), for padding the content behind it; 0 while it is a side panel. */
		inset?: number;
		/** Accessible name of the panel region (default “Panel”). Wins over `labels.panel`. */
		label?: string;
		/** Accessible name of the sheet's drag handle button (default “Resize panel”). Wins over `labels.resize`. */
		handleLabel?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<ResponsivePanelLabels>;
		class?: string;
		children: Snippet;
	} & Omit<HTMLAttributes<HTMLElement>, 'children' | 'class'> = $props();

	const L = useLabels('ResponsivePanel', DEFAULTS, () => labels);
	const uid = $props.id();
	const last = $derived(Math.max(0, snaps.length - 1));
	const cur = $derived(Math.min(Math.max(0, Math.round(snap) || 0), last));
	/** The breakpoint as a CSS length; anything that could end the generated rule early is stripped. */
	const below = $derived((typeof sheetBelow === 'number' ? `${sheetBelow}px` : String(sheetBelow)).replace(/[^\w.%()+*/ -]/g, ''));

	let el = $state<HTMLElement>();
	let probe = $state<HTMLElement>();
	let grip = $state<HTMLButtonElement>();
	let dragH = $state<number>();
	const vars = $derived({ '--w': width, '--h': dragH !== undefined ? `${dragH}px` : snapCss(snaps[cur]) });

	// The side panel is the base style; below the breakpoint a media rule turns the same element into a fixed bottom sheet with its handle.
	const rule = $derived.by(() => {
		const n = `[data-sv="${uid}"][data-sv="${uid}"]`;
		return `@media (max-width:${below}){${n}{position:fixed;left:0;right:0;bottom:var(--tr-keyboard-inset,0px);z-index:30;width:auto;max-width:none;height:var(--h);max-height:var(--avail);padding:0 env(safe-area-inset-right,0px) 0 env(safe-area-inset-left,0px);border:1px solid var(--tr-outline-variant);border-bottom:0;border-radius:var(--tr-radius-lg) var(--tr-radius-lg) 0 0;box-shadow:var(--tr-elevation-4);transition:height var(--tr-dur-move) var(--tr-ease)}${n}[data-dragging="true"]{transition:none}${n}>.handle{display:block}${n}>.body{padding:0 16px calc(12px + env(safe-area-inset-bottom,0px))}}`;
	});

	/** Whether the panel is a sheet right now: the media rule shows the handle. */
	const isSheet = () => !!grip && grip.getClientRects().length > 0;

	// While mounted, mirror the visual viewport into --tr-vvh / --tr-vv-top / --tr-keyboard-inset (ref-counted with the overlays)
	$effect(() => useVisualViewport());

	// Publish the mode, the visible height and the covered inset; re-measure when the keyboard moves the sheet without resizing it
	const track = (node: HTMLElement) => {
		const measure = () => {
			sheet = isSheet();
			height = node.offsetHeight;
			inset = sheet ? height + (parseFloat(getComputedStyle(node).bottom) || 0) : 0;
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
		if (e.key !== 'Escape' || e.defaultPrevented || cur === 0 || !isSheet()) return;
		if ((e.target as Element).closest('dialog[open], [data-tr-popover]')) return;
		e.preventDefault();
		go(cur - 1);
	}
</script>

<GeneratedStyle css={rule} />
<SsrStyle {uid} rules={{ '': vars }} />
<!-- svelte-ignore a11y_no_noninteractive_element_interactions: Escape is a shortcut on top of the always-available handle button -->
<section
	{...rest} bind:this={el} data-sv={uid} class={['tr-responsive-panel', klass]} aria-label={label ?? L.panel} data-side={side} data-snap={cur} data-dragging={dragH !== undefined}
	{@attach cssvars(() => vars)} {onkeydown} {@attach track}
>
	<button
		bind:this={grip} type="button" class="handle" aria-label={handleLabel ?? L.resize} aria-expanded={cur > 0} aria-controls="{uid}-body"
		onpointerdown={handle.pointerdown} onclick={() => handle.click(cur, last)} onkeydown={onhandlekey}
	></button>
	<div class="body" id="{uid}-body" {@attach scrollFocus()}>{@render children()}</div>
	<div class="probe" bind:this={probe} aria-hidden="true"></div>
</section>

<style>
	.tr-responsive-panel {
		--avail: max(0px, calc(var(--tr-vvh, 100dvh) - env(safe-area-inset-top, 0px)));
		position: relative; flex: none; align-self: stretch; box-sizing: border-box; width: var(--w, 360px); max-width: 100%; min-height: 0;
		display: flex; flex-direction: column; overflow: hidden;
		background: var(--tr-surface-container-low); color: var(--tr-on-surface);
	}
	.tr-responsive-panel[data-side='left'] { border-right: 1px solid var(--tr-outline-variant); }
	.tr-responsive-panel[data-side='right'] { border-left: 1px solid var(--tr-outline-variant); }
	/* No child elements: the grip is a pseudo-element, so every touch lands on the button and its implicit pointer capture stays put. Hidden (not focusable) while the panel is at the side. */
	.handle { display: none; position: relative; flex: none; width: 100%; height: 28px; padding: 0; border: 0; background: transparent; cursor: grab; touch-action: none; }
	.handle::before { content: ''; position: absolute; left: 50%; top: 10px; width: 40px; height: 5px; margin-left: -20px; border-radius: 3px; background: var(--tr-outline); transition: background-color var(--tr-dur) var(--tr-ease); }
	.handle:hover::before { background: var(--tr-on-surface-variant); }
	.handle:focus-visible { outline: none; box-shadow: inset 0 0 0 2px var(--tr-primary); }
	.body:focus-visible { outline: 2px solid var(--tr-primary); outline-offset: -2px; }
	.body { flex: 1; min-height: 0; overflow: auto; overscroll-behavior: contain; padding: 16px; }
	.probe { position: absolute; left: 0; bottom: 0; width: 0; height: var(--avail); visibility: hidden; pointer-events: none; }
</style>
