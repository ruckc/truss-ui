/**
 * The built-in default for "narrow" (phone-width) viewports, in px (`max-width`, inclusive). Kept for compatibility: it is the value used until `configureBreakpoints` changes it.
 * Components read the configured value (`narrowBreakpoint()`), not this constant, so it never changes.
 */
export const NARROW_BREAKPOINT = 640;

let narrow = NARROW_BREAKPOINT;
const listeners = new Set<() => void>();

/** The app-wide breakpoints. */
export type Breakpoints = {
	/** Viewport width in px at or below which a viewport counts as narrow (`max-width`, inclusive). Default: `NARROW_BREAKPOINT` (640). */
	narrow: number;
};

/**
 * Sets the app-wide default "narrow" breakpoint once, at startup (root layout script or `hooks`), e.g. `configureBreakpoints({ narrow: 768 })`.
 * It is the default of BottomNav `showBelow`, Navbar `menuHiddenBelow`, Button `collapseLabelBelow`, SplitPane `breakpoint`, CommandPaletteTrigger `collapseBelow`, DockWorkspace `collapseBelow`
 * and the `device.phone` / `device.narrow` queries (unless `configureDevice` overrode those); a component's own prop still wins.
 * Components read it when they render, so call it before the first render on both server and client. It is static app configuration, not per-request state.
 */
export function configureBreakpoints(b: Partial<Breakpoints>): void {
	if (b.narrow !== undefined && Number.isFinite(b.narrow) && b.narrow > 0 && b.narrow !== narrow) {
		narrow = b.narrow;
		for (const f of listeners) f();
	}
}

/** The current default narrow breakpoint in px: `NARROW_BREAKPOINT` unless `configureBreakpoints` set another. */
export function narrowBreakpoint(): number {
	return narrow;
}

/** Restores the built-in breakpoints. Meant for tests. */
export function resetBreakpoints(): void {
	configureBreakpoints({ narrow: NARROW_BREAKPOINT });
}

/** @internal Calls `fn` whenever the configured breakpoints change. Returns an unsubscribe. */
export function onBreakpointsChange(fn: () => void): () => void {
	listeners.add(fn);
	return () => listeners.delete(fn);
}
