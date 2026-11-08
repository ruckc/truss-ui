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
