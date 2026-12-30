<script module lang="ts">
	export type ResponsivePanelLabels = {
		/** Accessible name of the panel (a landmark region). */
		panel: string;
		/** Accessible name of the drag handle: the button shown while the panel is a bottom sheet, and (with `resizable`) the side panel's resize separator. */
		resize: string;
	};
	const DEFAULTS: ResponsivePanelLabels = { panel: 'Panel', resize: 'Resize panel' };
	/** Persist keys of the mounted resizable panels, to warn (in development) when two share one. */
	const persistKeys = new Map<string, number>();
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
	import { DEV } from 'esm-env';
	setPageNav(null); // a Page inside does not inherit the layout's nav line

	let {
		side = 'left',
		width = $bindable(),
		resizable = false,
		minWidth = 120,
		maxWidth,
		reserve = 120,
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
		 * Width of the side panel: any CSS length (`"360px"`, `"25rem"`, `"30%"`) or a number of px; unset (or `undefined`) it is `"360px"`. It never exceeds its parent.
		 * Bindable: with `resizable`, a drag or a key writes it back in whole px, as a number if it was a number and otherwise as a `"NNNpx"` string. `bind:width` is how you follow a resize; there is no separate event.
		 */
		width?: string | number;
		/**
		 * Side panel only: a separator on the inner edge (the side facing the content) resizes the panel. Drag it, or focus it and use ArrowLeft / ArrowRight (16px, 80px with Shift; the arrow moves the edge the way it points, right to left too),
		 * Home / End for the smallest and largest width, and Enter to return to the width the panel mounted with (and forget a persisted one). As a bottom sheet nothing changes: no separator, and the snaps apply.
		 */
		resizable?: boolean;
		/** With `resizable`: the smallest width a resize gives, a CSS length or px (default 120). Measured where the panel is laid out, so `rem` and `%` work. */
		minWidth?: string | number;
		/** With `resizable`: the largest width a resize gives, a CSS length or px. Unset, the room the row leaves (see `reserve`); it never exceeds that either way. */
		maxWidth?: string | number;
		/**
		 * With `resizable`, in a row flex parent: px a resize always leaves for the rest of the row (default 120). The largest width is the parent's content width, minus its gaps, minus the
		 * widths of the other in-flow children that do not grow (`flex-grow: 0`, such as a second panel), minus `reserve`; so two panels never squeeze the content between them away. `minWidth` still wins.
		 */
		reserve?: number;
		/**
		 * With `resizable`: a localStorage key. A width the person chose (at the end of a drag, shortly after the keys; never on mount) is written as `"NNNpx"`, and Enter forgets it. It is restored after mount, clamped to the
		 * current range, in the type `width` has; anything but a positive px length is ignored. Unavailable storage and the server are ignored. The restore runs after hydration, so a stored width moves the edge once on load.
		 * Each panel needs its own key (development builds warn when two mounted panels share one).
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

	/** Whether `below` is a length a media query accepts. */
	const validBelow = $derived(/^(0|\d*\.?\d+(px|r?em|ex|ch|vw|vh|vmin|vmax|[dsl]vw|cm|mm|in|pt|pc|q)|calc\(.*\))$/i.test(below.trim()));

	let el = $state<HTMLElement>();
	let probe = $state<HTMLElement>();
	let grip = $state<HTMLButtonElement>();
	let dragH = $state<number>();
	/** `width`, with `undefined` meaning the default. */
	const w = $derived(width ?? '360px');
	const vars = $derived({ '--w': typeof w === 'number' ? `${w}px` : w, '--h': dragH !== undefined ? `${dragH}px` : snapCss(snaps[cur]) });

	// The side panel is the base style; below the breakpoint a media rule turns the same element into a fixed bottom sheet with its handle.
	const rule = $derived.by(() => {
		const n = `[data-sv="${uid}"][data-sv="${uid}"]`;
		// with `resizable` only the side panel shows the separator, which straddles the edge (so the side panel stops clipping); the exact complement of the sheet query.
		// Its border moves to the logical inner edge too, so right to left the separator still sits on it (left to right nothing changes).
		const sel = `${n}[data-side][data-side="${side === 'right' ? 'right' : 'left'}"]`;
		const inner = side === 'right' ? 'border-left:0;border-inline-start' : 'border-right:0;border-inline-end';
		const atSide = `${n}{overflow:visible}${sel}{${inner}:1px solid var(--tr-outline-variant)}${n}>.edge{display:block}`;
		// a breakpoint that is not a length could never match: then there is no sheet, and the separator is always there
		const edge = resizable ? (validBelow ? `@media not all and (max-width:${below}){${atSide}}` : atSide) : '';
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
	let edgeEl = $state<HTMLElement>();
	/**
	 * The px a length gives the side panel where it is laid out: set as the panel's own inline width (CSSOM, CSP-safe) for one synchronous layout, then the inline width it had
	 * (an app's own, with its priority) is put back. `max-width: 100%` caps the result at the parent.
	 */
	function measure(v: string | number) {
		const s = el!.style;
		const old = s.getPropertyValue('width'), pri = s.getPropertyPriority('width');
		s.setProperty('width', typeof v === 'number' ? `${v}px` : v, 'important');
		const px = el!.getBoundingClientRect().width;
		if (old) s.setProperty('width', old, pri);
		else s.removeProperty('width');
		return px;
	}

	/** The separator's geometry: the panel's width, the range in px, and whether the inner edge is the physical right one. Unset while there is nothing to resize (a sheet). */
	let geo = $state<{ now: number; lo: number; hi: number; right: boolean }>();
	/** In-flow siblings that keep their size: their widths count against the largest width, so a change to one of them re-measures the range. */
	let fixed: Element[] = [];
	/** The range needs measuring again (a prop, the parent or a fixed sibling changed); otherwise a re-fit only measures the current `width`. */
	let dirty = true;
	let sheetMq: MediaQueryList | undefined;
	/** The observers are running (resizable, mounted, in a parent element): only then is there anything to fit. */
	let active = false;

	function range() {
		const node = el!, parent = node.parentElement!;
		const lo = measure(minWidth);
		let hi = measure(maxWidth ?? '100%');
		fixed = [];
		const ps = getComputedStyle(parent);
		if (ps.display.endsWith('flex') && !ps.flexDirection.startsWith('column')) {
			let taken = 0, flow = 0;
			for (const c of parent.children) {
				if (c === node) continue;
				const cs = getComputedStyle(c);
				if (cs.display === 'none' || cs.position === 'absolute' || cs.position === 'fixed') continue;
				flow++;
				if (parseFloat(cs.flexGrow) > 0) continue; // the content that gives way
				fixed.push(c);
				taken += c.getBoundingClientRect().width;
			}
			const content = parent.clientWidth - parseFloat(ps.paddingLeft) - parseFloat(ps.paddingRight) - flow * (parseFloat(ps.columnGap) || 0);
			if (flow) hi = Math.min(hi, content - taken - reserve);
		}
		// the separator is on the inline end of a `left` panel and the inline start of a `right` one: the edge that faces the content in a row flex
		const right = (side === 'left') !== (getComputedStyle(node).direction === 'rtl');
		return { lo, hi: Math.max(lo, hi), right };
	}

	/** Re-fit at most once a frame. */
	let frame = 0;
	const schedule = () => void (frame ||= requestAnimationFrame(() => ((frame = 0), fit())));
	function fit() {
		if (!active || resizing) return; // the range is fixed for the length of a drag; its end re-fits
		if (sheetMq?.matches) return leaveSide();
		if (dirty || !geo) {
			dirty = false;
			geo = { ...range(), now: measure(w) };
			restore();
			// the parent (or a fixed sibling) grew into the panel: keep the bound and the stored width in range
			if (geo.now > geo.hi + 0.5) {
				put(geo.hi);
				if (stored) save(true);
			}
		} else {
			// from the width as it is now, never from the observer's report: that describes an earlier layout, and a key step may have come in since (#437 flake)
			geo = { ...geo, now: measure(w) };
		}
	}
	/** The panel became a sheet: end a drag, drop the separator, and give its focus to the sheet's handle. */
	function leaveSide() {
		stopResize?.();
		end();
		dirty = true;
		geo = undefined;
		if (document.activeElement === edgeEl) grip?.focus();
	}
	// the separator that a switch to a sheet hides loses its focus (without a new target): the sheet's handle takes it
	function onedgeblur(e: FocusEvent) {
		if (!e.relatedTarget && sheetMq?.matches) grip?.focus();
	}

	$effect(() => {
		const node = el, parent = node?.parentElement;
		if (!resizable || !node || !parent) return;
		active = true;
		const ro = new ResizeObserver((entries) => {
			for (const e of entries) if (e.target === parent || fixed.includes(e.target)) dirty = true;
			if (!resizing) schedule();
		});
		const watch = () => { for (const t of [node, parent, ...parent.children]) ro.observe(t); };
		watch();
		// a panel or other content added to the row changes the range
		const mo = new MutationObserver(() => ((dirty = true), watch(), schedule()));
		mo.observe(parent, { childList: true });
		const mq = validBelow ? matchMedia(`(max-width:${below})`) : undefined;
		sheetMq = mq;
		const onmq = () => ((dirty = true), mq!.matches ? leaveSide() : schedule());
		mq?.addEventListener('change', onmq);
		return () => {
			active = false;
			ro.disconnect();
			mo.disconnect();
			mq?.removeEventListener('change', onmq);
			cancelAnimationFrame(frame);
			frame = 0;
			dirty = true;
			geo = undefined;
		};
	});
	// a prop the range depends on changed
	$effect(() => {
		void [minWidth, maxWidth, reserve, side];
		dirty = true;
		untrack(schedule);
	});

	/** Clamp to the range and write `width` back in the type it has. */
	function put(px: number) {
		const g = geo;
		if (!g) return;
		const v = Math.min(Math.floor(g.hi), Math.max(Math.ceil(g.lo), Math.round(px)));
		geo = { ...g, now: v };
		width = typeof width === 'number' ? v : `${v}px`;
	}

	// ---- persist: read once per key after the first measure, written only after a person's resize
	/** The key's stored width was taken (so a clamp after a parent shrink writes it back). */
	let stored = false;
	let restoredKey: string | undefined;
	function restore() {
		const key = resizable ? persist : undefined;
		if (!key || key === restoredKey) return;
		restoredKey = key;
		stored = false;
		let saved: string | null = null;
		try { saved = localStorage.getItem(key); } catch { /* storage unavailable */ }
		const m = /^\s*(\d+(?:\.\d+)?)px\s*$/.exec(saved ?? '');
		if (!m || !(Number(m[1]) > 0)) return; // only what this component writes: a positive px length
		stored = true;
		put(Number(m[1]));
	}
	let saveTimer: ReturnType<typeof setTimeout> | undefined;
	let pending: (() => void) | undefined;
	/** Write the pending width now. */
	function flush() {
		clearTimeout(saveTimer);
		const f = pending;
		pending = undefined;
		f?.();
	}
	/** Store the width: at once (a drag's end), or once the keys have been quiet for a moment. */
	function save(now = false) {
		const key = resizable ? persist : undefined;
		if (!key || !geo) return;
		const px = Math.round(geo.now);
		stored = true;
		pending = () => { try { localStorage.setItem(key, `${px}px`); } catch { /* storage unavailable */ } };
		clearTimeout(saveTimer);
		if (now) flush();
		else saveTimer = setTimeout(flush, 300);
	}
	// a pending write is not lost when the panel goes away
	$effect(() => flush);
	// two mounted panels on one key overwrite each other's width
	$effect(() => {
		const key = resizable ? persist : undefined;
		if (!key) return;
		const n = (persistKeys.get(key) ?? 0) + 1;
		persistKeys.set(key, n);
		if (DEV && n > 1) console.warn(`ResponsivePanel: ${n} mounted panels share the persist key "${key}"; each overwrites the other's width. Give each its own key.`);
		return () => {
			const left = persistKeys.get(key)! - 1;
			if (left) persistKeys.set(key, left);
			else persistKeys.delete(key);
		};
	});

	// ---- the separator's pointer and keys
	let resizing = $state(false);
	let moved = false;
	let stopResize: (() => void) | undefined;
	function end() {
		stopResize = undefined;
		if (!resizing) return;
		resizing = false;
		if (moved) save(true);
	}
	$effect(() => () => stopResize?.());
	function onedgedown(e: PointerEvent) {
		const g = geo;
		if (!g) return;
		moved = false;
		stopResize = startDrag(e, {
			target: edgeEl, cursor: 'col-resize',
			move: (_, dx) => ((moved = true), put(g.now + (g.right ? dx : -dx))),
			end: () => (end(), schedule())
		});
		resizing = !!stopResize;
	}
	function onedgekey(e: KeyboardEvent) {
		const g = geo;
		if (!g) return;
		const step = e.shiftKey ? 80 : 16; // SplitPane's px steps
		const grow = g.right ? 'ArrowRight' : 'ArrowLeft';
		const shrink = g.right ? 'ArrowLeft' : 'ArrowRight';
		if (e.key === grow) put(g.now + step);
		else if (e.key === shrink) put(g.now - step);
		else if (e.key === 'Home') put(g.lo);
		else if (e.key === 'End') put(g.hi);
		else if (e.key === 'Enter') {
			// back to the mount width, and the stored one is forgotten
			width = initial;
			geo = { ...g, now: measure(initial ?? '360px') };
			clearTimeout(saveTimer);
			pending = undefined;
			stored = false;
			try { if (persist) localStorage.removeItem(persist); } catch { /* storage unavailable */ }
		} else return;
		if (e.key !== 'Enter') save();
		e.preventDefault();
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
			bind:this={edgeEl} class="edge" role="separator" tabindex={geo ? 0 : undefined} aria-orientation="vertical" aria-label={handleLabel ?? L.resize}
			aria-valuenow={geo && Math.round(geo.now)} aria-valuemin={geo && Math.round(geo.lo)} aria-valuemax={geo && Math.round(geo.hi)}
			onpointerdown={onedgedown} onkeydown={onedgekey} onblur={onedgeblur}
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
	/*
	 * The resize separator (side panel only: the generated rule shows it). An 8px hit area (24px for a finger) that starts on the 1px inner border and reaches outward, so it never covers the
	 * body's own scrollbar; absolutely placed (the offsets count from inside the border), so nothing moves. The accent line sits on the border.
	 */
	.edge { display: none; position: absolute; top: 0; bottom: 0; z-index: 2; width: 8px; cursor: col-resize; touch-action: none; user-select: none; -webkit-user-select: none; outline: none; }
	.tr-responsive-panel[data-side='left'] > .edge { inset-inline-end: -8px; }
	.tr-responsive-panel[data-side='right'] > .edge { inset-inline-start: -8px; }
	.edge::after { content: ''; position: absolute; top: 0; bottom: 0; width: 2px; background: var(--tr-primary); opacity: 0; transition: opacity var(--tr-dur) var(--tr-ease); pointer-events: none; }
	.tr-responsive-panel[data-side='left'] > .edge::after { inset-inline-start: 0; }
	.tr-responsive-panel[data-side='right'] > .edge::after { inset-inline-end: 0; }
	.edge:hover::after, .edge:focus-visible::after, .tr-responsive-panel[data-resizing] > .edge::after { opacity: 1; }
	.edge:hover::after { transition-delay: 120ms; }
	@media (pointer: coarse) {
		.edge { width: 24px; }
		.tr-responsive-panel[data-side='left'] > .edge { inset-inline-end: -24px; }
		.tr-responsive-panel[data-side='right'] > .edge { inset-inline-start: -24px; }
	}
	.probe { position: absolute; left: 0; bottom: 0; width: 0; height: var(--avail); visibility: hidden; pointer-events: none; }
</style>
