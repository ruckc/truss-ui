/**
 * A reactive store kept in sync with the URL's search params, for filters, sort order, selection and tab state that
 * should survive reloads and be shareable. It depends on neither SvelteKit nor a router: writes go through a `replace`
 * callback (default `history.replaceState`), so with SvelteKit you pass a writer built on `goto(url, { replace: true, shallow: true })`
 * from `$app/navigation` (`replaceState` and `pushState` are deprecated since SvelteKit 3.2).
 */

export type UrlStateOptions = {
	/**
	 * Applies the new URL without adding a history entry. Default: `history.replaceState(history.state, '', url)`.
	 * SvelteKit: `replace: (url) => goto(url, { replace: true, shallow: true, state: page.state })` with `goto` from `$app/navigation` and `page` from `$app/state`.
	 * A shallow `goto` keeps the router on the current page (and resets neither scroll nor focus), so nothing reloads or re-runs `load`.
	 */
	replace?: (url: URL) => void;
	/** The current URL, read on creation, `reload()` and every write. Default: `location.href` (defaults on the server). SvelteKit: `() => (browser ? new URL(location.href) : page.url)` with `browser` from `$app/environment`. `page.url` does not change after a shallow `goto`, so reading it in the browser goes stale; `location` is current, and `page.url` on the server makes server rendering read the params. */
	url?: () => URL | undefined;
	/** ms to wait after the last change before writing the URL. Default 150; 0 writes immediately. */
	debounce?: number;
};

export type UrlState<T extends Record<string, string | number | boolean | string[]>> = {
	/** The current values (an immutable snapshot that is replaced on every change, so reads are reactive). */
	readonly values: Readonly<T>;
	/** Changes values: a partial object, or a function of the current values returning one. Values equal to their default are left out of the URL. */
	set: (patch: Partial<T> | ((v: Readonly<T>) => Partial<T>)) => void;
	/** Puts one or all keys back to their defaults. */
	reset: (...keys: (keyof T)[]) => void;
	/** Writes any pending change to the URL now. Call it before navigating away. */
	flush: () => void;
	/** Re-reads the URL, dropping pending changes. Call it after a navigation (e.g. in `afterNavigate`) that may have changed the params. */
	reload: () => void;
};

const same = (a: unknown, b: unknown) => (Array.isArray(a) || Array.isArray(b) ? JSON.stringify(a) === JSON.stringify(b) : a === b);

function decode(def: unknown, all: string[]): unknown {
	if (!all.length) return def;
	if (Array.isArray(def)) return all.length === 1 && all[0] === '' ? [] : all;
	const raw = all[0];
	if (typeof def === 'number') { const n = Number(raw); return raw.trim() !== '' && Number.isFinite(n) ? n : def; }
	if (typeof def === 'boolean') return raw === '1' || raw === 'true' ? true : raw === '0' || raw === 'false' ? false : def;
	return raw;
}

/**
 * Creates a store from `defaults`; the type of each default decides how its param is decoded (string, number, boolean,
 * or `string[]` as repeated params). Defaults are omitted from the URL, and params you do not own are preserved.
 *
 * ```ts
 * const filters = urlState({ q: '', sort: 'name', page: 1, sel: [] as string[] });
 * filters.set({ q: 'abc', page: 1 });   // ?q=abc
 * ```
 */
export function urlState<T extends Record<string, string | number | boolean | string[]>>(defaults: T, opts: UrlStateOptions = {}): UrlState<T> {
	const keys = Object.keys(defaults) as (keyof T & string)[];
	const delay = opts.debounce ?? 150;
	const current = (): URL | undefined => {
		if (opts.url) return opts.url();
		return typeof location === 'undefined' ? undefined : new URL(location.href);
	};
	const read = (): T => {
		const u = current();
		const out = { ...defaults } as Record<string, unknown>;
		if (u) for (const k of keys) out[k] = decode(defaults[k], u.searchParams.getAll(k));
		return Object.freeze(out) as T;
	};

	let values = $state.raw<T>(read());
	let timer: ReturnType<typeof setTimeout> | undefined;
	let dirty = false;

	function flush() {
		if (timer !== undefined) { clearTimeout(timer); timer = undefined; }
		if (!dirty) return;
		dirty = false;
		const base = current();
		if (!base) return;
		const u = new URL(base.href);
		for (const k of keys) {
			u.searchParams.delete(k);
			const v = values[k];
			if (same(v, defaults[k])) continue;
			if (Array.isArray(v)) { if (v.length) for (const x of v) u.searchParams.append(k, x); else u.searchParams.append(k, ''); }
			else u.searchParams.set(k, String(v));
		}
		if (u.href === base.href) return;
		if (opts.replace) opts.replace(u);
		else if (typeof history !== 'undefined') history.replaceState(history.state, '', u);
	}

	function change(next: Record<string, unknown>) {
		values = Object.freeze({ ...next }) as T;
		dirty = true;
		if (timer !== undefined) clearTimeout(timer);
		if (delay > 0 && typeof setTimeout === 'function') timer = setTimeout(flush, delay);
		else flush();
	}

	return {
		get values() { return values; },
		set(patch) {
			const p = typeof patch === 'function' ? patch(values) : patch;
			change({ ...values, ...Object.fromEntries(Object.entries(p).filter(([k]) => (keys as string[]).includes(k))) });
		},
		reset(...which) {
			const ks = which.length ? which : keys;
			change({ ...values, ...Object.fromEntries(ks.map((k) => [k, defaults[k]])) });
		},
		flush,
		reload() {
			if (timer !== undefined) { clearTimeout(timer); timer = undefined; }
			dirty = false;
			values = read();
		}
	};
}
