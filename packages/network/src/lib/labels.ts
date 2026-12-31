import { getContext } from 'svelte';

// @internal Reader for the translatable built-in strings that `@ruckc/truss-ui` configures (`configureLabels`, `setLabels`).
// A copy of the `reader` section of the core's src/lib/labels.ts, like csp.ts: the state is shared through `Symbol.for` / `globalThis`, so it
// works with any mix of installed copies and needs no import of the core. Do not edit: `node scripts/sync-labels.mjs` regenerates it.
// Usage (`useLabels`, `labelFor`) and the conventions are at the top of the core file.

// <reader>
/** One label: a string, or a function for a string with values (`(n: number) => \`${n} selected\``). That covers plurals and word order without an ICU dependency. */
export type LabelValue = string | ((...args: never[]) => string);
const KEY = Symbol.for('@ruckc/truss-ui:labels');
const STATE = Symbol.for('@ruckc/truss-ui:labels-config');
type Layer = Record<string, unknown>;
type Lookup = (component: string) => Layer | undefined;
type Config = Record<string, Layer | undefined>;
// What `configureLabels` set for a component. Read-only here (no copy of this file has to create the state), and `Object(undefined)` is `{}`.
const config = (component: string): Layer => Object(Object((globalThis as Record<symbol, unknown>)[STATE])[component]);
// The strongest defined value wins (layers run from the weakest to the strongest). This reader is written without branches on purpose
// (`filter`, `Object(x)`, no `?.` / `??` / `if`): it is copied into every package, and V8 coverage counts each short-circuit as a branch,
// so a copy would need a test under every combination of context and config to reach the per-file coverage floor.
const none: Lookup = () => undefined;
const pick = (...layers: unknown[]) => layers.filter((v) => v !== undefined).at(-1);

/** @internal The labels of a component: `prop` over the context over `configureLabels` over `defaults`, read at the moment a key is used. Call during component initialisation (it reads context). */
export function useLabels<T extends object>(component: string, defaults: T, prop: () => Partial<T> | undefined): T {
	const lookup = [getContext<Lookup | undefined>(KEY), none].filter(Boolean)[0] as Lookup;
	const out = {} as T;
	for (const k of Object.keys(defaults) as (keyof T & string)[])
		Object.defineProperty(out, k, { enumerable: true, get: () => pick(labelFor(component, k, defaults[k] as LabelValue), Object(lookup(component))[k], Object(prop())[k]) as T[typeof k] });
	return out;
}

/** @internal One app-wide label for code outside a component (no context there): `configureLabels` over `fallback`. */
export function labelFor<T extends LabelValue>(component: string, key: string, fallback: T): T {
	return pick(fallback, config(component)[key]) as T;
}
// </reader>
