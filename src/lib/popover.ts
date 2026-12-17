/**
 * Outside-click helpers. Every floating surface Truss renders (Select listbox, Menu, Popover, Combobox, MultiSelect,
 * the date/time pickers, ColorPicker, HoverCard, SplitButton menu, Tooltip, ...) carries `data-tr-popover` and a
 * `data-tr-owner` holding the `id` of the element that owns it (its trigger or its component root).
 */

/** Sets `el.id` to `fallback` when it has none and returns the element's id. */
export function ensureId(el: Element, fallback: string): string {
	if (!el.id) el.id = fallback;
	return el.id;
}

/**
 * Whether `target` is inside `root`, counting floating surfaces owned from inside `root` as inside: a listbox, menu or
 * picker whose `data-tr-owner` chain leads back into `root` (a Select in a Menu in a panel is still the panel's).
 * Use it in your own outside-click handlers: `if (!isInside(e.target, panel)) close()`.
 */
export function isInside(target: EventTarget | null | undefined, root: Element | null | undefined): boolean {
	if (!root || !(target instanceof Node)) return false;
	const seen = new Set<Element>();
	let node: Node = target;
	for (;;) {
		if (root.contains(node)) return true;
		const pop = (node instanceof Element ? node : node.parentElement)?.closest('[data-tr-popover]');
		if (!pop || seen.has(pop)) return false;
		seen.add(pop);
		const id = pop.getAttribute('data-tr-owner');
		// no (or a dangling) owner: carry on from where the surface sits in the DOM
		node = (id ? document.getElementById(id) : null) ?? (pop.parentNode as Node);
	}
}

const consumed = new WeakSet<Event>();

/**
 * Marks an Escape keydown as used up by the layer that handled it, so layers underneath (a docked Drawer, the Shell sheet)
 * leave it alone: "Escape closes only the topmost layer". By default it also calls `preventDefault()`, which is the
 * documented contract; pass `keepDefault` when the browser's own action must still run (a native modal `<dialog>` closes
 * itself on Escape, and cancelling the keydown would stop that).
 */
export function consumeEscape(e: KeyboardEvent, keepDefault = false): void {
	consumed.add(e);
	if (!keepDefault) e.preventDefault();
}

/** Whether an upper layer already used this Escape keydown (it called `preventDefault()` or `consumeEscape()`). */
export function escapeConsumed(e: Event): boolean {
	return e.defaultPrevented || consumed.has(e);
}

/**
 * @internal For a layer that sits underneath others (a docked Drawer, the sidebar peek): runs `fn` once this Escape keydown has
 * bubbled all the way up to `window`, unless a layer above used it up on the way (`consumeEscape`). Layers above may listen on
 * their own element, on `document` or on `window` (a fixed Popover, a Tooltip), so the lower layer decides last: this listener is
 * added to `window` during the dispatch, after theirs. An event stopped on the way never reaches `window`; the next keydown then
 * just removes the listener.
 */
export function afterEscape(e: KeyboardEvent, fn: () => void): void {
	const settle = (ev: Event) => {
		removeEventListener('keydown', settle);
		if (ev === e && !escapeConsumed(e)) fn();
	};
	addEventListener('keydown', settle);
}

/** Escape keydowns an in-flow layer has already claimed, so one around it (a docked Drawer inside the Shell's aside) leaves them alone. */
const claimed = new WeakSet<Event>();

/**
 * @internal The keydown handler of an in-flow layer (a docked Drawer, the Shell's aside) that Escape closes while focus is inside it. Escape closes only the
 * topmost layer: a Dialog, Popover, Select, Menu or Tooltip above marks the Escape it uses, but the ones on `window` run after this element's handler, so
 * the decision is made once the event has bubbled all the way up. A modal dialog the key came from closes itself, which also happens after the dispatch.
 * An Escape that only cancels an IME composition is not a request to close (Safari reports it as keyCode 229, after the composition ended).
 */
export function closeOnEscape(e: KeyboardEvent, close: () => void): void {
	if (e.key !== 'Escape' || e.isComposing || e.keyCode === 229 || escapeConsumed(e) || claimed.has(e)) return;
	const t = e.target as Element; // a keydown's target is always an element
	if (t.closest('dialog[open], [data-tr-popover]')) return;
	claimed.add(e);
	afterEscape(e, close);
}
