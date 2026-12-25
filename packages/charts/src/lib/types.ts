export type Series = {
	name: string;
	values: (number | null)[];
	/**
	 * Overrides the series' palette slot. A CSS colour or `var(--…)` that passes `safeColor` (from `@ruckc/truss-ui`; anything else is ignored), used for its line, area, bars,
	 * legend swatch and tooltip swatch. Custom colours bypass the validated colour-blind-safe palette,
	 * so you are responsible for contrast and for keeping series distinguishable from each other.
	 */
	color?: string;
};
export type LegendItem = { name: string; color: string; hidden?: boolean };
export type ScatterPoint = { x: number; y: number; size?: number; group?: string; label?: string };
/** Shaded envelope for `LineChart`: `lo`/`hi` align with `x` by index, `null` leaves a gap. */
export type Band = { lo: (number | null)[]; hi: (number | null)[]; color?: string; label?: string };
/**
 * An emphasised, labelled line across a chart. `axis: 'y'` (default) is horizontal, at a y value. `axis: 'x'` is vertical, at an x
 * value (a number, or a Date when `x` holds Dates); it is drawn only inside the x domain (it does not widen it).
 */
export type ReferenceLine = { value: number; label?: string; axis?: 'y' } | { value: number | Date; label?: string; axis: 'x' };
/** One visible series at `LineChart`'s `cursor`: its interpolated raw `value` (`null` inside a gap) and its colour. */
export type CursorValue = { series: string; value: number | null; color: string };
/**
 * What `onselect` reports when a bar, point, slice, histogram bin or line position is clicked, or activated with
 * Enter / Space from the keyboard focus. `index` and `value` are always set; the rest depends on the chart:
 * - `BarChart`: `category` and `series` of the bar, `index` = the category's index, `value` = the raw value.
 * - `LineChart`: `x` (a Date when `x` holds Dates) and `index` of the nearest x, `series` = the series whose point
 *   is nearest the pointer (the first visible series with a value, from the keyboard), `value` = its raw value.
 * - `ScatterChart`: `index` into `points`, `x`, `y` (also `value`), `group` and `label` of the point.
 * - `DonutChart`: `category` = the slice name, `index` into `slices` (the folded "Other" slice reports the index
 *   it takes in the chart, 7), `value` = the slice value.
 * - `Histogram`: `index` of the bin, `x0` / `x1` = its range, `x` = `x0`, `value` = its count. On a time axis `x` is a Date and `x0` / `x1`
 *   are epoch ms.
 */
export type ChartSelection = {
	index: number;
	value: number;
	series?: string;
	category?: string;
	x?: number | Date;
	y?: number;
	group?: string;
	label?: string;
	x0?: number;
	x1?: number;
};
