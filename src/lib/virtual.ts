/**
 * Pure window math for `VirtualList` (and anything else that renders only the rows in view).
 *
 * An `offsets` array has `count + 1` entries: `offsets[i]` is the top of row `i` and the last entry is the total height.
 */

/** Cumulative row tops for `count` rows; `heightOf(i)` is the (measured or estimated) height of row `i`. */
export function prefixOffsets(count: number, heightOf: (i: number) => number): Float64Array {
	const out = new Float64Array(Math.max(0, count) + 1);
	for (let i = 0; i < count; i++) out[i + 1] = out[i] + heightOf(i);
	return out;
}

/** The row that contains the pixel `y` (clamped to the first and last row); `-1` when there are no rows. */
export function indexAt(offsets: ArrayLike<number>, y: number): number {
	const n = offsets.length - 1;
	if (n <= 0) return -1;
	let lo = 0;
	let hi = n - 1;
	while (lo < hi) {
		const mid = (lo + hi + 1) >> 1;
		if (offsets[mid] <= y) lo = mid;
		else hi = mid - 1;
	}
	return lo;
}

/** The half-open range `[start, end)` of rows to render for a viewport, with `overscan` extra rows on each side. */
export function visibleRange(offsets: ArrayLike<number>, scrollTop: number, viewHeight: number, overscan: number): { start: number; end: number } {
	const n = offsets.length - 1;
	if (n <= 0) return { start: 0, end: 0 };
	const top = Math.max(0, scrollTop);
	const first = indexAt(offsets, top);
	const last = indexAt(offsets, top + Math.max(0, viewHeight));
	return { start: Math.max(0, first - overscan), end: Math.min(n, last + 1 + overscan) };
}

export type ScrollAlign = 'start' | 'center' | 'end' | 'nearest';

/** The `scrollTop` that brings row `index` into view with the given alignment, clamped to the scrollable range. */
export function scrollTopFor(offsets: ArrayLike<number>, index: number, align: ScrollAlign, scrollTop: number, viewHeight: number): number {
	const n = offsets.length - 1;
	if (n <= 0) return 0;
	const i = Math.min(Math.max(0, index), n - 1);
	const top = offsets[i];
	const bottom = offsets[i + 1];
	const max = Math.max(0, offsets[n] - viewHeight);
	let next = scrollTop;
	if (align === 'start') next = top;
	else if (align === 'end') next = bottom - viewHeight;
	else if (align === 'center') next = top + (bottom - top) / 2 - viewHeight / 2;
	else if (top < scrollTop) next = top;
	else if (bottom > scrollTop + viewHeight) next = bottom - viewHeight;
	return Math.min(max, Math.max(0, next));
}

/** The rows to mount: the visible window plus any `keep` rows (focus, the active descendant) outside it, in document order. */
export function renderedIndices(start: number, end: number, count: number, keep: (number | undefined)[]): number[] {
	const extra = [...new Set(keep.filter((k): k is number => k != null && k >= 0 && k < count && (k < start || k >= end)))].sort((a, b) => a - b);
	const out = extra.filter((k) => k < start);
	for (let i = start; i < end; i++) out.push(i);
	for (const k of extra) if (k >= end) out.push(k);
	return out;
}
