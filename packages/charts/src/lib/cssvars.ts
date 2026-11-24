import type { Attachment } from 'svelte/attachments';

/**
 * @internal Set CSS properties on an element through the CSSOM (`el.style.setProperty` / `el.style.cssText`), which a Content-Security-Policy
 * without `style-src 'unsafe-inline'` allows (a `style` attribute rendered into server markup is blocked). They run on the client after mount and
 * re-run when what `get` reads changes. Copies of the core's helpers (the packages do not depend on the core).
 */
export function cssvars(get: () => Record<string, string | number>): Attachment<HTMLElement | SVGElement> {
	return (el) => {
		const now = get();
		for (const k in now) el.style.setProperty(k, String(now[k]));
		return () => {
			for (const k in now) el.style.removeProperty(k);
		};
	};
}

/** A whole declaration list (`'left: 4px; top: 2px'`). */
export function csstext(get: () => string): Attachment<HTMLElement | SVGElement> {
	return (el) => {
		el.style.cssText = get();
		return () => {
			el.style.cssText = '';
		};
	};
}
