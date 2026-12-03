import { getContext } from 'svelte';

/**
 * @internal The CSP nonce for a generated `<style>` element, as set by `@ruckc/truss-ui` (`setCspNonce` in the root layout, or `configureCsp`),
 * else `<meta property="csp-nonce" nonce="…">` in the browser. Shares its state with the core through `Symbol.for` / `globalThis`.
 */
const KEY = Symbol.for('@ruckc/truss-ui:csp-nonce');
const STATE = Symbol.for('@ruckc/truss-ui:csp');

export function cspNonce(): string | undefined {
	const state = (globalThis as Record<symbol, { nonce?: string } | undefined>)[STATE];
	const m = typeof document === 'undefined' ? null : document.head.querySelector<HTMLMetaElement>('meta[property="csp-nonce"], meta[name="csp-nonce"]');
	return getContext<string | undefined>(KEY) || state?.nonce || m?.nonce || m?.content || undefined;
}
