import { tick } from 'svelte';
import type { Attachment } from 'svelte/attachments';
import { isInside, consumeEscape, escapeConsumed } from './popover.js';
import { showTopLayer } from './env.js';

/** Delays of a hover peek, in ms: `open` after the pointer enters the rail (default 150), `close` after it leaves the overlay (default 300). */
export type PeekDelays = { open?: number; close?: number };

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const INTERACTIVE = `${FOCUSABLE}, label, summary, [role="button"], [role="link"], [contenteditable="true"]`;

const focusables = (root: Element) => [...root.querySelectorAll<HTMLElement>(FOCUSABLE)];

/** The element in `to` that stands for `el` (inside `from`): the same `href`, else the same `data-peek-id`, else the one at the same position among the focusable elements (or the first). */
function counterpart(el: Element, from: Element, to: Element): HTMLElement | undefined {
	const href = el.closest('a[href]')?.getAttribute('href');
	const key = el.closest('[data-peek-id]')?.getAttribute('data-peek-id');
	const all = focusables(to);
	return (href != null && all.find((x) => x.getAttribute('href') === href)) || (key != null && all.find((x) => x.getAttribute('data-peek-id') === key)) || all[Math.max(0, focusables(from).indexOf(el as HTMLElement))] || all[0];
}

/**
 * @internal The behaviour behind `peekOnHover` (Shell and Sidebar): a collapsed rail that shows its expanded content as an overlay above the page,
 * without changing the rail's width. Attach `rail` to the rail and `overlay` to the overlay (rendered while `open`, inside the component so its
 * scoped styles apply); the overlay is shown in the top layer, placed over the rail at the rail's top, height and inline-start edge.
 *
 * It opens on hover (after `delays.open`), on keyboard focus entering the rail (at once, focus moves to the matching overlay item), and on a click or tap
 * on the rail's background (not on a rail item, which keeps working as usual). It closes when the pointer leaves the overlay (after `delays.close`),
 * focus leaves it, Escape (focus returns to the matching rail item), a press outside, or a link or plain button activated inside it.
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
		if (this.#inOverlay) {
			this.#blocked = true;
			addEventListener('pointermove', this.#unblock, true);
		}
		this.#inOverlay = false;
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
		const from = this.#from;
		this.#from = undefined;
		const to = from && counterpart(from, rail, el);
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
		const key = (e: KeyboardEvent) => {
			if (e.key !== 'Escape' || escapeConsumed(e)) return;
			consumeEscape(e);
			void this.close(true);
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
		document.addEventListener('keydown', key);
		document.addEventListener('pointerdown', outside, true);
		addEventListener('resize', resize);
		return () => {
			el.removeEventListener('pointerenter', enter);
			el.removeEventListener('pointerleave', leave);
			el.removeEventListener('focusout', focusout);
			el.removeEventListener('click', click);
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
