import { getContext, setContext, type Snippet } from 'svelte';

/**
 * A navigation line for every top-level page. A layout calls `setPageNav(snippet)` once while it initialises (the way `setCspNonce` works);
 * every `Page` / `PageHeader` below it with no `nav` prop and `level === 1` renders the snippet above its title.
 * Dialog, Drawer, BottomSheet, Popover (and so HoverCard) and FloatingPanel clear it for their content, so a page shown inside one never inherits the trail.
 */
const KEY = Symbol.for('@ruckc/truss-ui:page-nav');

/** Provides the nav (eyebrow) line to every `Page` / `PageHeader` below the calling component: breadcrumbs, a back link. Call it during initialisation (a layout's script). `null` or `undefined` clears an inherited one. */
export function setPageNav(snippet: Snippet | null | undefined): void {
	setContext(KEY, snippet ?? null);
}

/** @internal The inherited nav snippet, or null. Call during component initialisation. */
export function pageNav(): Snippet | null {
	return getContext<Snippet | null | undefined>(KEY) ?? null;
}
