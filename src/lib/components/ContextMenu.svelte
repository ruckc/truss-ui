<script module lang="ts">
	export type ContextMenuLabels = {
		/** Accessible name of the menu. */
		menu: string;
	};
	const DEFAULTS: ContextMenuLabels = { menu: 'Context menu' };

	/** What `onopen` gets: where and how the menu is opening. */
	export type ContextMenuOpenEvent = {
		/** Viewport x (client coordinates) the menu opens at, before it is kept inside the viewport. */
		x: number;
		/** Viewport y (client coordinates) the menu opens at, before it is kept inside the viewport. */
		y: number;
		/** `mouse`: right-click (or the platform's context-menu gesture); `touch`: a long-press; `keyboard`: the ContextMenu key or Shift+F10; `api`: `open(x, y)`. */
		source: 'mouse' | 'touch' | 'keyboard' | 'api';
		/** The element under the pointer, the focused element for the keyboard, or the `target` given to `open()` (else `null`). */
		target: Element | null;
		/** Keyboard only: the focused element's rect (the menu opens 16px inside its top-left corner). */
		rect?: DOMRect;
		/** The DOM event that opened the menu (`MouseEvent`, the long-press's `PointerEvent`, `KeyboardEvent`); unset for `open()`. */
		event?: Event;
	};
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import { cssvars } from '../cssvars.js';
	import type { Snippet } from 'svelte';
	import Menu from './Menu.svelte';
	import { consumeEscape } from '../popover.js';
	import { observeResize } from '../env.js';
	import { MENU_MARGIN, naturalHeight, viewBottom, viewTop, onViewportResize } from '../menu-fit.js';
	import { longPress as pressOn, LONG_PRESS_MS } from '../tip.js';
	import type { MenuEntry } from '../types.js';

	let { items = [], children, label, labels, longPress = false, onopen, onclose }: {
		/** The menu's entries. `onopen` can supply them per opening instead. */
		items?: MenuEntry[];
		/**
		 * The area that opens the menu on right-click, the ContextMenu key and (with `longPress`) a touch long-press. Leave it out when the menu is opened only from code with
		 * `open(x, y, target?)` (a map's own `oncontextmenu`): nothing is rendered in its place and no listeners are attached.
		 */
		children?: Snippet;
		/** Accessible name of the menu (default “Context menu”). Wins over `labels.menu`. */
		label?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<ContextMenuLabels>;
		/**
		 * Open on a touch long-press too (iOS fires no `contextmenu`): `true` holds for the shared long-press time (500ms), a number sets it in ms.
		 * A press that drifts more than 10px is a pan and opens nothing, the click that follows the long-press is swallowed, and the browser's own
		 * long-press menu is suppressed.
		 */
		longPress?: boolean | number;
		/**
		 * Called before the menu opens with where and how it opens. Return the entries for this opening (items that depend on the position: "What's here",
		 * "Directions to here"), or nothing to show `items`. Returning an empty list opens nothing.
		 */
		onopen?: (e: ContextMenuOpenEvent) => MenuEntry[] | void;
		/** Called when the menu closes (an item chosen, Escape, a press outside, a scroll, `close()`). */
		onclose?: () => void;
	} = $props();
	const L = useLabels('ContextMenu', DEFAULTS, () => labels);

	let at = $state<{ x: number; y: number } | null>(null);
	let pos = $state({ left: 0, top: 0 });
	/** #455: the menu's height limit (content box, px) when it is taller than the viewport less a margin at each end. */
	let cap = $state<number>();
	let opened = $state<MenuEntry[] | null>(null);
	let box = $state<HTMLDivElement>();
	let host = $state<HTMLDivElement>();
	const uid = $props.id();
	let opener: HTMLElement | null = null;

	const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';

	function openAt(x: number, y: number, source: ContextMenuOpenEvent['source'], target: Element | null, event?: Event, rect?: DOMRect): boolean {
		const list = onopen?.({ x, y, source, target, rect, event }) ?? items;
		if (!list.length) return false;
		// focus returns where it was, or else to the focusable element that was pressed (a map viewport, a row)
		const active = document.activeElement as HTMLElement | null;
		const pressed = target?.closest<HTMLElement>(FOCUSABLE) ?? null;
		const prior = active && active !== document.body && !box?.contains(active) ? active : null;
		// without a trigger area the `target` given to open() is where focus returns, else wherever it was
		opener = !children && source === 'api' && pressed ? pressed : (prior ?? pressed);
		opened = onopen ? list : null;
		at = { x, y };
		pos = { left: x, top: y };
		return true;
	}
	function onContext(e: MouseEvent) {
		e.preventDefault();
		// a touch long-press is in progress (Android also fires contextmenu for it): the long-press opens the menu, once
		if (longPress && host?.hasAttribute('data-tr-pressing')) return;
		openAt(e.clientX, e.clientY, 'mouse', e.target as Element, e);
	}
	function onKey(e: KeyboardEvent) {
		if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
			e.preventDefault();
			const t = e.target as HTMLElement; // a keydown's target is always an element
			const r = t.getBoundingClientRect();
			openAt(r.left + 16, r.top + 16, 'keyboard', t, e, r);
		}
	}

	/** Opens the menu at a viewport point (client coordinates), e.g. from a map's own long-press or a toolbar button. `target` is passed to `onopen` and is where focus returns when nothing had focus. Returns whether it opened. */
	export function open(x: number, y: number, target?: Element | null): boolean {
		return openAt(x, y, 'api', target ?? null);
	}
	/** Closes the menu and returns focus to the element that had it (or the pressed target; with no `children`, the `target` given to `open()` first). */
	export function close() {
		if (!at) return;
		dismiss();
		opener?.focus();
	}
	function dismiss() {
		at = null;
		opened = null;
		onclose?.();
	}

	$effect(() => {
		if (!longPress || !host) return;
		const ms = typeof longPress === 'number' ? longPress : LONG_PRESS_MS;
		const press = pressOn(host, (e) => openAt(e.clientX, e.clientY, 'touch', e.target as Element, e), () => {}, ms);
		return press.dispose;
	});

	// Keep the menu inside the viewport once measured, and again when its entries change size or the viewport does (an on-screen keyboard).
	// A menu taller than the viewport less a margin at each end fills that height and scrolls inside (#455).
	$effect(() => {
		const p = at, el = box;
		if (!p || !el) return;
		const clamp = (v: number, size: number, view: number) => Math.min(Math.max(4, v), Math.max(4, view - size - 4));
		const fit = () => {
			// the visible viewport: below what iOS pans out of view, above the keyboard
			const w = el.getBoundingClientRect().width, h = naturalHeight(el), vt = viewTop(), vh = viewBottom(), room = vh - vt - 2 * MENU_MARGIN;
			cap = h > room ? Math.max(0, room - (el.offsetHeight - el.clientHeight)) : undefined;
			pos = { left: clamp(p.x, w, innerWidth), top: h > room ? vt + MENU_MARGIN : Math.min(Math.max(vt + 4, p.y), Math.max(vt + 4, vh - h - 4)) };
		};
		fit();
		const stopResize = observeResize(el, fit), stopViewport = onViewportResize(() => fit());
		return () => { stopResize(); stopViewport(); };
	});
</script>

<svelte:window
	onpointerdown={(e) => at && !box?.contains(e.target as Node) && dismiss()}
	onkeydown={(e) => { if (e.key === 'Escape' && at) { consumeEscape(e); close(); } }}
	onblur={() => at && dismiss()}
	onscroll={() => at && dismiss()}
/>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
{#if children}
	<div class="cm" id="{uid}-host" bind:this={host} tabindex="-1" role="presentation" oncontextmenu={onContext} onkeydown={onKey}>{@render children()}</div>
{/if}
{#if at}
	<div class="pop" data-tr-popover data-tr-owner={children ? `${uid}-host` : undefined} data-tr-menu-fit={cap != null || undefined} bind:this={box} {@attach cssvars(() => ({ '--tr-menu-max-h': cap != null ? `${cap}px` : undefined }))} {@attach cssvars(() => ({ 'left': `${pos.left}px` }))} {@attach cssvars(() => ({ 'top': `${pos.top}px` }))}>
		<Menu items={opened ?? items} label={label ?? L.menu} autofocus onclose={close} />
	</div>
{/if}

<style>
	.cm { display: contents; }
	.pop { position: fixed; z-index: 300; width: max-content; max-width: calc(100vw - 8px); background: var(--tr-overlay-bg, var(--tr-surface-container-low)); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-menu, var(--tr-radius-md)); box-shadow: var(--tr-elevation-3); }
</style>
