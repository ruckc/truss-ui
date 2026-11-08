import type OLMap from 'ol/Map.js';

/** Where a standalone control sits inside its (positioned) parent. `none` leaves placement to you. */
export type ControlPosition = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'none';
export type ScaleUnit = 'metric' | 'imperial';
/** Compass heading-up state: `off`, `active` (following the device), `denied` (permission refused) or `unavailable` (no orientation sensor API). */
export type HeadingStatus = 'off' | 'active' | 'denied' | 'unavailable';

export type ScaleSegment = { unit: string; value: number; label: string; width: number };

const LADDER: Record<ScaleUnit, [string, number][]> = {
	metric: [['km', 1000], ['m', 1], ['cm', 0.01]],
	imperial: [['mi', 1609.344], ['ft', 0.3048], ['in', 0.0254]]
};

/** The largest "nice" length that is at most `max`: 1, 2 or 5 times a power of ten, or the fractions ¼ and ½. */
export function niceLength(max: number): number {
	const k = Math.max(0, Math.floor(Math.log10(max)));
	for (const s of [5, 2, 1, 0.5, 0.25]) if (s * 10 ** k <= max) return s * 10 ** k;
	return 0.25;
}

/** 0.25 and 0.5 read as ¼ and ½; everything else as a plain number. */
export function formatNice(n: number): string {
	return n === 0.25 ? '¼' : n === 0.5 ? '½' : String(n);
}

/** One scale bar for a unit system: picks the unit (km/m/cm or mi/ft/in) and a nice length that fits `maxPx`. */
export function scaleSegment(metersPerPx: number, maxPx: number, system: ScaleUnit): ScaleSegment {
	const maxM = metersPerPx * maxPx;
	const ladder = LADDER[system];
	const [unit, f] = ladder.find(([, factor]) => maxM / factor >= 0.25) ?? ladder[ladder.length - 1];
	const value = niceLength(maxM / f);
	return { unit, value, label: `${formatNice(value)} ${unit}`, width: (value * f) / metersPerPx };
}

const VIEW_EVENTS = ['change:center', 'change:resolution', 'change:rotation'];

/** Call `cb` now and whenever the map's view moves, zooms or rotates (also across `map.setView`). Returns the unsubscribe. */
export function watchView(map: OLMap, cb: () => void): () => void {
	let view: any = map.getView();
	const on = () => { for (const t of VIEW_EVENTS) view.on(t, cb); };
	const off = () => { for (const t of VIEW_EVENTS) view.un(t, cb); };
	const swap = () => { off(); view = map.getView(); on(); cb(); };
	on();
	map.on('change:view', swap);
	cb();
	return () => { off(); map.un('change:view', swap); };
}

/** Report whether the primary pointer is coarse (touch), now and when it changes. Returns the unsubscribe. */
export function watchCoarse(cb: (coarse: boolean) => void): () => void {
	const mq = matchMedia('(pointer: coarse)');
	const on = () => cb(mq.matches);
	on();
	mq.addEventListener('change', on);
	return () => mq.removeEventListener('change', on);
}
