import { createRawSnippet, type Snippet } from 'svelte';
import { hs } from './state.svelte';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** A snippet that renders `<span>text</span>`. */
export const text = (s: string): Snippet => createRawSnippet(() => ({ render: () => `<span>${esc(s)}</span>` }));
/** A snippet from a static HTML string (single root element). */
export const html = (s: string): Snippet => createRawSnippet(() => ({ render: () => s }));
/** A snippet whose HTML depends on its parameters (each is a getter). */
export const rich = (f: (...a: any[]) => string): Snippet<any[]> =>
	createRawSnippet((...a: any[]) => ({ render: () => f(...a.map((g: () => unknown) => g())) })) as Snippet<any[]>;

/** A callback that records its call so tests can assert on it. */
export const fn = (name: string) => (...args: unknown[]) => hs.event(name, args);

/** Wire a `$bindable` prop to harness state; tests read it back through `__h.state()`. */
export function bind<T extends Record<string, any>>(props: T, key: string, init: unknown): T {
	hs.vals[key] = init;
	const gen = hs.gen;
	Object.defineProperty(props, key, {
		enumerable: true,
		configurable: true,
		get: () => hs.vals[key],
		// a component that was unmounted can still emit late events (e.g. <dialog> `close`): ignore them
		set: (v) => { if (hs.gen === gen) { hs.vals[key] = v; hs.writes[key] = (hs.writes[key] ?? 0) + 1; } }
	});
	return props;
}

/** `'none'`, `null` and `undefined` all mean “option not set”. */
export const opt = <T>(v: T | null | 'none' | undefined): T | undefined => (v === 'none' || v === null ? undefined : v);

/** Drop undefined keys so components see their real defaults. */
export function clean<T extends Record<string, any>>(o: T): T {
	for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k];
	return o;
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
