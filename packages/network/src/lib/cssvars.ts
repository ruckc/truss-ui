import type { Attachment } from 'svelte/attachments';

type Value = string | number;

/**
 * @internal Sets CSS properties (custom properties such as `--size`, or plain ones like `width`) on an element through the CSSOM (`el.style.setProperty`),
 * which a Content-Security-Policy without `style-src 'unsafe-inline'` allows. Unlike `style=` / `style:` it renders nothing in server-rendered markup,
 * so the component's scoped CSS must have a sensible fallback (`var(--x, default)`) for the first paint, or a `SsrStyle` rule must provide it. Runs on the
 * client after mount and re-runs when what `get` reads changes.
 */
export function cssvars(get: () => Record<string, Value>): Attachment<HTMLElement | SVGElement> {
	return (el) => {
		const now = get();
		const set: string[] = [];
		for (const k in now) {
			el.style.setProperty(k, String(now[k]));
			set.push(k);
		}
		return () => {
			for (const k of set) el.style.removeProperty(k);
		};
	};
}
