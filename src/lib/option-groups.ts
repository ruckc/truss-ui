/** Shared helpers for option lists that may contain groups (`{ group, options }`, or `{ label, options }`) among plain options. */

type Opt = { label: string; disabled?: boolean };
export type GroupOf<O> = { options: O[]; disabled?: boolean; group?: string; label?: string };
/** What a list renders: a group (with its options) or one ungrouped option, each option with its index in the flat, filtered list (keyboard order). */
export type Section<O> = { group?: string; gi: number; items: { o: O; i: number }[] };

export const isGroup = <O, G extends GroupOf<O> = GroupOf<O>>(e: O | G): e is G => 'options' in (e as object);

const withGroupState = <O extends Opt>(g: { options: O[]; disabled?: boolean }) => (g.disabled ? g.options.map((o) => ({ ...o, disabled: true })) : g.options);

/** Keep the options `keep` accepts (a group's `disabled` is applied to its options); a group left empty is dropped. */
export function filterEntries<O extends Opt, G extends GroupOf<O> = GroupOf<O>>(entries: (O | G)[], keep: (o: O) => boolean): (O | G)[] {
	const out: (O | G)[] = [];
	for (const e of entries) {
		if (!isGroup(e)) { if (keep(e)) out.push(e); continue; }
		const options = withGroupState(e).filter(keep);
		if (options.length) out.push({ ...e, options, disabled: undefined } as G);
	}
	return out;
}

/** Every option in display order, groups flattened. */
export const flatten = <O extends Opt, G extends GroupOf<O> = GroupOf<O>>(entries: (O | G)[]): O[] => entries.flatMap((e) => (isGroup(e) ? withGroupState(e) : [e]));

/** Entries as render sections; `i` counts options only, so a group heading never takes an index. */
export function sectionsOf<O extends Opt, G extends GroupOf<O> = GroupOf<O>>(entries: (O | G)[]): Section<O>[] {
	let i = 0;
	return entries.map((e, gi) => (isGroup(e)
		? { group: e.group ?? e.label, gi, items: withGroupState(e).map((o) => ({ o, i: i++ })) }
		: { gi, items: [{ o: e, i: i++ }] })).filter((s) => s.items.length);
}

/**
 * What a `loadOptions` loader may return: the entries, or `{ options, total, nextCursor }`. `total` is how many entries match in all (the
 * list then reads "Showing 50 of 1,240"); a `nextCursor`, or a `total` above what has loaded, means more pages follow (#333).
 */
export type LoadResult<E> = E[] | { options: E[]; total?: number; nextCursor?: unknown };
/** Where the next page starts: the first page gets `{ offset: 0 }`, later ones the previous page's `nextCursor` and the number of options loaded so far. */
export type LoadPage = { cursor?: unknown; offset: number };

/** The entries, the optional server total and the cursor of the next page of a loader result. */
export const unwrapLoad = <E>(r: LoadResult<E>): { options: E[]; total?: number; nextCursor?: unknown } =>
	(Array.isArray(r) ? { options: r } : { options: r.options, total: r.total, nextCursor: r.nextCursor });
