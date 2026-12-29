<script module lang="ts">
	export type ResponsivePanelLabels = {
		/** Accessible name of the panel (a landmark region). */
		panel: string;
		/** Accessible name of the drag handle: the button shown while the panel is a bottom sheet, and (with `resizable`) the side panel's resize separator. */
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
	import { startDrag } from '../drag.js';
	import { untrack } from 'svelte';
	setPageNav(null); // a Page inside does not inherit the layout's nav line

	let {
		side = 'left',
		width = $bindable('360px'),
		resizable = false,
		minWidth = 120,
		maxWidth,
		persist,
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
		/**
		 * Width of the side panel: any CSS length (`"360px"`, `"25rem"`, `"30%"`) or a number of px (default `"360px"`); it never exceeds its parent.
		 * Bindable: with `resizable`, a drag or a key writes it back in whole px, as a number if it was a number and otherwise as a `"NNNpx"` string. `bind:width` is how you follow a resize; there is no separate event.
		 */
		width?: string | number;
		/**
		 * Side panel only: a separator on the inner edge (the side facing the content) resizes the panel. Drag it, or focus it and use ArrowLeft / ArrowRight (16px, 80px with Shift; the arrow moves the edge the way it points, right to left too),
		 * Home / End for `minWidth` / `maxWidth`, and Enter to return to the width the panel mounted with. As a bottom sheet nothing changes: no separator, and the snaps apply.
		 */
		resizable?: boolean;
		/** With `resizable`: the smallest width a resize gives, a CSS length or px (default 120). Measured where the panel is laid out, so `rem` and `%` work. */
		minWidth?: string | number;
		/** With `resizable`: the largest width a resize gives, a CSS length or px. Unset, the parent's width; it never exceeds the parent either way. */
		maxWidth?: string | number;
		/**
		 * With `resizable`: a localStorage key. The width is restored from it after mount and written on every change (`"320"` for a number, otherwise the length). Unavailable storage and the server are ignored.
		 * The restore runs after hydration, so a stored width that differs from `width` moves the edge once on load.
		 */
		persist?: string;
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
		/** Accessible name of the sheet's drag handle button and, with `resizable`, of the side panel's separator (default “Resize panel”). Wins over `labels.resize`. */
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
	const vars = $derived({ '--w': typeof width === 'number' ? `${width}px` : width, '--h': dragH !== undefined ? `${dragH}px` : snapCss(snaps[cur]) });

	// The side panel is the base style; below the breakpoint a media rule turns the same element into a fixed bottom sheet with its handle.
	const rule = $derived.by(() => {
		const n = `[data-sv="${uid}"][data-sv="${uid}"]`;
		// with `resizable` only the side panel shows the separator, which straddles the edge (so the side panel stops clipping); the exact complement of the sheet query.
		// Its border moves to the logical inner edge too, so right to left the separator still sits on it (left to right nothing changes).
		const sel = `${n}[data-side][data-side="${side === 'right' ? 'right' : 'left'}"]`;
		const inner = side === 'right' ? 'border-left:0;border-inline-start' : 'border-right:0;border-inline-end';
		const edge = resizable ? `@media not all and (max-width:${below}){${n}{overflow:visible}${sel}{${inner}:1px solid var(--tr-outline-variant)}${n}>.edge{display:block}}` : '';
		return `${edge}@media (max-width:${below}){${n}{position:fixed;left:0;right:0;bottom:var(--tr-keyboard-inset,0px);z-index:30;width:auto;max-width:none;height:var(--h);max-height:var(--avail);padding:0 env(safe-area-inset-right,0px) 0 env(safe-area-inset-left,0px);border:1px solid var(--tr-outline-variant);border-bottom:0;border-radius:var(--tr-radius-lg) var(--tr-radius-lg) 0 0;box-shadow:var(--tr-elevation-4);transition:height var(--tr-dur-move) var(--tr-ease)}${n}[data-dragging="true"]{transition:none}${n}>.handle{display:block}${n}>.body{padding:0 16px calc(12px + env(safe-area-inset-bottom,0px))}}`;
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

	// ---------- resizing the side panel (#437)
	const initial = untrack(() => width); // what Enter restores: the width at mount, before any persisted one
	/** The px a length gives the side panel where it is laid out: set as the panel's own `width` (CSSOM, CSP-safe) for one synchronous layout, then removed. `max-width: 100%` caps it at the parent. */
	function measure(v: string | number) {
		const s = el!.style;
		s.width = typeof v === 'number' ? `${v}px` : v;
		const w = el!.getBoundingClientRect().width;
		s.removeProperty('width');
		return w;
	}
	/** The separator's geometry: the panel's width, the clamp range in px, and whether the inner edge is the physical right one. Unset while there is nothing to resize. */
	let geo = $state<{ now: number; lo: number; hi: number; right: boolean }>();
	function fit() {
		if (!resizable || !el || isSheet()) return void (geo = undefined);
		const lo = measure(minWidth);
		const hi = Math.max(lo, measure(maxWidth ?? '100%'));
		// the separator is on the inline end of a `left` panel and the inline start of a `right` one: the edge that faces the content in a row flex
		const right = (side === 'left') !== (getComputedStyle(el).direction === 'rtl');
		geo = { now: el.getBoundingClientRect().width, lo, hi, right };
	}
	// re-measure when the panel or its parent changes size (this also covers the switch to and from a sheet) ...
	$effect(() => {
		if (!resizable || !el) return;
		const ro = new ResizeObserver(() => fit());
		ro.observe(el);
		if (el.parentElement) ro.observe(el.parentElement);
		return () => ro.disconnect();
	});
	// ... and once a prop it depends on has reached the DOM
	$effect(() => {
		void [resizable, width, minWidth, maxWidth, side, el];
		untrack(fit);
	});

	function put(px: number) {
		const g = geo!;
		const v = Math.min(Math.floor(g.hi), Math.max(Math.ceil(g.lo), Math.round(px)));
		width = typeof width === 'number' ? v : `${v}px`;
	}
	let resizing = $state(false);
	let stopResize: (() => void) | undefined;
	$effect(() => () => stopResize?.());
	function onedgedown(e: PointerEvent) {
		if (!geo) return;
		const { now, right } = geo;
		stopResize = startDrag(e, {
			target: e.target as Element, cursor: 'col-resize', // the separator has no children; currentTarget can be the delegation root
			move: (_, dx) => put(now + (right ? dx : -dx)),
			end: () => ((stopResize = undefined), (resizing = false))
		});
		resizing = !!stopResize;
	}
	function onedgekey(e: KeyboardEvent) {
		if (!geo) return;
		const step = e.shiftKey ? 80 : 16; // SplitPane's px steps
		const grow = geo.right ? 'ArrowRight' : 'ArrowLeft';
		const shrink = geo.right ? 'ArrowLeft' : 'ArrowRight';
		if (e.key === grow) put(geo.now + step);
		else if (e.key === shrink) put(geo.now - step);
		else if (e.key === 'Home') put(geo.lo);
		else if (e.key === 'End') put(geo.hi);
		else if (e.key === 'Enter') width = initial;
		else return;
		e.preventDefault();
	}

	// restore the persisted width once per key, then write every change; a stored value is only taken if it is a plain length
	const LENGTH = /^[\w.%()+*/ -]+$/;
	let restored: string | undefined;
	$effect(() => {
		const key = resizable ? persist : undefined;
		const now = width;
		if (!key) return void (restored = undefined);
		try {
			if (restored !== key) {
				restored = key;
				const saved = localStorage.getItem(key)?.trim();
				if (saved && LENGTH.test(saved)) {
					const v = /^\d+(\.\d+)?$/.test(saved) ? Number(saved) : saved;
					if (v !== now) return void (width = v);
				}
			}
			localStorage.setItem(key, String(now));
		} catch { /* storage unavailable: the width just isn't remembered */ }
	});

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
	{...rest} bind:this={el} data-sv={uid} class={['tr-responsive-panel', klass]} aria-label={label ?? L.panel} data-side={side} data-snap={cur} data-dragging={dragH !== undefined} data-resizing={resizing || undefined}
	{@attach cssvars(() => vars)} {onkeydown} {@attach track}
>
	<button
		bind:this={grip} type="button" class="handle" aria-label={handleLabel ?? L.resize} aria-expanded={cur > 0} aria-controls="{uid}-body"
		onpointerdown={handle.pointerdown} onclick={() => handle.click(cur, last)} onkeydown={onhandlekey}
	></button>
	<div class="body" id="{uid}-body" {@attach scrollFocus()}>{@render children()}</div>
	{#if resizable}
		<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions: a focusable separator is a widget (the WAI-ARIA window splitter) -->
		<div
			class="edge" role="separator" tabindex="0" aria-orientation="vertical" aria-label={handleLabel ?? L.resize}
			aria-valuenow={geo && Math.round(geo.now)} aria-valuemin={geo && Math.round(geo.lo)} aria-valuemax={geo && Math.round(geo.hi)}
			onpointerdown={onedgedown} onkeydown={onedgekey}
		></div>
	{/if}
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
	/* The resize separator (side panel only: the generated rule shows it). An 8px hit area (24px for a finger) centred on the inner edge (the offsets count from inside the 1px border), absolutely placed so nothing moves. */
	.edge { display: none; position: absolute; top: 0; bottom: 0; z-index: 2; width: 8px; cursor: col-resize; touch-action: none; user-select: none; -webkit-user-select: none; outline: none; }
	.tr-responsive-panel[data-side='left'] > .edge { inset-inline-end: -5px; }
	.tr-responsive-panel[data-side='right'] > .edge { inset-inline-start: -5px; }
	.edge::after { content: ''; position: absolute; top: 0; bottom: 0; left: calc(50% - 1px); width: 2px; background: var(--tr-primary); opacity: 0; transition: opacity var(--tr-dur) var(--tr-ease); pointer-events: none; }
	.edge:hover::after, .edge:focus-visible::after, .tr-responsive-panel[data-resizing] > .edge::after { opacity: 1; }
	.edge:hover::after { transition-delay: 120ms; }
	@media (pointer: coarse) {
		.edge { width: 24px; }
		.tr-responsive-panel[data-side='left'] > .edge { inset-inline-end: -13px; }
		.tr-responsive-panel[data-side='right'] > .edge { inset-inline-start: -13px; }
	}
	.probe { position: absolute; left: 0; bottom: 0; width: 0; height: var(--avail); visibility: hidden; pointer-events: none; }
</style>
