/**
 * Themes (#288). A theme is a plain stylesheet, `@ruckc/truss-ui/themes/<name>.css`, scoped to `[data-truss-theme="<name>"]`
 * on `<html>` or any subtree element; these helpers only set that attribute. Nothing here injects styles, so a strict CSP is
 * unaffected, and nothing runs on the server: server markup never depends on the theme, so there is no hydration mismatch.
 * Persist the choice with `writePrefs({ trussTheme })` and apply it before first paint with `prefsInitScript()` (prefs.ts).
 */

/** The themes this package ships a stylesheet for. `classic` is the default look (and the rendering with no attribute at all). */
export const TRUSS_THEMES: readonly string[] = ['classic', 'architectural', 'expressive', 'tactile'];

/** A usable theme name: lower-case letters, digits and dashes, starting with a letter (the stylesheet's file name). */
export const isTrussThemeName = (name: unknown): name is string => typeof name === 'string' && /^[a-z][a-z0-9-]{0,39}$/.test(name);

const target = (el?: Element | null): Element | null => el ?? (typeof document === 'undefined' ? null : document.documentElement);

/**
 * Selects a theme on `el` (default `<html>`) by setting `data-truss-theme`; `null`, `undefined` or `''` removes the attribute,
 * which renders the default (`classic`). An invalid name is ignored. Does nothing on the server.
 */
export function setTrussTheme(name: string | null | undefined, el?: Element | null): void {
	const node = target(el);
	if (!node) return;
	if (name == null || name === '') node.removeAttribute('data-truss-theme');
	else if (isTrussThemeName(name)) node.setAttribute('data-truss-theme', name);
}

/** The theme in effect at `el` (default `<html>`): the nearest `data-truss-theme`, or `null` (classic). `null` on the server. */
export function trussTheme(el?: Element | null): string | null {
	const node = target(el);
	return node?.closest('[data-truss-theme]')?.getAttribute('data-truss-theme') || null;
}
