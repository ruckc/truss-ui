import { breakX, chartScale, ruler, RULER_FONT, Zone, type TimeScale } from './time.js';
import type { NetworkEntity, NetworkLink, NetworkTimeScale, NetworkTimeTick, TimeAxis } from './types.js';

/**
 * The public time scale (truss-ui#461): the chart's own mapping and ruler (time.ts), wrapped for apps. The chart builds its scale from the
 * same `chartScale`, and reports it through the same wrapper, so an app's scale and the chart's cannot drift apart.
 */

export type TimeScaleOptions = {
	/** IANA zone for ticks and labels (default the browser's), as the chart's `timeZone`. */
	timeZone?: string;
	/**
	 * Width of a ruler label in pixels, which decides the tick step and which labels are dropped so none overlap. Default: the text at 11px
	 * in the page's sans-serif (an estimate without a DOM). Pass one in the chart's font to thin exactly as its ruler does; the chart's own
	 * scale (`ontimescale`, `timeScale()`) already measures in it.
	 */
	measure?: (text: string) => number;
};

let ctx: CanvasRenderingContext2D | null | undefined;
/** The default label measure: a canvas in the page's sans-serif at the ruler's size, or an estimate where there is no DOM (SSR). */
export function defaultMeasure(text: string): number {
	if (ctx === undefined) ctx = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
	if (!ctx) return text.length * RULER_FONT * 0.6;
	ctx.font = `${RULER_FONT}px sans-serif`;
	return ctx.measureText(text).width;
}

/** Wraps an internal mapping for apps; `measure` is read at each `ticks` call (the chart's font can change after mounting). */
export function publicScale(s: TimeScale, zone: Zone, measure: () => (text: string) => number): NetworkTimeScale {
	const breaks = s.breaks.map((i) => Object.freeze({ x: breakX(s, i), from: s.times[i], to: s.times[i + 1] }));
	return Object.freeze({
		mode: s.mode,
		origin: s.origin,
		scale: s.scale,
		timeZone: zone.name,
		times: Object.freeze(Array.from(s.times)),
		breaks: Object.freeze(breaks),
		x: (t: number) => s.x(t),
		t: (x: number) => s.t(x),
		ticks(x0: number, x1: number, pxPerUnit: number): NetworkTimeTick[] {
			if (![x0, x1, pxPerUnit].every(Number.isFinite) || pxPerUnit <= 0) return [];
			const [a, b] = x0 <= x1 ? [x0, x1] : [x1, x0];
			// the ruler of a view whose left edge is at `a`, `pxPerUnit` the zoom: what the chart draws for that view
			const r = ruler(s, zone, { x: a, zoom: pxPerUnit, width: (b - a) * pxPerUnit }, measure());
			return r.ticks.map((k) => ({ t: k.t, x: s.x(k.t), label: k.label, width: k.width }));
		}
	});
}

/**
 * The time scale a chart with this `timeAxis` and these items uses: time ⇄ x in chart units (zoom 1), its origin, scale and mode, the breaks
 * of an ordered axis, and the ruler's ticks and labels for any range and zoom, in `timeZone`. Give it the chart's entities and links (only
 * their times count) and the chart's `timeZone`.
 */
export function timeScale(timeAxis: TimeAxis, items: { entities?: readonly NetworkEntity[]; links?: readonly NetworkLink[] }, options: TimeScaleOptions = {}): NetworkTimeScale {
	const axis: TimeAxis = timeAxis && typeof timeAxis === 'object' ? timeAxis : { mode: 'proportional' };
	const measure = typeof options.measure === 'function' ? options.measure : defaultMeasure;
	return publicScale(chartScale(axis, items?.entities ?? [], items?.links ?? []).scale, new Zone(options.timeZone), () => measure);
}
