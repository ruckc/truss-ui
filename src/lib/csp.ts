import { getContext, setContext } from 'svelte';

/**
 * Content-Security-Policy support. truss renders a few generated `<style>` elements (the per-instance collapse / breakpoint media rules).
 * Under `style-src 'self' 'nonce-…'` (no `'unsafe-inline'`) those need the page's nonce; they take it from, in order:
 * 1. `setCspNonce(nonce)` called while a component initialises (root layout script): per-request, SSR-safe;
 * 2. `configureCsp({ nonce })`: one app-wide value (static config; do not use it for a per-request server nonce);
 * 3. in the browser, `<meta property="csp-nonce" nonce="…">` (the same tag Vite and Monaco read) or `<meta name="csp-nonce" content="…">`.
 */
// Symbol.for / globalThis: the companion packages (truss-graph, ...) carry their own copy of this file and must see the same nonce
const KEY = Symbol.for('@ruckc/truss-ui:csp-nonce');
const STATE = Symbol.for('@ruckc/truss-ui:csp');
const state = ((globalThis as Record<symbol, { nonce?: string }>)[STATE] ??= {});

/** Sets the app-wide nonce for truss's generated `<style>` elements. For a per-request server nonce use `setCspNonce` in the root layout instead. */
export function configureCsp(c: { nonce?: string }): void {
	state.nonce = c.nonce || undefined;
}

/** Provides the nonce to every truss component below the calling component (call it during initialisation, e.g. in `+layout.svelte` with `data.nonce`). */
export function setCspNonce(nonce: string | undefined): void {
	setContext(KEY, nonce);
}

/**
 * The nonce truss puts on its own `<style>` elements (see above for where it comes from), or undefined when none is set. For a `<style>` or
 * `<script>` of your own, or a library that takes a nonce; to render a stylesheet, `GeneratedStyle` does this for you.
 * Call it while a component initialises (like `getContext`) and keep the value: it reads the component context, so it is per request on the server.
 */
export function cspNonce(): string | undefined {
	const ctx = getContext<string | undefined>(KEY);
	if (ctx) return ctx;
	if (state.nonce) return state.nonce;
	if (typeof document === 'undefined') return undefined;
	const m = metaNonce();
	return m?.nonce || m?.content || undefined;
}

/**
 * The `<meta property|name="csp-nonce">` tag. Looked up in `<head>` only (#341): a miss over the whole document walks every node, and one lookup per
 * component instance made mounting thousands of them quadratic.
 */
function metaNonce(): HTMLMetaElement | null {
	return document.head.querySelector<HTMLMetaElement>('meta[property="csp-nonce"], meta[name="csp-nonce"]');
}

/** Restores the defaults. Meant for tests. */
export function resetCsp(): void {
	state.nonce = undefined;
}
