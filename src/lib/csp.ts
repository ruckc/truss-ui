import { getContext, setContext } from 'svelte';

/**
 * Content-Security-Policy support. truss renders a few generated `<style>` elements (the per-instance collapse / breakpoint media rules).
 * Under `style-src 'self' 'nonce-…'` (no `'unsafe-inline'`) those need the page's nonce; they take it from, in order:
 * 1. `setCspNonce(nonce)` called while a component initialises (root layout script): per-request, SSR-safe;
 * 2. `configureCsp({ nonce })`: one app-wide value (static config; do not use it for a per-request server nonce);
 * 3. in the browser, `<meta property="csp-nonce" nonce="…">` (the same tag Vite and Monaco read) or `<meta name="csp-nonce" content="…">`.
 */
const KEY = Symbol('truss-csp-nonce');
let configured: string | undefined;

/** Sets the app-wide nonce for truss's generated `<style>` elements. For a per-request server nonce use `setCspNonce` in the root layout instead. */
export function configureCsp(c: { nonce?: string }): void {
	configured = c.nonce || undefined;
}

/** Provides the nonce to every truss component below the calling component (call it during initialisation, e.g. in `+layout.svelte` with `data.nonce`). */
export function setCspNonce(nonce: string | undefined): void {
	setContext(KEY, nonce);
}

/** @internal The nonce for a generated `<style>` element, or undefined. Call during component initialisation. */
export function cspNonce(): string | undefined {
	const ctx = getContext<string | undefined>(KEY);
	if (ctx) return ctx;
	if (configured) return configured;
	if (typeof document === 'undefined') return undefined;
	const m = document.querySelector<HTMLMetaElement>('meta[property="csp-nonce"], meta[name="csp-nonce"]');
	return m?.nonce || m?.content || undefined;
}

/** Restores the defaults. Meant for tests. */
export function resetCsp(): void {
	configured = undefined;
}
