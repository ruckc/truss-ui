import type { Attachment } from 'svelte/attachments';

/**
 * @internal Sets CSS properties on an element through the CSSOM (`el.style.setProperty`), which a Content-Security-Policy without
 * `style-src 'unsafe-inline'` allows (a `style` attribute rendered into server markup is blocked). Runs on the client after mount and
 * re-runs when what `get` reads changes. A copy of the core's helper (the packages do not depend on the core).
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
