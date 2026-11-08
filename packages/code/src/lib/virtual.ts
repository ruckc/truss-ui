/** Start offsets of `count` rows, plus the total height as the last entry (`count + 1` numbers). */
export function offsets(count: number, heightOf: (i: number) => number): Float64Array {
	const out = new Float64Array(count + 1);
	for (let i = 0; i < count; i++) out[i + 1] = out[i] + heightOf(i);
	return out;
}

/** The row that contains vertical position `y`: the last row starting at or before it. */
export function rowAt(offs: Float64Array, y: number): number {
	const count = offs.length - 1;
	let lo = 0, hi = count - 1;
	while (lo < hi) {
		const mid = (lo + hi + 1) >> 1;
		if (offs[mid] <= y) lo = mid; else hi = mid - 1;
	}
	return lo;
}

/** Rows `[from, to)` to draw for a viewport of `height` scrolled to `top`, with `overscan` extra rows on each side. */
export function windowOf(offs: Float64Array, top: number, height: number, overscan: number): [number, number] {
	const count = offs.length - 1;
	if (!count) return [0, 0];
	return [Math.max(0, rowAt(offs, top) - overscan), Math.min(count, rowAt(offs, top + height) + 1 + overscan)];
}

export type Lane = 'del' | 'add' | 'moved' | 'note';
export const LANES: Lane[] = ['del', 'add', 'moved', 'note'];

/** A stretch of the overview ruler: `from`..`to` are percentages of its height. */
export interface Run { lane: Lane; from: number; to: number }

/**
 * Turns marks (`at` is 0 to 1 down the whole diff) into drawable runs: the ruler is cut into `buckets` slices, every slice with at least
 * one mark of a lane is filled for that lane, and neighbouring filled slices join. Thousands of changes become a few dozen elements.
 */
export function rulerRuns(marks: { at: number; lane: Lane }[], buckets = 200): Run[] {
	const on = new Map<Lane, Uint8Array>(LANES.map((l) => [l, new Uint8Array(buckets)]));
	for (const m of marks) on.get(m.lane)![Math.min(buckets - 1, Math.max(0, Math.floor(m.at * buckets)))] = 1;
	const out: Run[] = [];
	for (const lane of LANES) {
		const b = on.get(lane)!;
		for (let i = 0; i < buckets; ) {
			if (!b[i]) { i++; continue; }
			let j = i;
			while (j < buckets && b[j]) j++;
			out.push({ lane, from: (i / buckets) * 100, to: (j / buckets) * 100 });
			i = j;
		}
	}
	return out;
}
