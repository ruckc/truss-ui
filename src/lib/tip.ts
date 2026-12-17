import { mount, unmount } from 'svelte';
import TooltipTip from './components/TooltipTip.svelte';
import { consumeEscape } from './popover.js';
import { registerTip, notePress, ignoresFocus, hoverGate } from './tipguard.js';

// The last pointer press, page-wide: a tap on one element (a menu item, the page behind a closing popover) followed by a focus that lands on another
// (a menu giving focus back to its trigger) must still count as touch, so the state cannot live on the single tooltip target that saw the press.
let touched = false;
const listeners = new Set<() => void>();
let installed = false;
function install() {
	if (installed || typeof window === 'undefined') return;
	installed = true;
	// capture phase on the window, so a handler that stops propagation cannot hide a press from it
	addEventListener('pointerdown', (e) => {
		touched = e.pointerType === 'touch';
		if (touched) for (const f of [...listeners]) f();
	}, true);
	addEventListener('keydown', () => { touched = false; }, true);
}

/**
 * Tracks whether the last pointer press anywhere on the page was a touch. A tap emulates hover and moves focus to the control, which would open a hint that covers
 * what the tap just did (and shortcut hints mean nothing on a phone), so a tooltip ignores touch-sourced hover and focus. A key press, or a mouse or pen press,
 * clears it again: a keyboard user on a touch screen still gets the hint on focus.
 * `onTouch` runs on every touch press anywhere (a tip that is somehow open closes on the next tap); the returned `dispose` removes it.
 */
export function touchGuard(onTouch: () => void) {
	install();
	listeners.add(onTouch);
	return {
		/** A `pointerdown` on the control (the window listener has seen it already; kept for a press dispatched without reaching the window). */
		down: (e: PointerEvent) => { touched = e.pointerType === 'touch'; notePress(e); },
		/** Any key press. */
		key: () => { touched = false; },
		/** Whether hover or focus should be ignored right now (`e` is the `pointerenter` event, when that is what fired). */
		ignores: (e?: PointerEvent) => touched || e?.pointerType === 'touch',
		/** Whether a focus landing in `node` should not show a tip: a touch tap or mouse press caused it, or a closing modal gave focus back to it (#270). */
		ignoresFocus: (node: Element) => touched || ignoresFocus(node),
		dispose: () => { listeners.delete(onTouch); }
	};
}

/** How long a touch must be held, and how far it may drift, for a long-press (#264), and how long the tip lingers after the finger lifts. */
export const LONG_PRESS_MS = 500;
export const LONG_PRESS_SLOP = 10;
export const LONG_PRESS_LINGER = 1500;

/**
 * Touch long-press on `node`: a touch held for `LONG_PRESS_MS` without drifting more than `LONG_PRESS_SLOP` px calls `show`. The tip stays while the finger is down and
 * calls `hide` `LONG_PRESS_LINGER` ms after it lifts (`reset` cancels that, the next tap anywhere closes the tip through the owner's `hide`). The click that follows a long-press
 * is swallowed so the control does not activate, and the native context menu / callout is suppressed while the press is pending or shown. Taps are untouched (#193).
 * `show` gets the `pointerdown` that started the press: its `x`/`y` are where the finger went down, which owners that open something there use
 * (the Map's context menu, #303; ContextMenu `longPress`, #304). `ms` overrides how long the touch must be held.
 * `may` is asked at each press: return false to leave this one, with its click and context menu, to the browser.
 * Returns `reset` (cancel the linger timer; call it from the owner's `hide`) and `dispose`.
 */
export function longPress(node: HTMLElement, show: (start: PointerEvent) => void, hide: () => void, ms = LONG_PRESS_MS, may?: () => boolean) {
	let pending: ReturnType<typeof setTimeout> | undefined;
	let linger: ReturnType<typeof setTimeout> | undefined;
	let id = -1, x = 0, y = 0;
	let shown = false, swallow = false;
	const cancel = () => { clearTimeout(pending); pending = undefined; };
	const reset = () => { clearTimeout(linger); linger = undefined; };
	const end = () => {
		cancel();
		if (id === -1) return;
		id = -1;
		if (!shown) { node.removeAttribute('data-tr-pressing'); return; }
		shown = false;
		reset();
		linger = setTimeout(() => { node.removeAttribute('data-tr-pressing'); hide(); }, LONG_PRESS_LINGER);
		setTimeout(() => { swallow = false; }, 400); // the click that follows the lift arrives at once; a stale flag must not eat a later real click
	};
	const down = (e: PointerEvent) => {
		if (e.pointerType !== 'touch' || !e.isPrimary) return;
		end();
		reset();
		swallow = false;
		if (may && !may()) return;
		id = e.pointerId; x = e.clientX; y = e.clientY;
		node.setAttribute('data-tr-pressing', '');
		pending = setTimeout(() => { pending = undefined; shown = true; swallow = true; show(e); }, ms);
	};
	const move = (e: PointerEvent) => { if (e.pointerId === id && !shown && Math.hypot(e.clientX - x, e.clientY - y) > LONG_PRESS_SLOP) end(); };
	const up = (e: PointerEvent) => { if (e.pointerId === id) end(); };
	const menu = (e: Event) => { if (id !== -1 || shown || linger) e.preventDefault(); };
	const click = (e: Event) => { if (swallow) { swallow = false; e.preventDefault(); e.stopImmediatePropagation(); } };
	node.addEventListener('pointerdown', down);
	node.addEventListener('pointermove', move);
	node.addEventListener('pointerup', up);
	node.addEventListener('pointercancel', up);
	node.addEventListener('contextmenu', menu);
	node.addEventListener('click', click, true);
	return {
		reset,
		dispose: () => {
			cancel(); reset();
			node.removeAttribute('data-tr-pressing');
			node.removeEventListener('pointerdown', down);
			node.removeEventListener('pointermove', move);
			node.removeEventListener('pointerup', up);
			node.removeEventListener('pointercancel', up);
			node.removeEventListener('contextmenu', menu);
			node.removeEventListener('click', click, true);
		}
	};
}

/**
 * Shows a TooltipTip beside `node` on hover (after a delay) and focus (at once), hides it on leave, blur, press and Escape. Touch taps never open it (see `touchGuard`); a touch long-press does (see `longPress`), except on a link,
 * where holding opens the browser's own link menu, and while `when` says there is nothing to show.
 * The tip is mounted into <body> (or the enclosing <dialog>, which sits in the top layer) instead of wrapping the node, so the
 * node keeps its place in the DOM (a direct child of ButtonGroup, say). Returns the cleanup.
 *
 * Escape hides the tip and is consumed (it does not also close an enclosing dialog), unless `keepEscape` is set: the automatic name-only tooltip of an
 * icon-only button (a dialog's close button has focus when it opens) must not swallow the Escape that closes the dialog.
 *
 * `when` is checked each time the tip is about to open: return false to skip it (a label tip that only shows while the label is cut). `duplicatesName` marks the text as a repeat of the node's accessible name (hidden from assistive tech, no `aria-describedby`).
 * `text` is read each time the tip opens. When it is the node's own accessible name the name is not read twice: the tip's text is
 * hidden from assistive tech, and the node only gets `aria-describedby` (pointing at the keys) when there is a `shortcut` to describe.
 */
export function attachTip(node: HTMLElement, o: { id: string; text?: () => string | undefined; shortcut?: string; keepEscape?: boolean; when?: () => boolean; duplicatesName?: boolean }): () => void {
	let timer: ReturnType<typeof setTimeout>;
	let tip: ReturnType<typeof mount> | undefined;
	let before: string | null = null;
	let describing = false;
	let watch: MutationObserver | undefined;
	const touch = touchGuard(() => hide());
	const press = longPress(node, () => show(true), () => hide(), LONG_PRESS_MS, () => !node.matches('a[href]') && (!o.when || o.when()));
	const show = (now: boolean) => {
		clearTimeout(timer);
		timer = setTimeout(() => {
			if (tip || (o.when && !o.when())) return;
			const name = node.getAttribute('aria-label') ?? node.textContent!.trim(); // an element's textContent is never null
			const text = o.text?.() ?? name;
			if (!text && !o.shortcut) return;
			const sameAsName = !!o.duplicatesName || text === name;
			describing = !sameAsName || !!o.shortcut;
			if (describing) {
				before = node.getAttribute('aria-describedby');
				node.setAttribute('aria-describedby', before ? `${before} ${o.id}-tip` : `${o.id}-tip`);
			}
			// the tip's text is fixed when it opens: if the node is reused for other content (an unkeyed `{#each}`), reopen it with the new name
			watch = new MutationObserver(() => { hide(); if (node.matches(':hover, :focus-visible, :focus')) show(true); });
			watch.observe(node, { attributes: true, attributeFilter: ['aria-label'] });
			tip = mount(TooltipTip, { target: node.closest('dialog') ?? document.body, props: { anchor: node, id: `${o.id}-tip`, text: text || undefined, shortcut: o.shortcut, textHidden: sameAsName } });
		}, now ? 0 : 350);
	};
	const hide = () => {
		clearTimeout(timer);
		press.reset();
		watch?.disconnect();
		watch = undefined;
		if (!tip) return;
		unmount(tip);
		tip = undefined;
		if (!describing) return;
		if (before) node.setAttribute('aria-describedby', before); else node.removeAttribute('aria-describedby');
	};
	const esc = (e: KeyboardEvent) => { touch.key(); if (e.key === 'Escape' && tip) { if (!o.keepEscape) consumeEscape(e); hide(); } };
	const gate = hoverGate(() => show(false));
	const enter = (e: PointerEvent) => { if (!touch.ignores(e) && gate.enter()) show(false); };
	const focus = () => { if (!touch.ignoresFocus(node)) show(true); };
	const leave = (e: PointerEvent) => { gate.leave(); if (e.pointerType !== 'touch') hide(); }; // a lifted finger leaves the node: the long-press linger hides it
	const down = (e: PointerEvent) => { touch.down(e); hide(); };
	const unregister = registerTip(hide);
	node.addEventListener('pointerenter', enter);
	node.addEventListener('pointerleave', leave);
	node.addEventListener('pointermove', gate.move);
	node.addEventListener('pointerdown', down);
	node.addEventListener('focusin', focus);
	node.addEventListener('focusout', hide);
	addEventListener('keydown', esc);
	return () => {
		unregister();
		hide();
		press.dispose();
		node.removeEventListener('pointerenter', enter);
		node.removeEventListener('pointerleave', leave);
		node.removeEventListener('pointermove', gate.move);
		node.removeEventListener('pointerdown', down);
		node.removeEventListener('focusin', focus);
		node.removeEventListener('focusout', hide);
		removeEventListener('keydown', esc);
		touch.dispose();
	};
}
