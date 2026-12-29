import { untrack } from 'svelte';
import type { Attachment } from 'svelte/attachments';

/**
 * Roving tabindex over the focusable descendants of a container: exactly one item is in the tab order,
 * arrow keys / Home / End move between items, disabled and hidden items are skipped.
 * Shared by Toolbar and the document variant of Tabs.
 */
export type RovingOptions = {
	orientation?: 'horizontal' | 'vertical';
	/** Which descendants are items (default: every focusable element, minus `[data-roving-skip]`). */
	selector?: string;
	/** Wrap from the last item to the first (default true). */
	wrap?: boolean;
};

export const FOCUSABLE =
	'a[href], button, input:not([type="hidden"]), select, textarea, summary, [tabindex], [contenteditable=""], [contenteditable="true"]';
/** Nested composite widgets keep their own arrow-key handling; the container treats each as one item. */
const COMPOSITE = '[role="radiogroup"], [role="tablist"], [role="listbox"]';

const usable = (el: HTMLElement) =>
	!el.matches(':disabled, [aria-disabled="true"], [data-roving-skip], [inert] *, [hidden] *, [data-tr-popover] *') && !el.hidden && el.getClientRects().length > 0;

/** The items in DOM order. */
export function rovingItems(root: HTMLElement, o: RovingOptions = {}): HTMLElement[] {
	const all = [...root.querySelectorAll<HTMLElement>(o.selector ?? FOCUSABLE)].filter(usable);
	if (o.selector) return all;
	// one representative per nested composite widget (its selected member, else the first)
	const reps = new Map<Element, HTMLElement>();
	const out: HTMLElement[] = [];
	for (const el of all) {
		const group = el.parentElement?.closest(COMPOSITE);
		if (!group || !root.contains(group) || group === root) { out.push(el); continue; }
		const rep = reps.get(group);
		if (!rep) { reps.set(group, el); out.push(el); }
		else if (el.matches('[aria-checked="true"], [aria-selected="true"]')) { out[out.indexOf(rep)] = el; reps.set(group, el); }
	}
	return out;
}

const isText = (el: HTMLElement) =>
	el.isContentEditable ||
	el instanceof HTMLTextAreaElement ||
	(el instanceof HTMLInputElement && !/^(button|checkbox|radio|range|color|file|image|reset|submit)$/.test(el.type));

/** True when the caret sits at the edge of a text field in the direction of travel (the arrow key has nothing left to do there). */
function textEdge(el: HTMLElement, dir: 1 | -1): boolean {
	if (el.isContentEditable) return false;
	const f = el as HTMLInputElement;
	try {
		if (f.selectionStart !== f.selectionEnd) return false;
		return dir < 0 ? f.selectionStart === 0 : f.selectionStart === f.value.length;
	} catch {
		return false; // input types without a caret (number, email…) never give the arrow key up
	}
}

/**
 * Resolve a keydown to the item that should receive focus (null when the key is not ours).
 * Does not move focus; callers do that, so they can also activate.
 */
export function rovingTarget(e: KeyboardEvent, root: HTMLElement, o: RovingOptions = {}): HTMLElement | null {
	if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return null;
	const vertical = o.orientation === 'vertical';
	const rtl = !vertical && getComputedStyle(root).direction === 'rtl';
	const next = vertical ? 'ArrowDown' : rtl ? 'ArrowLeft' : 'ArrowRight';
	const prev = vertical ? 'ArrowUp' : rtl ? 'ArrowRight' : 'ArrowLeft';
	if (e.key !== next && e.key !== prev && e.key !== 'Home' && e.key !== 'End') return null;
	const els = rovingItems(root, o);
	const target = e.target as HTMLElement;
	const from = els.findIndex((x) => x === target || x.contains(target));
	if (from < 0) return null;
	const dir = e.key === next ? 1 : -1;
	// text fields keep Home/End and their own caret movement
	if (isText(target) && (e.key === 'Home' || e.key === 'End' || !textEdge(target, dir))) return null;
	const n = els.length;
	let to: number;
	if (e.key === 'Home') to = 0;
	else if (e.key === 'End') to = n - 1;
	else if (o.wrap === false) to = Math.min(n - 1, Math.max(0, from + dir));
	else to = (from + dir + n) % n;
	return els[to];
}

/** Make `active` the only tab stop among the items (all others get tabindex -1). */
export function setRovingActive(root: HTMLElement, active: HTMLElement | undefined, o: RovingOptions = {}) {
	const els = rovingItems(root, o);
	const keep = active && els.includes(active) ? active : els[0];
	for (const el of els) el.tabIndex = el === keep ? 0 : -1;
	// non-representative members of nested composites stay out of the tab order too
	if (!o.selector)
		for (const g of root.querySelectorAll(COMPOSITE))
			for (const el of g.querySelectorAll<HTMLElement>(FOCUSABLE)) if (!els.includes(el)) el.tabIndex = -1;
}

/**
 * Svelte attachment: roving focus for a container (keyboard, focus tracking, and re-sync when its content changes).
 * `getOptions` is read on each key press, focus change and content change, never while attaching, so an options change
 * does not re-attach (and forget the active item).
 */
export function roving(getOptions: () => RovingOptions = () => ({})): Attachment<HTMLElement> {
	return (node) => {
		let active: HTMLElement | undefined;
		const sync = () => setRovingActive(node, active && node.contains(active) ? active : undefined, getOptions());
		const onKey = (e: KeyboardEvent) => {
			const to = rovingTarget(e, node, getOptions());
			if (!to) return;
			e.preventDefault();
			active = to;
			sync();
			to.focus();
		};
		const onFocusIn = (e: FocusEvent) => {
			const t = e.target as HTMLElement;
			const item = rovingItems(node, getOptions()).find((x) => x === t || x.contains(t));
			if (!item) return;
			active = item;
			sync();
			t.tabIndex = 0; // a nested composite's own focused member stays reachable
		};
		node.addEventListener('keydown', onKey);
		node.addEventListener('focusin', onFocusIn);
		const mo = new MutationObserver(sync);
		mo.observe(node, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'hidden', 'aria-disabled'] });
		untrack(sync);
		return () => {
			node.removeEventListener('keydown', onKey);
			node.removeEventListener('focusin', onFocusIn);
			mo.disconnect();
		};
	};
}
