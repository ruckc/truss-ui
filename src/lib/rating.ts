/** Pure helpers behind `Rating`. */

/** Round `v` to the nearest multiple of `step` and keep it inside `0..max`. Not a number becomes 0. */
export function clampRating(v: number, max: number, step: number): number {
	if (!Number.isFinite(v)) return 0;
	return Math.min(max, Math.max(0, Math.round(Math.round(v / step) * step * 1000) / 1000));
}

/**
 * The value under a pointer: `fraction` is how far across the whole row of stars it is (0 = left edge, 1 = right edge).
 * A step of 1 picks the whole star under the pointer, 0.5 splits each star into halves. Never below one step.
 */
export function ratingFromFraction(fraction: number, max: number, step: number): number {
	const f = Math.min(1, Math.max(0, fraction));
	return clampRating(Math.max(step, Math.ceil(f * max / step - 1e-9) * step), max, step);
}

/** The value after a key press, or null when the key is not ours. In a right-to-left row Left and Right swap. */
export function ratingKey(key: string, value: number, max: number, step: number, rtl = false): number | null {
	const flip = rtl ? -1 : 1;
	switch (key) {
		case 'ArrowRight': return clampRating(value + flip * step, max, step);
		case 'ArrowUp': return clampRating(value + step, max, step);
		case 'ArrowLeft': return clampRating(value - flip * step, max, step);
		case 'ArrowDown': return clampRating(value - step, max, step);
		case 'Home': return 0;
		case 'End': return max;
		case 'PageUp': return clampRating(value + 1, max, step);
		case 'PageDown': return clampRating(value - 1, max, step);
		default: return null;
	}
}

/** How much of star `index` (0-based) is filled for `value`: 0, a fraction, or 1. */
export function starFill(value: number, index: number): number {
	return Math.min(1, Math.max(0, value - index));
}

/** Spoken value: `3.5 of 5`. */
export function ratingText(value: number, max: number): string {
	return `${value} of ${max}`;
}
