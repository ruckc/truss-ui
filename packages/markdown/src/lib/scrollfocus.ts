// A copy of the core's src/lib/scrollfocus.ts (the companion packages do not import core internals, like csp.ts and labels.ts). Do not edit: `node scripts/sync-labels.mjs` regenerates it.
import type { Attachment } from 'svelte/attachments';

/** Elements a keyboard user can Tab to on their own. A `tabindex="-1"` element is only focusable by script, so it does not count. */
const TABBABLE = 'a[href],area[href],button,input:not([type="hidden"]),select,textarea,summary,iframe,audio[controls],video[controls],[contenteditable]:not([contenteditable="false"]),[tabindex]';

function tabbableWithin(el: HTMLElement): boolean {
	for (const c of el.querySelectorAll<HTMLElement>(TABBABLE)) {
		const t = c.getAttribute('tabindex');
		if (t !== null && Number(t) < 0) continue;
		if (c.matches(':disabled') || c.closest('[hidden],[inert]') || c.getClientRects().length === 0) continue;
		return true;
	}
	return false;
}

/** Whether `el` scrolls right now: it clips its overflow (`auto`/`scroll`) and its content is larger than its box. */
function scrolls(el: HTMLElement): boolean {
	const cs = getComputedStyle(el);
	return (/auto|scroll/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1) || (/auto|scroll/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 1);
}

/**
 * @internal Makes a scroll container reachable by keyboard while (and only while) it scrolls and has nothing of its own to Tab to (axe `scrollable-region-focusable`, #269).
 *
 * A keyboard user can scroll a region only when it, or something inside it, can take focus. So while the content overflows and holds no tabbable control, the element gets
 * `tabindex="0"`, `role="region"` and an accessible name, and a focus ring from its component's CSS (`:focus-visible`). With a tabbable control inside, the control is the tab stop
 * (focusing it scrolls it into view, and axe accepts that), and an extra stop on the container would only make Tab slower. When nothing overflows there is no tab stop at all.
 * Re-measured when the element or its children resize and when its content changes. It writes nothing on the server (attachments run in the browser), so the markup carries no
 * tab stop until it has been measured and there is no hydration mismatch.
 *
 * `get` supplies the name: `labelledby` (an element id, preferred) or `label` (text). Without either, the role is left off (a nameless region is noise) and only the tab stop is added.
 * `role: false` keeps the element's own role (`main`). Attributes the app set itself (`tabindex` other than `-1`, `role`, `aria-label`, `aria-labelledby`) are never overwritten.
 */
export function scrollFocus(get?: () => { labelledby?: string; label?: string; role?: boolean }): Attachment<HTMLElement> {
	return (el) => {
		let added: string[] = [];
		let restore: string | undefined; // a programmatic-only `tabindex="-1"` (Shell's `main`) is replaced while the tab stop is on
		let queued = false;
		const clear = () => {
			for (const a of added) el.removeAttribute(a);
			added = [];
			if (restore !== undefined) { el.setAttribute('tabindex', restore); restore = undefined; }
		};
		const set = (name: string, value: string) => { if (!el.hasAttribute(name)) { el.setAttribute(name, value); added.push(name); } };
		const measure = () => {
			queued = false;
			const on = scrolls(el) && !tabbableWithin(el);
			if (!on) { clear(); return; }
			if (added.length) return;
			const { labelledby, label, role = true } = get?.() ?? {};
			const named = !!(labelledby || label) && !el.hasAttribute('aria-label') && !el.hasAttribute('aria-labelledby');
			if (el.getAttribute('tabindex') === '-1') { restore = '-1'; el.removeAttribute('tabindex'); }
			set('tabindex', '0');
			if (role && (named || el.hasAttribute('aria-label') || el.hasAttribute('aria-labelledby'))) set('role', 'region');
			if (named) { if (labelledby) set('aria-labelledby', labelledby); else set('aria-label', label!); }
		};
		// coalesce bursts (a virtual list scrolling, many nodes added) into one measurement per microtask
		const schedule = () => { if (!queued) { queued = true; queueMicrotask(measure); } };
		const ro = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(schedule);
		const watchKids = () => { if (ro) { ro.disconnect(); ro.observe(el); for (const k of el.children) ro.observe(k); } };
		const mo = new MutationObserver(() => { watchKids(); schedule(); });
		mo.observe(el, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['tabindex', 'disabled', 'hidden', 'inert', 'href'] });
		watchKids();
		measure();
		return () => { ro?.disconnect(); mo.disconnect(); clear(); };
	};
}
