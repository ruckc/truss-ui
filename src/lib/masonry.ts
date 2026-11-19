/** Pure placement for `Masonry`: put each item in the shortest column. */

export type MasonryPlacement = { column: number; top: number; height: number };

/** How many columns fit `width` when each is at least `minColumnWidth` wide with `gap` between them. */
export function columnCount(width: number, minColumnWidth: number, gap: number): number {
	if (!(width > 0)) return 1;
	return Math.max(1, Math.floor((width + gap) / (Math.max(1, minColumnWidth) + gap)));
}

/**
 * Place items, in order, each into the currently shortest column (the leftmost on a tie), so the reading order stays close to the
 * source order. `heights[i]` is the measured height of item `i`; `gap` is the vertical space after each item.
 * Returns the placement of each item and the height of the tallest column.
 */
export function placeMasonry(heights: number[], columns: number, gap: number): { items: MasonryPlacement[]; height: number } {
	const cols = Math.max(1, Math.floor(columns));
	const bottoms = new Array<number>(cols).fill(0);
	const items = heights.map((h) => {
		let c = 0;
		for (let k = 1; k < cols; k++) if (bottoms[k] < bottoms[c]) c = k;
		const p = { column: c, top: bottoms[c], height: h };
		bottoms[c] += h + gap;
		return p;
	});
	return { items, height: heights.length ? Math.max(...bottoms) - gap : 0 };
}
