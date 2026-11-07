export type Series = { name: string; values: (number | null)[] };
export type LegendItem = { name: string; color: string; hidden?: boolean };
export type ScatterPoint = { x: number; y: number; size?: number; group?: string; label?: string };
