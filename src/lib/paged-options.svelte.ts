/** The paged `loadOptions` source shared by `Combobox` and `MultiSelect` (#333), and the label lookup for selected values that never loaded. */
import type { Option, OptionGroup } from './types.js';
import { filterEntries, flatten, unwrapLoad, type LoadPage, type LoadResult } from './option-groups.js';

type Entry = Option | OptionGroup;
/** A `loadOptions` callback. A two-argument one (query, signal) still works: it simply ignores the page. */
export type OptionsLoader = (query: string, signal: AbortSignal, page: LoadPage) => Promise<LoadResult<Entry>>;

/**
 * The pages loaded for one query. `start(query)` aborts whatever is in flight and loads the first page; `next()` appends the next one
 * while the source says there is more (a `nextCursor`, or a `total` above the options loaded). A page that adds no new option ends the
 * paging, so a loader that ignores the page argument cannot loop. A failed page sets `failed` until `retry()`.
 */
export class PagedOptions {
	/** The loaded entries, pages appended in order. */
	items = $state<Entry[]>([]);
	/** The source's total for the query, when it reports one. */
	total = $state<number>();
	/** The first page is loading. */
	loading = $state(false);
	/** A further page is loading. */
	more = $state(false);
	/** The last request failed (a retry row is shown). */
	failed = $state(false);
	/** The source has more pages for this query. */
	hasMore = $state(false);
	/** This query's results come in pages (the first page said more would follow): the list stays virtualized as pages arrive. */
	paged = $state(false);
	#source: () => OptionsLoader;
	#loaded: (options: Option[]) => void;
	#ctrl?: AbortController;
	#query = '';
	#cursor: unknown;
	#offset = 0;
	#seen = new Set<string>();
	#failedFirst = false;

	constructor(source: () => OptionsLoader, loaded: (options: Option[]) => void) {
		this.#source = source;
		this.#loaded = loaded;
	}

	/** Abort the request in flight; nothing it returns is applied. */
	abort() {
		this.#ctrl?.abort();
		this.more = false;
		this.hasMore = false;
	}
	/** Abort and forget every page (the next open starts again). */
	clear() {
		this.abort();
		this.items = [];
		this.total = undefined;
		this.loading = this.failed = false;
	}
	/** Load the first page for `query`. Resolves to `false` when a newer request superseded it. */
	start(query: string) {
		this.abort();
		this.#query = query;
		this.failed = false;
		return this.#fetch(true);
	}
	/** Load the next page, when there is one and nothing is loading. */
	next() {
		if (this.hasMore && !this.more && !this.loading && !this.failed) void this.#fetch(false);
	}
	/** Ask again for the page that failed. */
	retry() {
		if (!this.failed) return;
		this.failed = false;
		void this.#fetch(this.#failedFirst);
	}

	async #fetch(first: boolean): Promise<boolean> {
		const c = (this.#ctrl = new AbortController());
		if (first) this.loading = true;
		else this.more = true;
		const page: LoadPage = first ? { offset: 0 } : { cursor: this.#cursor, offset: this.#offset };
		try {
			const u = unwrapLoad(await this.#source()(this.#query, c.signal, page));
			if (c.signal.aborted) return false;
			if (first) { this.#seen.clear(); this.#offset = 0; }
			this.#offset += flatten<Option, OptionGroup>(u.options).length;
			// a later page keeps only what is new: an overlapping page (or a loader that ignores the page) adds nothing twice
			const fresh = first ? u.options : filterEntries<Option, OptionGroup>(u.options, (o) => !this.#seen.has(String(o.value)));
			const opts = flatten<Option, OptionGroup>(fresh);
			for (const o of opts) this.#seen.add(String(o.value));
			this.items = first ? fresh : [...this.items, ...fresh];
			this.total = u.total;
			this.#cursor = u.nextCursor;
			this.hasMore = (first || opts.length > 0) && (u.nextCursor !== undefined || (u.total !== undefined && u.total > this.#offset));
			if (first) this.paged = this.hasMore;
			this.#loaded(opts);
		} catch {
			if (c.signal.aborted) return false;
			if (first) { this.items = []; this.total = undefined; }
			this.failed = true;
			this.#failedFirst = first;
			this.hasMore = false;
		}
		this.loading = this.more = false;
		return true;
	}
}

/**
 * Ask `resolve` once, in one batch, for the labels of the `values` that `has` does not know and that were not asked for before, and hand
 * each answer to `set`. A failed lookup is not retried for the same values (they keep showing the raw value).
 */
export function resolveMissing(values: string[], has: (v: string) => boolean, asked: Set<string>, resolve: (values: string[]) => Promise<Option[]>, set: (o: Option) => void) {
	const missing = values.filter((v) => !has(v) && !asked.has(v));
	if (!missing.length) return;
	for (const v of missing) asked.add(v);
	resolve(missing).then((opts) => { for (const o of opts) set(o); }, () => {});
}
