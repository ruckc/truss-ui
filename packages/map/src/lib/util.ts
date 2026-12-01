import type OLMap from 'ol/Map.js';
import { labelFor } from './labels.js';
import { prefersReducedMotion } from '@ruckc/truss-ui';

export * from './style.js';
export * from './points.js';
export * from './basemaps.js';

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

const UNIT_NAMES: Record<string, [string, string]> = {
	km: ['kilometre', 'kilometres'], m: ['metre', 'metres'], cm: ['centimetre', 'centimetres'],
	mi: ['mile', 'miles'], ft: ['foot', 'feet'], in: ['inch', 'inches']
};

/** The scale's spoken texts, in English: `ScaleBar` carries them as keys of its own labels (the component name is `ScaleBar`). */
export const SCALE_DEFAULTS = {
	/** A length with its unit's name (`unit` is the symbol: km, m, cm, mi, ft, in), singular for 1. */
	unit: (unit: string, value: number): string => `${value} ${UNIT_NAMES[unit][value === 1 ? 0 : 1]}`,
	/** The representative fraction (`denominator` formatted): `1 to 24,000`. */
	ratio: (denominator: string): string => `1 to ${denominator}`
};

/** A scale bar's length in words for assistive technology, e.g. `1 mile`, `2 kilometres`. `unit` is the component's resolved text; without it the app-wide one (`configureLabels`) or the English one applies. */
export function describeSegment(s: ScaleSegment, unit: (unit: string, value: number) => string = labelFor('ScaleBar', 'unit', SCALE_DEFAULTS.unit)): string {
	return unit(s.unit, s.value);
}

/** OGC standard rendering pixel: 0.28 mm. OpenLayers resolutions are per CSS pixel, so devicePixelRatio does not change the ratio. */
export const PIXEL_MM = 0.28;

/** `n` rounded to `sig` significant figures. */
export function roundSig(n: number, sig: number): number {
	const p = 10 ** (Math.floor(Math.log10(n)) - sig + 1);
	return Math.round(n / p) * p;
}

/** The representative fraction's denominator (`24000` for 1 : 24,000) for a view resolution in metres per CSS pixel, to 2 significant figures. */
export function scaleRatio(metersPerPx: number): number {
	return Math.max(1, Math.round(roundSig(metersPerPx / (PIXEL_MM / 1000), 2)));
}

export function formatRatio(denominator: number): string {
	return `1 : ${denominator.toLocaleString('en-US')}`;
}

/** The representative fraction in words, e.g. `1 to 24,000`; `ratio` is the component's resolved text (see `describeSegment`). */
export function describeRatio(denominator: number, ratio: (denominator: string) => string = labelFor('ScaleBar', 'ratio', SCALE_DEFAULTS.ratio)): string {
	return ratio(denominator.toLocaleString('en-US'));
}

export type ScaleTick = { label: string; pos: number };

/** A tick value as text: quarters and halves as fractions, otherwise a plain number. */
export function tickLabel(v: number): string {
	return v === 0.75 ? '¾' : formatNice(Math.round(v * 1000) / 1000);
}

const LABEL_PX = 6.5; // average glyph width at --tr-text-xs
const LABEL_GAP = 6;

/** Whether labels centred on ticks `segPx` apart stay clear of each other. */
export function ticksFit(labels: string[], segPx: number): boolean {
	return labels.every((l, i) => i === 0 || ((l.length + labels[i - 1].length) / 2) * LABEL_PX + LABEL_GAP <= segPx);
}

/** Ticks for a segmented bar: 4 segments if their labels fit at the bar's width, else 2. `pos` runs 0 to 1; only the last label carries the unit. */
export function scaleTicks(seg: ScaleSegment): { count: number; ticks: ScaleTick[] } {
	const build = (count: number) => Array.from({ length: count + 1 }, (_, i) => {
		const t = tickLabel((seg.value * i) / count);
		return { label: i === count ? `${t} ${seg.unit}` : t, pos: i / count };
	});
	const four = build(4);
	return ticksFit(four.map((t) => t.label), seg.width / 4) ? { count: 4, ticks: four } : { count: 2, ticks: build(2) };
}

export type Rect = { left: number; top: number; right: number; bottom: number };

/** The corner region a control is anchored to: from the map corner it sits in to the control's far edges. `none` (custom placement) is just the control's box. */
export function cornerZone(area: Rect, box: Rect, position: ControlPosition): Rect {
	if (position === 'none') return box;
	const right = position.endsWith('right');
	const bottom = position.startsWith('bottom');
	return { left: right ? box.left : area.left, right: right ? area.right : box.right, top: bottom ? box.top : area.top, bottom: bottom ? area.bottom : box.bottom };
}

/** Distance from a point to a rect (0 inside it). */
export function rectDistance(r: Rect, x: number, y: number): number {
	return Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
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

/** A camera move's duration in ms: 0 under reduced motion (the view jumps instead of panning or zooming), else `ms`. */
export function moveMs(ms: number): number {
	return prefersReducedMotion() ? 0 : ms;
}

/** Report whether the primary pointer is coarse (touch), now and when it changes. Returns the unsubscribe. */
export function watchCoarse(cb: (coarse: boolean) => void): () => void {
	const mq = matchMedia('(pointer: coarse)');
	const on = () => cb(mq.matches);
	on();
	mq.addEventListener('change', on);
	return () => mq.removeEventListener('change', on);
}

/**
 * #331: how far a point's rendered marker reaches from its centre, in px: the largest image over the feature's resolved OpenLayers styles
 * (a circle or shape's radius plus half its stroke, else half an icon's height), times its scale. Undefined when no style draws an image.
 */
export function markerReach(styles: unknown): number | undefined {
	let out: number | undefined;
	for (const s of [styles].flat() as any[]) {
		const img = s?.getImage?.();
		if (!img) continue;
		const r = typeof img.getRadius === 'function' ? img.getRadius() + (img.getStroke()?.getWidth() ?? 0) / 2 : (img.getSize()?.[1] ?? 0) / 2;
		out = Math.max(out ?? 0, r * Math.abs(img.getScaleArray()[1]));
	}
	return out;
}
