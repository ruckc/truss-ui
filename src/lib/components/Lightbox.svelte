<script lang="ts" module>
	export interface LightboxItem {
		/** The full-size image URL. */
		src: string;
		/** The image's text alternative. Falls back to the caption. Pass `""` only for a purely decorative picture. */
		alt?: string;
		/** Shown under the picture and announced when it changes. */
		caption?: string;
		/** A stable identity, unique in the list (a database id, say). A Gallery keys its thumbnails by it, so removing one picture leaves the others' elements (and loaded images) alone. `1` and `'1'` are different ids. Without ids, or if any two are equal, thumbnails are keyed by position. */
		id?: string | number;
	}

	export type LightboxLabels = {
		/** Accessible name of the dialog. */
		viewer: string;
		/** Accessible name of the previous button. */
		previous: string;
		/** Accessible name of the next button. */
		next: string;
		/** Accessible name of the close button. */
		close: string;
		/** Accessible name of the zoom-out button. */
		zoomOut: string;
		/** Accessible name of the zoom-in button. */
		zoomIn: string;
		/** Screen-reader announcement of the picture shown: its 1-based position, the total and its caption (if any). */
		status: (n: number, total: number, caption?: string) => string;
	};
	const DEFAULTS: LightboxLabels = {
		viewer: 'Image viewer',
		previous: 'Previous image',
		next: 'Next image',
		close: 'Close viewer',
		zoomOut: 'Zoom out',
		zoomIn: 'Zoom in',
		status: (n, total, caption) => `Image ${n} of ${total}${caption ? `: ${caption}` : ''}`
	};
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import { cssvars } from '../cssvars.js';
	import type { HTMLDialogAttributes } from 'svelte/elements';
	import { tick, untrack, type Snippet } from 'svelte';
	import Button from './Button.svelte';
	import { startDrag } from '../drag.js';
	import { consumeEscape } from '../popover.js';
	import { openModal, closeModal } from '../env.js';
	import { HOME, clampView, stepIndex, swipeIntent, pinchScale, zoomAt, type View } from '../media.js';

	/**
	 * A full-screen picture viewer on a native modal `<dialog>`: the page behind is inert, focus stays inside and returns to whatever opened it,
	 * and Escape (or the close button, or a swipe down) closes it. `onclose` runs once per close, whichever way it happened, after the dialog has closed. Arrow keys, a swipe or the buttons move between pictures; the mouse wheel,
	 * a pinch, double-click, the zoom buttons and `+`, `-` and `0` zoom, and a zoomed picture is dragged or moved with the arrow keys.
	 * The picture, its position and the caption are announced as it changes. Nothing is rendered or loaded while it is closed.
	 * `actions` puts your own controls for the shown picture (a delete button, a ⋯ menu) in the top bar; the viewer's keys leave them alone. When `items` shrinks
	 * while it is open (a picture was deleted) the index is clamped and the new position announced, focus stays in the viewer, and it closes once no picture is left.
	 */
	let {
		items,
		open = $bindable(false),
		index = $bindable(0),
		loop = false,
		zoomable = true,
		maxZoom = 4,
		label,
		prevLabel,
		nextLabel,
		closeLabel,
		labels,
		onclose,
		onchange,
		actions,
		class: klass = '',
		...rest
	}: {
		/** The pictures. One picture hides the counter and the previous and next buttons. */
		items: LightboxItem[];
		/** Whether the viewer is open. Bindable. */
		open?: boolean;
		/** The shown picture (0-based). Bindable; follows arrow keys, swipes and the buttons. */
		index?: number;
		/** Wrap around from the last picture to the first and back. */
		loop?: boolean;
		/** Allow zooming and panning. Off hides the zoom buttons and ignores the wheel, pinch and double-click. */
		zoomable?: boolean;
		/** The largest zoom, as a multiple of the fitted size. */
		maxZoom?: number;
		/** Accessible name of the dialog (default “Image viewer”). Wins over `labels.viewer`. */
		label?: string;
		/** Accessible name of the previous button (default “Previous image”). Wins over `labels.previous`. */
		prevLabel?: string;
		/** Accessible name of the next button (default “Next image”). Wins over `labels.next`. */
		nextLabel?: string;
		/** Accessible name of the close button (default “Close viewer”). Wins over `labels.close`. */
		closeLabel?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<LightboxLabels>;
		/** Called after the viewer has closed (Escape, the close button, a swipe down or the owner setting `open = false`). */
		onclose?: () => void;
		/** Called with the new index when the user moves to another picture. */
		onchange?: (index: number) => void;
		/**
		 * Your controls for the shown picture, rendered in the top bar before the zoom and close buttons: an icon-only `Button` (delete), a `MenuButton` with `icon="more"`, say.
		 * Use `variant="minimal"` and `size="sm"` to match the bar. Tab reaches them. On a plain button or link among them the left and right arrows, Home and End still page
		 * (handy after a delete); the other viewer keys (`+`, `-`, `0`, up and down) do nothing there, and no viewer key works in a text field, in a control with its own
		 * keyboard role, or in a menu one opened. Escape in an open menu closes only the menu.
		 */
		actions?: Snippet<[item: LightboxItem, index: number]>;
		class?: string;
	} & Omit<HTMLDialogAttributes, 'open' | 'children' | 'onclose' | 'onchange' | 'role'> = $props();

	const L = useLabels('Lightbox', DEFAULTS, () => labels);
	let el: HTMLDialogElement;
	let stage = $state<HTMLElement>();
	/** The actions' box, while the viewer shows one (looked up: it comes and goes with the picture and with `actions`). */
	const actsEl = () => el.querySelector<HTMLElement>(':scope > .bar > .acts');
	let view = $state<View>(HOME);
	let swipe = $state({ x: 0, y: 0 });
	let opener: Element | null = null;

	const count = $derived(items.length);
	const at = $derived(stepIndex(index, 0, count, false));
	const item = $derived(items[at]);
	const many = $derived(count > 1);
	const alt = $derived(item?.alt ?? item?.caption ?? '');
	const status = $derived(L.status(at + 1, count, items[at]?.caption));
	const zoomed = $derived(view.scale > 1);
	const size = () => [stage!.clientWidth, stage!.clientHeight] as const;

	// open and close the native dialog; remember what had focus so it can be restored
	$effect(() => {
		if (open && !el.open) {
			opener = document.activeElement;
			openModal(el);
			// the dialog focuses its first control: keep that off the actions, whose keys are their own, so the arrow keys page from the start
			const box = actsEl();
			if (box?.contains(document.activeElement)) [...el.querySelectorAll<HTMLElement>(':scope > .bar button:not([disabled])')].find((b) => !box.contains(b))!.focus();
		} else if (!open && el.open) closeModal(el);
	});
	// Every way of closing (Escape, the close button, a swipe down, the owner setting `open = false`) ends in the dialog's one `close` event, so
	// `onclose` runs exactly once per close, from here. It is asynchronous: the dialog is already hidden when it arrives.
	function closed() {
		// the close event of a dialog that was open when the viewer was unmounted arrives after `bind:this` let go of it
		if (!el) return;
		if (el.open) {
			// a close that was queued before the viewer was reopened: it did happen (so `onclose` runs), but the viewer is open again and stays so
			onclose?.();
			return;
		}
		const o = opener;
		opener = null;
		open = false;
		view = HOME;
		// the list may have shrunk as it closed (the owner deleted a picture and closed at once): leave a bound index in range
		clampIndex();
		onclose?.();
		if (o instanceof HTMLElement && o.isConnected) o.focus();
	}

	// The pictures can change while the viewer is open (one was deleted from `actions`): a bound index past the end is pulled back to
	// the last picture, focus that was on a control that went away moves to the bar, and the viewer closes once the last picture is gone.
	// The status line announces the new position by itself, as the total changed.
	let seen = -1;
	$effect(() => {
		const n = count;
		const shown = open;
		index;
		untrack(() => {
			if (!shown) {
				seen = -1;
				return;
			}
			if (n === 0) {
				// an empty list that the viewer was opened on stays open (the owner closes it); one that just lost its last picture closes
				if (seen > 0) open = false;
				seen = n;
				return;
			}
			clampIndex();
			if (n < seen) tick().then(refocus);
			seen = n;
		});
	});
	/** Pulls a bound index that is out of range back to the picture shown, and reports the move. */
	function clampIndex() {
		// (Object.is: a NaN index must not loop)
		if (Object.is(index, at)) return;
		index = at;
		onchange?.(at);
	}
	/** After pictures were removed: focus that fell out of the viewer goes to its first action, else to the close button. */
	function refocus() {
		// (the viewer may have been unmounted in the meantime)
		if (!el || el.contains(document.activeElement)) return;
		const first = actsEl()?.querySelector<HTMLElement>('button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])');
		(first ?? el.querySelector<HTMLElement>(':scope > .bar [data-close]'))?.focus();
	}

	// a new picture starts unzoomed (also one that took the place of a deleted one)
	$effect(() => {
		at;
		item?.src;
		open;
		view = HOME;
		swipe = { x: 0, y: 0 };
	});

	function go(step: number) {
		const next = stepIndex(at, step, count, loop);
		if (next === at) return;
		index = next;
		onchange?.(next);
	}
	function goTo(i: number) {
		if (i === at) return;
		index = i;
		onchange?.(i);
	}
	function zoomTo(scale: number, px = 0, py = 0) {
		if (!zoomable) return;
		const [w, h] = size();
		view = zoomAt(view, scale, px, py, w, h, maxZoom);
	}
	function pan(dx: number, dy: number) {
		const [w, h] = size();
		view = clampView({ ...view, x: view.x + dx, y: view.y + dy }, w, h, maxZoom);
	}
	/** Pointer position measured from the stage centre. */
	function local(x: number, y: number) {
		const r = stage!.getBoundingClientRect();
		return [x - (r.left + r.width / 2), y - (r.top + r.height / 2)] as const;
	}

	const PAGING = new Set(['ArrowLeft', 'ArrowRight', 'Home', 'End']);
	/** A button or link of no particular role, not in a popover and not holding one open: arrows mean nothing to it. */
	const plainControl = (t: Element) => t.matches('button:not([role]):not([aria-expanded="true"]), a[href]:not([role])') && !t.closest('[data-tr-popover]');
	function key(e: KeyboardEvent) {
		const t = e.target as Element;
		// Keys typed in an action, or in a menu it opened (which sits inside it), are the action's: an Escape in an open menu closes only the menu.
		// A plain button or link there has no use for the paging keys, so those still page (after a delete, say); everything else is left alone.
		if (actsEl()?.contains(t) && (e.key === 'Escape' ? t.closest('[data-tr-popover]') : !(PAGING.has(e.key) && plainControl(t)))) return;
		if (e.key === 'Escape') {
			// the native close does the work; mark the key as used so a Drawer or Shell sheet underneath stays open
			consumeEscape(e, true);
			return;
		}
		if (e.ctrlKey || e.metaKey || e.altKey) return;
		const step = 48;
		if (e.key === '+' || e.key === '=') zoomTo(view.scale * 1.5);
		else if (e.key === '-' || e.key === '_') zoomTo(view.scale / 1.5);
		else if (e.key === '0') zoomTo(1);
		else if (e.key === 'Home' && many) goTo(0);
		else if (e.key === 'End' && many) goTo(count - 1);
		else if (e.key === 'ArrowLeft') zoomed ? pan(step, 0) : go(-1);
		else if (e.key === 'ArrowRight') zoomed ? pan(-step, 0) : go(1);
		else if (e.key === 'ArrowUp' && zoomed) pan(0, step);
		else if (e.key === 'ArrowDown' && zoomed) pan(0, -step);
		else return;
		e.preventDefault();
	}

	// ── pointer: one finger swipes (or pans a zoomed picture), two fingers pinch
	const pts = new Map<number, { x: number; y: number }>();
	let pinch: { d0: number; s0: number } | undefined;
	let last: { dx: number; dy: number } | undefined;
	let base: View | undefined;
	let moved = false;
	const stops = new Set<() => void>();

	function distance() {
		const [a, b] = [...pts.values()];
		return Math.hypot(a.x - b.x, a.y - b.y);
	}
	function down(e: PointerEvent) {
		if (e.button !== 0) return;
		pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
		if (pts.size === 2 && zoomable) {
			pinch = { d0: distance(), s0: view.scale };
			swipe = { x: 0, y: 0 };
		}
		if (pts.size === 1) {
			moved = false;
			last = undefined;
			base = view;
		}
		const id = e.pointerId;
		const stop = startDrag(e, {
			target: stage,
			threshold: 4,
			move: (ev, dx, dy) => {
				moved = true;
				pts.set(id, { x: ev.clientX, y: ev.clientY });
				if (pts.size >= 2) {
					if (!pinch) return;
					const [a, b] = [...pts.values()];
					const [mx, my] = local((a.x + b.x) / 2, (a.y + b.y) / 2);
					zoomTo(pinchScale(pinch.s0, pinch.d0, distance()), mx, my);
					return;
				}
				last = { dx, dy };
				if (zoomed) {
					const [w, h] = size();
					view = clampView({ ...base!, x: base!.x + dx, y: base!.y + dy }, w, h, maxZoom);
				} else swipe = { x: dx, y: Math.abs(dy) > Math.abs(dx) ? Math.max(0, dy) : 0 };
			},
			end: (_ev, cancelled) => {
				stops.delete(stop!);
				const single = pts.size === 1;
				pts.delete(id);
				if (!pts.size) pinch = undefined;
				swipe = { x: 0, y: 0 };
				if (cancelled || !single || zoomed || !last) return;
				const intent = swipeIntent(last.dx, last.dy);
				if (intent === 'close') open = false;
				else if (intent) go(intent === 'next' ? 1 : -1);
			}
		});
		stops.add(stop!);
	}
	$effect(() => () => { for (const s of stops) s(); stops.clear(); pts.clear(); });

	// the wheel zooms about the pointer; the listener is not passive so the page behind does not scroll
	$effect(() => {
		const s = stage;
		if (!s || !zoomable) return;
		const wheel = (e: WheelEvent) => {
			e.preventDefault();
			const [px, py] = local(e.clientX, e.clientY);
			zoomTo(view.scale * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002)), px, py);
		};
		s.addEventListener('wheel', wheel, { passive: false });
		return () => s.removeEventListener('wheel', wheel);
	});

	function dbl(e: MouseEvent) {
		if (zoomed) zoomTo(1);
		else {
			const [px, py] = local(e.clientX, e.clientY);
			zoomTo(2, px, py);
		}
	}
	function backdrop(e: MouseEvent) {
		if (e.target === stage && !moved) open = false;
	}
</script>

<dialog
	bind:this={el}
	class={['tr-lightbox', klass]}
	{...rest}
	aria-label={label ?? L.viewer}
	onclose={closed}
	onkeydown={key}
>
	{#if open && item}
		<div class="bar">
			{#if many}<span class="count" aria-hidden="true">{at + 1} / {count}</span>{/if}
			<span class="grow"></span>
			{#if actions}<div class="acts">{@render actions(item, at)}</div>{/if}
			{#if zoomable}
				<Button variant="minimal" intent="neutral" size="sm" icon="zoom-out" aria-label={L.zoomOut} disabled={!zoomed} onclick={() => zoomTo(view.scale / 1.5)} />
				<Button variant="minimal" intent="neutral" size="sm" icon="zoom-in" aria-label={L.zoomIn} disabled={view.scale >= maxZoom} onclick={() => zoomTo(view.scale * 1.5)} />
			{/if}
			<Button variant="minimal" intent="neutral" size="sm" icon="cross" aria-label={closeLabel ?? L.close} data-close onclick={() => (open = false)} />
		</div>
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
		<div class="stage" bind:this={stage} data-zoomed={zoomed} data-swiping={swipe.x !== 0 || swipe.y !== 0} onpointerdown={down} ondblclick={zoomable ? dbl : undefined} onclick={backdrop}>
			<img
				class="pic" src={item.src} {alt} draggable="false"
			 {@attach cssvars(() => ({ 'transform': `translate(${view.x + swipe.x}px, ${view.y + swipe.y}px) scale(${view.scale})` }))}
			/>
		</div>
		{#if many}
			<div class="nav prev"><Button variant="tonal" size="sm" icon="chevron-left" aria-label={prevLabel ?? L.previous} disabled={!loop && at === 0} onclick={() => go(-1)} /></div>
			<div class="nav next"><Button variant="tonal" size="sm" icon="chevron-right" aria-label={nextLabel ?? L.next} disabled={!loop && at === count - 1} onclick={() => go(1)} /></div>
		{/if}
		<p class="cap" data-empty={!item.caption}>{item.caption ?? ''}</p>
		<span class="tr-visually-hidden" role="status">{status}</span>
	{/if}
</dialog>

<style>
	.tr-lightbox {
		position: fixed; inset: 0; width: 100vw; max-width: none; height: 100vh; max-height: none; margin: 0; padding: 0; border: 0;
		background: color-mix(in srgb, var(--tr-surface) 94%, transparent); color: var(--tr-on-surface);
		overflow: hidden;
	}
	.tr-lightbox[open] { display: grid; grid-template-rows: auto minmax(0, 1fr) auto; animation: fade var(--tr-dur) var(--tr-ease); }
	.tr-lightbox::backdrop { background: var(--tr-scrim); }
	.bar { display: flex; align-items: center; gap: var(--tr-space-1); padding: var(--tr-space-2) var(--tr-space-3); }
	.grow { flex: 1; }
	.acts { display: flex; align-items: center; gap: var(--tr-space-1); min-width: 0; }
	.count { font: 600 var(--tr-text-sm) var(--tr-font-sans); font-variant-numeric: tabular-nums; color: var(--tr-on-surface-variant); }
	.stage { position: relative; display: grid; place-items: center; min-height: 0; overflow: hidden; touch-action: none; user-select: none; cursor: zoom-in; }
	.stage[data-zoomed='true'] { cursor: grab; }
	.pic { max-width: 100%; max-height: 100%; display: block; object-fit: contain; will-change: transform; }
	.stage:not([data-swiping='true']) .pic { transition: transform var(--tr-dur-move-fast) var(--tr-ease); }
	.nav { position: absolute; top: 50%; transform: translateY(-50%); z-index: 1; }
	.prev { inset-inline-start: var(--tr-space-3); }
	.next { inset-inline-end: var(--tr-space-3); }
	.cap { margin: 0; padding: var(--tr-space-3) var(--tr-space-5); min-height: 1.5em; text-align: center; font: 400 var(--tr-text-md, 14px) var(--tr-font-sans); }
	.cap[data-empty='true'] { padding-block: var(--tr-space-2); }
	@keyframes fade { from { opacity: 0; } }
</style>
