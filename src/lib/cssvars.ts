import type { Attachment } from 'svelte/attachments';

type Value = string | number | null | undefined | false;

/**
 * @internal Sets CSS properties (custom properties such as `--size`, or plain ones like `width`) on an element through the CSSOM (`el.style.setProperty`),
 * which a Content-Security-Policy without `style-src 'unsafe-inline'` allows. Unlike `style=` / `style:` it renders nothing in server-rendered markup,
 * so the component's scoped CSS must have a sensible fallback (`var(--x, default)`) for the first paint, or a `SsrStyle` rule must provide it. Runs on the
 * client after mount and re-runs when what `get` reads changes; `null`, `undefined` and `false` remove the property.
 */
export function cssvars(get: () => Record<string, Value>): Attachment<HTMLElement | SVGElement> {
	return (el) => {
		const now = get();
		const set: string[] = [];
		for (const k in now) {
			const v = now[k];
			if (v === null || v === undefined || v === false) continue;
			el.style.setProperty(k, String(v));
			set.push(k);
		}
		return () => {
			for (const k of set) el.style.removeProperty(k);
		};
	};
}

/** @internal Like `cssvars` but for a whole declaration list (`'left: 4px; top: 2px'`), applied with `el.style.cssText` (CSSOM, CSP-safe). */
export function csstext(get: () => string | undefined): Attachment<HTMLElement | SVGElement> {
	return (el) => {
		const css = get();
		// an empty value leaves the element without a style attribute
		if (css) el.style.cssText = css;
		return () => {
			if (css) el.style.cssText = '';
		};
	};
}
