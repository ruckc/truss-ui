export type Series = {
	name: string;
	values: (number | null)[];
	/**
	 * Overrides the series' palette slot. Any CSS colour or `var(--…)`, used for its line, area, bars,
	 * legend swatch and tooltip swatch. Custom colours bypass the validated colour-blind-safe palette,
	 * so you are responsible for contrast and for keeping series distinguishable from each other.
	 */
	color?: string;
};
export type LegendItem = { name: string; color: string; hidden?: boolean };
export type ScatterPoint = { x: number; y: number; size?: number; group?: string; label?: string };
/** Shaded envelope for `LineChart`: `lo`/`hi` align with `x` by index, `null` leaves a gap. */
export type Band = { lo: (number | null)[]; hi: (number | null)[]; color?: string; label?: string };
export type ReferenceLine = { value: number; label?: string; axis?: 'y' };
