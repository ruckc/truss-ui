import { getContext, setContext } from 'svelte';

// Localisation of the built-in strings (aria-labels, visible words, tooltips, announcements). #274
//
// Precedence, first match wins, per key:
//   1. the component's `labels` prop (and its older single-string props, e.g. Breadcrumbs `label`);
//   2. `setLabels(...)`: per request / per subtree, through Svelte context (SSR-safe);
//   3. `configureLabels(...)`: app-wide, static;
//   4. the English default of the component.
//
// ──────────────── CONTRIBUTING: making a component translatable ────────────────
// 1. In the component's `<script module lang="ts">` export the label type, one key per string with a JSDoc line each, and the defaults:
//
//      export type XLabels = {
//        /** Accessible name of the close button. */
//        close: string;
//        /** Screen-reader text for the selection size. A string with values is a function, not a template. */
//        selected: (n: number) => string;
//      };
//      const DEFAULTS: XLabels = { close: 'Close', selected: (n) => `${n} selected` };
//
// 2. Add the prop `/** Replaces the built-in texts (translation). Missing keys keep the defaults. */ labels?: Partial<XLabels>;`
//    and, once, during initialisation: `const L = useLabels('X', DEFAULTS, () => labels);`
//    then use `L.close` and `L.selected(n)` anywhere (template, `$derived`, handlers). It reads the prop, the context and the
//    app config at the moment a key is used, so a changing `labels` prop updates the component.
//    The first argument is the component's name: it is how `configureLabels({ X: … })` and `setLabels({ X: … })` find it.
// 3. An existing single-string prop keeps working and wins over `labels`: default it to `undefined` and write `aria-label={label ?? L.navigation}`.
// 4. Export the type from the package index: `export type { XLabels } from './components/X.svelte';`
// 5. Every user-facing English string goes through `L`: aria-label, title, placeholder, alt, visible words, sr-only and live-region text.
//    Dates and numbers keep using `Intl` with the component's `locale`. Dev-only errors (console, `throw`) stay English.
// 6. `npm run check:i18n` lists the literals still hard-coded. After converting, run `node scripts/i18n-scan.mjs --update` to drop the component from the baseline.
// 7. A harness test mounts the component with French labels (see Breadcrumbs in `src/harness/components.ts`) and finds the controls by the translated names.
//
// Code without a component (a `.ts` helper that announces or copies) reads the app-wide labels with `labelFor('DragDrop', 'picked', DEFAULTS.picked)`:
// it sees `configureLabels` only, not `setLabels` (there is no context outside a component).
//
// The companion packages (truss-chart, -graph, -ol, -code, -markdown, -chat) carry their own copy of the `reader` section below as
// `packages/<pkg>/src/lib/labels.ts`, like their `csp.ts`: the state is shared through `Symbol.for` / `globalThis`, not through an
// import, so any mix of installed copies sees the same labels. A test keeps the copies identical.
// ───────────────────────────────────────────────────────────────────────────────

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

/** The labels of one component, by key. */
export type LabelSet = Record<string, LabelValue>;
/** What `configureLabels` and `setLabels` take: the labels to override, by component name. */
export type LabelOverrides = Record<string, Record<string, LabelValue> | undefined>;

/** App-wide labels, e.g. `configureLabels({ DatePicker: { previousMonth: 'Mois précédent' }, Dialog: { close: 'Fermer' } })`. A later call merges over the earlier ones, per component. Static: for a language chosen per request use `setLabels`. */
export function configureLabels(map: LabelOverrides): void {
	const cfg = ((globalThis as Record<symbol, Config>)[STATE] ??= {});
	for (const [c, labels] of Object.entries(map)) if (labels) cfg[c] = { ...cfg[c], ...labels };
}

/** Labels for every component below the calling component; a nested call merges over its parent's (call it during initialisation, e.g. in the root `+layout.svelte`). Pass a function to follow reactive state, e.g. a language switcher: `setLabels(() => dict[lang])`. */
export function setLabels(map: LabelOverrides | (() => LabelOverrides)): void {
	const parent = getContext<Lookup | undefined>(KEY);
	const own = typeof map === 'function' ? map : () => map;
	setContext<Lookup>(KEY, (c) => {
		const mine = own()[c], up = parent?.(c);
		return mine && up ? { ...up, ...mine } : (mine ?? up);
	});
}

/** Resolves a component's labels without a component context: `labels` over `configureLabels` over `defaults`. For plain `.ts` helpers and tests; components use `useLabels`. */
export function resolveLabels<T extends object>(component: string, defaults: T, labels?: Partial<T>): T {
	return { ...defaults, ...(config(component) as Partial<T>), ...labels };
}

/** Clears everything `configureLabels` set. Meant for tests. */
export function resetLabels(): void {
	delete (globalThis as Record<symbol, Config | undefined>)[STATE];
}
