import { tick } from 'svelte';
import type { Attachment } from 'svelte/attachments';
import { isInside, consumeEscape, escapeConsumed, afterEscape } from './popover.js';
import { showTopLayer } from './env.js';
import { hideTips } from './tipguard.js';

/** Delays of a hover peek, in ms: `open` after the pointer enters the rail (default 150), `close` after it leaves the overlay (default 300). */
export type PeekDelays = { open?: number; close?: number };

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const INTERACTIVE = `${FOCUSABLE}, label, summary, [role="button"], [role="link"], [contenteditable="true"]`;

const focusables = (root: Element) => [...root.querySelectorAll<HTMLElement>(FOCUSABLE)];

/** Whether `el` is rendered (not `display: none`, `visibility: hidden` or zero-sized). */
const rendered = (el: HTMLElement) => el.getClientRects().length > 0 && (typeof el.checkVisibility !== 'function' || el.checkVisibility({ visibilityProperty: true }));

/** Whether `el` (inside `root`) can take focus now: tabbable, rendered, not disabled, and not inert below `root` (which may itself be inert while the peek is open). */
function canFocus(el: HTMLElement, root: Element): boolean {
	if (!el.matches(FOCUSABLE) || (el as HTMLButtonElement).disabled || !rendered(el)) return false;
	const inert = el.closest('[inert]');
	return !inert || !root.contains(inert) || inert === root;
}

/**
 * The element in `to` that stands for `el` (inside `from`): the same `href`, else the same `data-peek-id`, else the one at the same position among
 * the focusable elements (or the first). Only an element that can take focus is returned: a match that is not rendered (a row action hidden in the
 * rail) gives way to its row's link or button, then the next match, then the first focusable element of `to`.
 */
function counterpart(el: Element, from: Element, to: Element): HTMLElement | undefined {
	const href = el.closest('a[href]')?.getAttribute('href');
	const key = el.closest('[data-peek-id]')?.getAttribute('data-peek-id');
	const all = focusables(to);
	const ok = all.filter((x) => canFocus(x, to));
	const order = [href != null && all.find((x) => x.getAttribute('href') === href), key != null && all.find((x) => x.getAttribute('data-peek-id') === key), all[Math.max(0, focusables(from).indexOf(el as HTMLElement))]].filter(Boolean) as HTMLElement[];
	const best = order[0];
	if (!best || ok.includes(best)) return best || ok[0];
	const row = best.closest('[data-peek-id], li, .tr-sidebar-row');
	const inRow = row ? ok.filter((x) => row.contains(x)) : [];
	return inRow.find((x) => x.matches('a[href]')) || inRow[0] || order.find((x) => ok.includes(x)) || ok[0];
}

/** The scrolling elements of a rail or overlay copy: the root itself, then each element marked `data-peek-scroll`, in document order. */
const scrollers = (root: Element) => [root, ...root.querySelectorAll('[data-peek-scroll]')];

/** Copies `from`'s scroll offsets onto `to`, pairing their scrolling elements by position. */
function syncScroll(from: Element, to: Element) {
	const a = scrollers(from), b = scrollers(to);
	for (let i = 0; i < Math.min(a.length, b.length); i++) b[i].scrollTop = a[i].scrollTop;
}

/**
 * @internal The behaviour behind `peekOnHover` (Shell and Sidebar): a collapsed rail that shows its expanded content as an overlay above the page,
 * without changing the rail's width. Attach `rail` to the rail and `overlay` to the overlay (rendered while `open`, inside the component so its
 * scoped styles apply); the overlay is shown in the top layer, placed over the rail at the rail's top, height and inline-start edge.
 *
 * It opens on hover (after `delays.open`), on keyboard focus entering the rail (at once, focus moves to the matching overlay item), and on a click or tap
 * on the rail's background (not on a rail item, which keeps working as usual). It closes when the pointer leaves the overlay (after `delays.close`),
 * focus leaves it, Escape (focus returns to the matching rail item), a press outside, or a link or plain button activated inside it.
 * Escape is left to any layer open inside the overlay first (see `afterEscape`). An HTML5 drag started in the overlay closes it at once, and
 * hovering does not reopen it until the pointer has really moved off the rail.
 *
 * Scroll: the overlay opens at the rail's scroll offsets, so its rows sit over the rail's. The scrolling elements are the root and every
 * element marked `data-peek-scroll`, paired between the two copies in document order. While open the rail (inert, covered) is left alone; on
 * close the overlay's offsets are copied back, so the rail shows where the user scrolled to.
 */
export class Peek {
	/** The overlay is shown. Client-only: always false on the server. */
	open = $state(false);
	/** Where the overlay goes, in viewport px. */
	box = $state({ top: 0, start: 0, height: 0, rtl: false });

	#enabled: () => boolean;
	#delays: () => PeekDelays | undefined;
	#rail: HTMLElement | undefined;
	#overlay: HTMLElement | undefined;
	#timer: ReturnType<typeof setTimeout> | undefined;
	/** The rail element that had keyboard focus when the peek opened: its counterpart gets focus. */
	#from: Element | undefined;
	/** Restoring focus to the rail: that focus must not reopen the peek. */
	#quiet = false;
	/** The peek just closed under the pointer: hovering does not reopen it until the pointer has left the rail. */
	#blocked = false;
	#inOverlay = false;
	#unblock = (e: PointerEvent) => {
		if (this.#rail!.contains(e.target as Node)) return;
		this.#blocked = false;
		removeEventListener('pointermove', this.#unblock, true);
	};

	constructor(enabled: () => boolean, delays: () => PeekDelays | undefined) {
		this.#enabled = enabled;
		this.#delays = delays;
	}

	#clear() {
		clearTimeout(this.#timer);
		this.#timer = undefined;
	}

	#place() {
		const r = this.#rail!.getBoundingClientRect();
		const rtl = getComputedStyle(this.#rail!).direction === 'rtl';
		this.box = { top: r.top, height: r.height, rtl, start: rtl ? document.documentElement.clientWidth - r.right : r.left };
	}

	/** Callers check `enabled`; a pending open delay is cancelled by `close()`, which the component calls once the peek is no longer possible. */
	show(from?: Element) {
		this.#clear();
		this.#from = from;
		this.#place();
		this.open = true;
	}

	/** Close; `restore` moves focus from the overlay back to the matching rail item (when the overlay holds focus). */
	async close(restore = false) {
		this.#clear();
		if (!this.open) return;
		const active = document.activeElement!;
		const target = restore && this.#overlay!.contains(active) ? counterpart(active, this.#overlay!, this.#rail!) : undefined;
		if (this.#inOverlay) this.#block();
		this.#inOverlay = false;
		// the rail follows where the overlay was scrolled to (the overlay is already gone when the peek stopped being possible)
		if (this.#overlay) syncScroll(this.#overlay, this.#rail!);
		this.open = false;
		if (!target) return;
		await tick();
		this.#quiet = true;
		target.focus();
		this.#quiet = false;
	}

	/** The rail just changed under the pointer (it was collapsed): hovering does not open the peek until the pointer has left the rail. Does nothing when the pointer is elsewhere. */
	hold() {
		if (!this.#rail?.matches(':hover')) return;
		this.#clear();
		this.#block();
	}

	/** Hovering the rail does not open the peek until a real pointer move lands outside the rail. */
	#block() {
		this.#blocked = true;
		addEventListener('pointermove', this.#unblock, true);
	}

	#later(ms: number, fn: () => void) {
		this.#clear();
		this.#timer = setTimeout(fn, ms);
	}

	/** On the rail (the region that keeps its collapsed width). */
	rail: Attachment<HTMLElement> = (el) => {
		this.#rail = el;
		const enter = (e: PointerEvent) => {
			if (e.pointerType === 'touch' || this.open || this.#blocked || !this.#enabled()) return;
			this.#later(this.#delays()?.open ?? 150, () => this.show());
		};
		const leave = (e: PointerEvent) => {
			if (e.pointerType !== 'touch' && !this.open) this.#clear();
		};
		const focusin = (e: FocusEvent) => {
			if (this.#quiet || this.open || !this.#enabled() || el.contains(e.relatedTarget as Node)) return;
			const t = e.target as HTMLElement;
			if (t.matches(':focus-visible')) this.show(t);
		};
		// a click or tap on the rail's background opens it; a rail item keeps its own action
		const click = (e: MouseEvent) => {
			if (this.open || !this.#enabled() || (e.target as Element).closest(INTERACTIVE)) return;
			this.show();
		};
		el.addEventListener('pointerenter', enter);
		el.addEventListener('pointerleave', leave);
		el.addEventListener('focusin', focusin);
		el.addEventListener('click', click);
		return () => {
			this.#clear();
			removeEventListener('pointermove', this.#unblock, true);
			el.removeEventListener('pointerenter', enter);
			el.removeEventListener('pointerleave', leave);
			el.removeEventListener('focusin', focusin);
			el.removeEventListener('click', click);
			this.#rail = undefined;
		};
	};

	/** On the overlay, rendered while `open`. */
	overlay: Attachment<HTMLElement> = (el) => {
		this.#overlay = el;
		showTopLayer(el);
		const rail = this.#rail!;
		// open at the rail's scroll, so each row sits over its rail row (content can still be settling: try again a frame later)
		syncScroll(rail, el);
		const raf = requestAnimationFrame(() => syncScroll(rail, el));
		const from = this.#from;
		this.#from = undefined;
		const to = from && counterpart(from, rail, el);
		// the rail is now inert and covered: a tip shown by its focused or hovered item would linger there (and take the first Escape)
		hideTips();
		if (to) to.focus();
		const enter = (e: PointerEvent) => {
			if (e.pointerType === 'touch') return;
			this.#inOverlay = true;
			this.#clear();
		};
		const leave = (e: PointerEvent) => {
			if (e.pointerType === 'touch') return;
			this.#inOverlay = false;
			// someone typing or moving by keyboard inside keeps it open
			if (document.activeElement && el.contains(document.activeElement) && document.activeElement.matches(':focus-visible')) return;
			this.#later(this.#delays()?.close ?? 300, () => void this.close());
		};
		const focusout = (e: FocusEvent) => {
			const to = e.relatedTarget as Node | null;
			if (to && !isInside(to, el) && !rail.contains(to)) void this.close();
		};
		// Escape closes only the topmost layer: a Popover, Menu, Select list, Tooltip or picker open inside the overlay uses it up
		// first, wherever it listens (its element, document or window), because the peek decides once the keydown reached window
		const key = (e: KeyboardEvent) => {
			if (e.key !== 'Escape' || escapeConsumed(e)) return;
			afterEscape(e, () => {
				consumeEscape(e);
				void this.close(true);
			});
		};
		// an HTML5 drag from the overlay (an item dragged onto the page): close at once, and do not reopen until the pointer has
		// really moved off the rail (Chrome reports a stale position over the rail after the drag and fires pointerenter there).
		// Closed a task later: removing the drag source during dragstart would cancel the drag.
		const dragstart = () => {
			this.#clear();
			this.#block();
			setTimeout(() => void this.close());
		};
		// navigation: a link, or a button that is not a disclosure or a menu trigger. Closed after the click, so a link still follows.
		const click = (e: MouseEvent) => {
			const t = (e.target as Element).closest('a[href], button');
			if (!t || !el.contains(t) || t.hasAttribute('aria-expanded') || t.hasAttribute('aria-haspopup')) return;
			const keyboard = t.matches(':focus-visible');
			setTimeout(() => void this.close(keyboard));
		};
		const outside = (e: PointerEvent) => {
			if (!isInside(e.target, el) && !rail.contains(e.target as Node)) void this.close();
		};
		const resize = () => this.#place();
		el.addEventListener('pointerenter', enter);
		el.addEventListener('pointerleave', leave);
		el.addEventListener('focusout', focusout);
		el.addEventListener('click', click);
		el.addEventListener('dragstart', dragstart);
		document.addEventListener('keydown', key);
		document.addEventListener('pointerdown', outside, true);
		addEventListener('resize', resize);
		return () => {
			el.removeEventListener('pointerenter', enter);
			el.removeEventListener('pointerleave', leave);
			el.removeEventListener('focusout', focusout);
			cancelAnimationFrame(raf);
			el.removeEventListener('click', click);
			el.removeEventListener('dragstart', dragstart);
			document.removeEventListener('keydown', key);
			document.removeEventListener('pointerdown', outside, true);
			removeEventListener('resize', resize);
			this.#overlay = undefined;
			this.#inOverlay = false;
		};
	};

	/** CSS variables that place the overlay (for `cssvars`). */
	vars = () => ({ '--peek-top': `${this.box.top}px`, '--peek-start': `${this.box.start}px`, '--peek-h': `${this.box.height}px`, '--peek-dir': this.box.rtl ? -1 : 1 });
}
