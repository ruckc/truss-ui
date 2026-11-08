/** Fetches the full text of a file for one side of a diff. */
export type LoadText = (path: string, side: 'old' | 'new') => Promise<string>;

/**
 * Wraps a loader so each path and side is fetched once: later calls (and calls made while the first is still running) share its result.
 * A failed fetch is forgotten, so asking again retries.
 */
export function cachedLoader(load: LoadText): LoadText {
	const seen = new Map<string, Promise<string>>();
	return (path, side) => {
		const key = `${side}:${path}`;
		let p = seen.get(key);
		if (!p) {
			p = load(path, side);
			seen.set(key, p);
			p.catch(() => seen.delete(key));
		}
		return p;
	};
}
