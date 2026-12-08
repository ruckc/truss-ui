/**
 * Page-wide bookkeeping shared by every hover/focus tip source (`attachTip`, `Tooltip`, ChipGroup's option hints), kept free of imports so `env.ts` can use it.
 *
 * - A registry of the open tips' `hide` functions: a modal dialog opening calls them all (#270). The page behind a modal is inert, so a tip left open there is unreachable
 *   and unnamed to assistive tech, and the pointer is still over its trigger, so nothing would ever close it.
 * - Whether the last press was a mouse or pen press, and which element held focus when a modal opened. Focus that follows a mouse press, or that is given back to the trigger
 *   when the modal closes, is not the user asking for a hint: the tip would pop up over the page they just returned to.
 */
const hides = new Set<() => void>();
let pressed: EventTarget | null = null; // where the last mouse or pen press landed (null after a key press or a touch)
let held = false; // a modal opened or closed under a still pointer: the browser's synthetic `pointerenter` is not the user hovering
let restore: Element | null = null;

// page-wide listeners, present while at least one tip source is mounted: the last one unmounting removes them (nothing leaks onto window)
// a press inside the open dialog (its Copy button, say) is still the dialog's business: focus goes back to the trigger when it closes, so
// keep `restore`, or that trigger's tip would open as the dialog closes and take the next Escape (meant for a drawer underneath)
const onDown = (e: PointerEvent) => {
	pressed = e.pointerType !== 'touch' ? e.target : null;
	if (!(e.target instanceof Element && e.target.closest('dialog[open]'))) restore = null;
	held = false;
};
const onMove = () => { held = false; };
const onKey = () => { pressed = null; };
// the dialog gives focus back before it fires `close`, so by now the restore has happened (or never will); `close` does not bubble, hence the capture
const onClose = () => { held = true; setTimeout(() => { restore = null; }); };
const LISTENERS = [['pointerdown', onDown], ['pointermove', onMove], ['keydown', onKey], ['close', onClose]] as const;

function listen(on: boolean) {
	for (const [type, fn] of LISTENERS) (on ? addEventListener : removeEventListener)(type, fn as EventListener, true);
}

/** Registers a tip's `hide` for as long as the tip source is mounted; returns the unregister. */
export function registerTip(hide: () => void): () => void {
	if (hides.size === 0) listen(true);
	hides.add(hide);
	return () => {
		hides.delete(hide);
		if (hides.size === 0) {
			listen(false);
			pressed = restore = null;
			held = false;
		}
	};
}

/** A mouse or pen press happened on the control itself (the window listener has normally seen it already). */
export function notePress(e: PointerEvent): void { pressed = e.pointerType !== 'touch' ? e.target : null; }

/** A modal dialog just closed (programmatically): the pointer may be over a control that was behind it. */
export function modalClosed(): void { held = true; }

/** Closes every open tip (and cancels any about to open): what they hang from just went inert or out of sight (a modal opened, the sidebar peek covered its rail). */
export function hideTips(): void {
	for (const hide of [...hides]) hide();
}

/** A modal dialog just opened: closes every open tip and remembers where focus will return to. */
export function modalOpened(): void {
	hideTips();
	held = true;
	restore = typeof document !== 'undefined' && document.activeElement !== document.body ? document.activeElement : null;
}

/**
 * Hover that waits for the pointer to actually move after a modal opened. When a dialog opens or closes under a still pointer the browser fires a `pointerenter` at the
 * element now below it, which is not the user hovering, so the tip would pop up as the dialog closes. `enter` (from `pointerenter`) says whether the hover may start; when it
 * may not, the first real `pointermove` over the control (`move`) starts it through `show`. `leave` forgets the wait.
 */
export function hoverGate(show: () => void) {
	let waiting = false;
	return {
		enter: (): boolean => { if (!held) return true; waiting = true; return false; },
		move: () => { if (waiting && !held) { waiting = false; show(); } },
		leave: () => { waiting = false; }
	};
}

/**
 * Whether a focus that just landed in `node` should NOT show its tip: it came from a mouse press on it (the press already means "use it", not "describe it"), or it is the focus a
 * closing modal handed back to its trigger (one-shot: the next focus, by Tab say, shows the tip as usual).
 */
export function ignoresFocus(node: Element): boolean {
	if (pressed instanceof Node && node.contains(pressed)) return true;
	if (restore && node.contains(restore)) { restore = null; return true; }
	return false;
}
