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
