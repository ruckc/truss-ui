import type { NetworkEntity, NetworkLink, TimeAxis, TimeValue } from './types.js';

/**
 * The time axis (truss-ui#447 P2): time ⇄ x, calendar ticks in a time zone, and the ruler's labels. Pure (Intl aside): the scene, the
 * renderer, hit testing, layout, the exports and the editor all go through it, so a time is placed the same way everywhere.
 */

export const SECOND = 1000;
export const MINUTE = 60 * SECOND;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;
/** The range a Date holds (±100,000,000 days): a time outside it cannot be formatted, so it counts as no time. */
export const TIME_MAX = 8.64e15;
/** Chart units the chart's time span takes by default (proportional). */
export const DEFAULT_SPAN_UNITS = 2000;
/** Chart units between consecutive times by default (ordered). */
export const DEFAULT_GAP_UNITS = 120;
/** A gap between consecutive times this many times the median gap is collapsed visibly (ordered): a break marker shows it. */
export const BREAK_RATIO = 3;
/** Height of the ruler band, in CSS pixels (and chart units in an export). */
export const RULER_H = 28;
/** Least room between two ruler labels, in pixels. */
export const LABEL_GAP = 12;
/** The ruler's label font size. */
export const RULER_FONT = 11;

/** A usable time: a finite number of epoch milliseconds a Date can hold. */
export const validTime = (t: unknown): t is number => typeof t === 'number' && Number.isFinite(t) && Math.abs(t) <= TIME_MAX;

/** A time axis's mapping for one chart. */
export type TimeScale = {
	mode: 'proportional' | 'ordered';
	/** Units per millisecond (proportional), or units between consecutive distinct times (ordered). */
	scale: number;
	/** The time at x = 0. */
	origin: number;
	/** Ordered: the chart's distinct times, ascending. Empty in proportional mode. */
	times: Float64Array;
	/** Ordered: the (lower) median gap between consecutive times (a day when there are fewer than two): the rate beyond the first and last. */
	gap: number;
	/** Ordered: indices `i` whose gap to `times[i + 1]` is collapsed visibly (over BREAK_RATIO times the median gap), ascending. */
	breaks: number[];
	/** The earliest and latest time in the chart (NaN for none). */
	min: number;
	max: number;
	x(t: number): number;
	t(x: number): number;
	/** Ordered: the fractional index of a time among `times` (extrapolated at `gap` beyond either end). Proportional: days from the origin. */
	index(t: number): number;
};

/** Times found in a chart, and how many present ones were unusable (not finite, or out of range). */
export type ChartTimes = { times: number[]; bad: string[] };

/**
 * The times a chart places: events' starts (and, proportional, their ends), theme lines' bounds and link ends' `t`. Values that are present
 * but unusable are reported by item id in `bad` (the item is then placed as untimed).
 */
export function chartTimes(entities: readonly (NetworkEntity | null | undefined)[], links: readonly (NetworkLink | null | undefined)[], mode: TimeAxis['mode']): ChartTimes {
	const times: number[] = [];
	const bad: string[] = [];
	// absent is fine (an event without a start keeps its own x); present and unusable is reported
	const take = (id: string, v: unknown) => {
		if (validTime(v)) times.push(v);
		else if (v !== undefined) bad.push(id);
	};
	for (const e of entities) {
		if (!e) continue;
		if (e.kind === 'event') {
			take(e.id, e.start);
			if (mode === 'proportional') take(e.id, e.end);
			else if (e.end !== undefined && !validTime(e.end)) bad.push(e.id);
		} else if (e.kind === 'themeline') {
			take(e.id, e.start);
			take(e.id, e.end);
		}
	}
	for (const l of links) {
		if (!l) continue;
		for (const end of [l.from, l.to]) if (end && typeof end === 'object') take(l.id, end.t);
	}
	return { times, bad };
}

const positive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

/** The mapping of a time axis for a chart's times (in any order, duplicates and all; unusable values are skipped). */
export function timeScale(axis: TimeAxis, input: readonly number[]): TimeScale {
	const mode = axis.mode === 'ordered' ? 'ordered' : 'proportional';
	let min = Infinity;
	let max = -Infinity;
	for (const t of input) {
		if (!validTime(t)) continue;
		if (t < min) min = t;
		if (t > max) max = t;
	}
	const any = min <= max;
	if (!any) min = max = NaN;
	if (mode === 'proportional') {
		const span = any ? max - min : 0;
		const scale = positive(axis.scale) ? axis.scale : DEFAULT_SPAN_UNITS / (span > 0 ? span : DAY);
		const origin = validTime(axis.origin) ? axis.origin : any ? min : 0;
		return { mode, scale, origin, times: new Float64Array(0), gap: DAY, breaks: [], min, max, x: (t) => (t - origin) * scale, t: (x) => x / scale + origin, index: (t) => (t - origin) / DAY };
	}
	const sorted = Float64Array.from(input.filter(validTime)).sort();
	let n = 0;
	for (let i = 0; i < sorted.length; i++) if (i === 0 || sorted[i] !== sorted[n - 1]) sorted[n++] = sorted[i];
	const times = sorted.slice(0, n);
	const gaps = Array.from({ length: Math.max(0, n - 1) }, (_, i) => times[i + 1] - times[i]);
	// the lower median: with two gaps, the smaller (a long gap among few is still a gap)
	const median = gaps.length ? [...gaps].sort((a, b) => a - b)[(gaps.length - 1) >> 1] : DAY;
	// distinct times: every gap is positive
	const gap = median;
	const breaks = gaps.flatMap((g, i) => (g > BREAK_RATIO * gap ? [i] : []));
	const scale = positive(axis.scale) ? axis.scale : DEFAULT_GAP_UNITS;
	/** The fractional index of a time among the distinct times (extrapolated at the median gap beyond either end). */
	const index = (t: number): number => {
		if (!n) return (t - (validTime(axis.origin) ? axis.origin : 0)) / gap;
		if (t <= times[0]) return (t - times[0]) / gap;
		if (t >= times[n - 1]) return n - 1 + (t - times[n - 1]) / gap;
		let lo = 0;
		let hi = n - 1;
		while (hi - lo > 1) {
			const mid = (lo + hi) >> 1;
			if (times[mid] <= t) lo = mid;
			else hi = mid;
		}
		return lo + (t - times[lo]) / (times[lo + 1] - times[lo]);
	};
	const timeAt = (k: number): number => {
		if (!n) return k * gap + (validTime(axis.origin) ? axis.origin : 0);
		if (k <= 0) return times[0] + k * gap;
		if (k >= n - 1) return times[n - 1] + (k - (n - 1)) * gap;
		const i = Math.floor(k);
		return times[i] + (k - i) * (times[i + 1] - times[i]);
	};
	const origin = validTime(axis.origin) ? axis.origin : n ? times[0] : 0;
	const o = index(origin);
	return { mode, scale, origin, times, gap, breaks, min, max, x: (t) => (index(t) - o) * scale, t: (x) => timeAt(x / scale + o), index };
}

/** Whether two scales place every time alike (the scene lays timed items out again only when they do not). */
export function sameScale(a: TimeScale | null, b: TimeScale | null): boolean {
	if (!a || !b) return a === b;
	if (a.mode !== b.mode || a.scale !== b.scale || a.origin !== b.origin || a.times.length !== b.times.length) return false;
	for (let i = 0; i < a.times.length; i++) if (a.times[i] !== b.times[i]) return false;
	return true;
}

/** The x of a break marker between `times[i]` and `times[i + 1]` (ordered): halfway between them. */
export const breakX = (s: TimeScale, i: number) => (s.x(s.times[i]) + s.x(s.times[i + 1])) / 2;

/* ───────────── time zones ───────────── */

/** Wall-clock fields: year (astronomical: 0 is 1 BC), month 1–12, day, hour, minute, second, millisecond. */
export type Wall = [number, number, number, number, number, number, number];

/** The years whose every day a Date holds (the range ends part way through -271821 and 275760): calendar ticks stay inside them. */
export const YEAR_MIN = -271820;
export const YEAR_MAX = 275759;

/** A wall clock as if it were UTC (its "naive" milliseconds), for any year (Date.UTC maps 0–99 to the 1900s); NaN outside a Date's range. */
export function naive(y: number, mo: number, d = 1, h = 0, mi = 0, s = 0, ms = 0): number {
	const dt = new Date(0);
	dt.setUTCFullYear(y, mo - 1, d);
	dt.setUTCHours(h, mi, s, ms);
	return dt.getTime();
}
/** The wall-clock fields of naive milliseconds. */
export function wallOf(v: number): Wall {
	const d = new Date(v);
	return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds()];
}

const UTC = /^(utc|etc\/utc|etc\/gmt|gmt|z)$/i;

/** Stores a value in a memo, emptied first when it is full (the memos here are rebuilt quickly). */
function remember<K, V>(m: Map<K, V>, k: K, v: V, max: number): V {
	if (m.size >= max) m.clear();
	m.set(k, v);
	return v;
}

/**
 * An IANA time zone (the browser's when none is given or the name is not one the browser knows): wall clocks ⇄ instants, through Intl,
 * so calendar ticks fall on local midnights and month starts across DST changes.
 */
export class Zone {
	/** The zone as given and accepted, or undefined for the browser's. */
	readonly name: string | undefined;
	private parts: Intl.DateTimeFormat | null;
	private memo = new Map<number, number>();
	private formats = new Map<string, Intl.DateTimeFormat>();
	constructor(timeZone?: string) {
		let name: string | undefined;
		try {
			if (timeZone) new Intl.DateTimeFormat(undefined, { timeZone });
			name = timeZone || undefined;
		} catch {
			name = undefined;
		}
		this.name = name;
		const resolved = name ?? new Intl.DateTimeFormat().resolvedOptions().timeZone;
		this.parts = UTC.test(resolved) ? null : new Intl.DateTimeFormat('en-US', { timeZone: name, hourCycle: 'h23', era: 'short', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
	}
	private walls = new Map<number, number>();
	/** The wall clock of an instant, as naive milliseconds (NaN for a time a Date cannot hold, or a wall clock beyond one). Memoised. */
	wall(t: number): number {
		if (!validTime(t)) return NaN;
		if (!this.parts) return t;
		let v = this.walls.get(t);
		if (v !== undefined) return v;
		const f: Record<string, string> = {};
		for (const p of this.parts.formatToParts(t)) f[p.type] = p.value;
		const y = Number(f.year);
		const ms = ((t % SECOND) + SECOND) % SECOND;
		v = naive(f.era === 'BC' || f.era === 'B' ? 1 - y : y, Number(f.month), Number(f.day), Number(f.hour) % 24, Number(f.minute), Number(f.second), ms);
		return remember(this.walls, t, v, 8192);
	}
	/** The instant a wall clock (naive milliseconds) names; in a DST gap, the one an offset either side gives (ticks dedupe). */
	instant(v: number): number {
		if (!this.parts || !Number.isFinite(v)) return v;
		let t = this.memo.get(v);
		if (t !== undefined) return t;
		t = v - (this.wall(v) - v);
		const off = this.wall(t) - t;
		if (Number.isFinite(off) && off !== v - t) t = v - off;
		return remember(this.memo, v, t, 4096);
	}
	/** A formatter in this zone (cached by options). */
	format(opts: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
		const key = JSON.stringify(opts);
		let f = this.formats.get(key);
		if (!f) this.formats.set(key, (f = new Intl.DateTimeFormat(undefined, { ...opts, timeZone: this.name })));
		return f;
	}
}

/* ───────────── ticks ───────────── */

export type Unit = 'ms' | 'second' | 'minute' | 'hour' | 'day' | 'week' | 'month' | 'year';
/** A tick step: `n` of a calendar unit, and its shortest length in milliseconds (a DST day is 23 hours, February 28 days). */
export type Step = { unit: Unit; n: number; min: number };

const step = (unit: Unit, n: number, min: number): Step => ({ unit, n, min });
/** Every step the ruler uses, finest first. */
export const STEPS: readonly Step[] = [
	...[1, 10, 100].map((n) => step('ms', n, n)),
	...[1, 5, 15, 30].map((n) => step('second', n, n * SECOND)),
	...[1, 5, 15, 30].map((n) => step('minute', n, n * MINUTE)),
	...[1, 3, 6, 12].map((n) => step('hour', n, n * HOUR - (n > 1 ? HOUR : 0))),
	step('day', 1, 23 * HOUR),
	step('week', 1, 7 * DAY - HOUR),
	...[1, 3, 6].map((n) => step('month', n, n * 28 * DAY)),
	...[1, 2, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000].map((n) => step('year', n, n * 365 * DAY))
];

/** Milliseconds in one of a clock unit (second, minute, hour; ms), or 0 for a calendar unit (day and longer vary with DST and the calendar). */
const clockMs = (u: Unit) => (u === 'ms' ? 1 : u === 'second' ? SECOND : u === 'minute' ? MINUTE : u === 'hour' ? HOUR : 0);
/** Years a multiple of `n` within the range a Date holds. */
const yearIn = (y: number, n: number) => Math.min(Math.floor(YEAR_MAX / n) * n, Math.max(Math.ceil(YEAR_MIN / n) * n, y));

/** Whether an instant's wall clock in the zone is on a boundary of a clock step (a whole hour, a minute a multiple of 5...). */
function aligned(t: number, s: Step, zone: Zone): boolean {
	const [, , , h, mi, sec, ms] = wallOf(zone.wall(t));
	if (s.unit === 'second') return ms === 0 && sec % s.n === 0;
	if (s.unit === 'minute') return ms === 0 && sec === 0 && mi % s.n === 0;
	return ms === 0 && sec === 0 && mi === 0 && h % s.n === 0;
}

/**
 * The start of the step's period that holds `t` (a wall-clock boundary in the zone: a local midnight, a month start, a year a multiple of
 * `n`). Clock units (an hour or less) are floored in instants, so a wall time repeated by a DST fall-back floors within its own offset.
 * NaN where the zone's wall clock is outside a Date's range.
 */
export function floorTime(t: number, s: Step, zone: Zone): number {
	if (s.unit === 'ms') return Math.floor(t / s.n) * s.n;
	const v = zone.wall(t);
	if (!Number.isFinite(v)) return NaN;
	const [y, mo, d, h, mi, sec] = wallOf(v);
	const fl = (x: number) => Math.floor(x / s.n) * s.n;
	let w: number;
	switch (s.unit) {
		case 'second': w = naive(y, mo, d, h, mi, fl(sec)); break;
		case 'minute': w = naive(y, mo, d, h, fl(mi)); break;
		case 'hour': w = naive(y, mo, d, fl(h)); break;
		case 'day': w = naive(y, mo, d); break;
		case 'week': {
			const day = naive(y, mo, d);
			w = day - ((new Date(day).getUTCDay() + 6) % 7) * DAY;
			break;
		}
		case 'month': w = naive(y, fl(mo - 1) + 1); break;
		default: w = naive(yearIn(fl(y), s.n), 1);
	}
	if (clockMs(s.unit)) {
		// the same offset as t: as far back in instants as the wall clock is past the boundary
		const c = t - (v - w);
		if (aligned(c, s, zone)) return c;
	}
	// (after t only for the first year boundary a Date holds, when t is before it)
	return zone.instant(w);
}

/** Naive wall-clock milliseconds moved by `k` steps (calendar months and years, not fixed lengths: the day is kept within the month; NaN past the years a Date holds). */
export function addWall(w: number, s: Step, k: number): number {
	const n = s.n * k;
	const c = clockMs(s.unit);
	if (c) return w + n * c;
	if (s.unit === 'day') return w + n * DAY;
	if (s.unit === 'week') return w + n * 7 * DAY;
	const [y, mo, d, h, mi, sec, ms] = wallOf(w);
	const m = y * 12 + (mo - 1) + (s.unit === 'month' ? n : 12 * n);
	const ty = Math.floor(m / 12);
	// beyond the years a Date holds every day of: none
	if (ty < YEAR_MIN || ty > YEAR_MAX) return NaN;
	const tm = (((m % 12) + 12) % 12) + 1;
	// 31 January and a month: 28 or 29 February, not 3 March
	const last = wallOf(naive(ty, tm + 1, 1) - DAY)[2];
	return naive(ty, tm, Math.min(d, last), h, mi, sec, ms);
}

/** `t` moved by `k` steps in the zone (a keyboard nudge; held within a Date's range): clock units in instants, days and longer on the wall clock (a month later is the same day and time next month). */
export function shiftTime(t: number, s: Step, k: number, zone: Zone): number {
	const c = clockMs(s.unit);
	let out: number;
	if (c && s.unit !== 'ms' && k && aligned(t, s, zone)) {
		// on a tick: to the k-th tick from it (six hours from midnight is 06:00, whatever DST did in between)
		const len = s.n * c;
		const reach = (Math.abs(k) + 1) * len + 2 * HOUR;
		const ticks = k > 0 ? boundaries(t, t + reach, s, zone) : boundaries(t - reach, t, s, zone);
		const i = ticks.indexOf(t);
		out = ticks[i + k] ?? t + k * len;
	} else out = c ? t + k * s.n * c : zone.instant(addWall(zone.wall(t), s, k));
	// at the ends of a Date's range (where the zone's wall clock may be beyond it): as far as it goes
	return validTime(out) ? out : Math.max(-TIME_MAX, Math.min(TIME_MAX, Number.isFinite(out) ? out : t));
}

/** The first and last instants calendar ticks are looked for in: a day inside a Date's range, so a zone's wall clock is always one. */
const EDGE = TIME_MAX - 2 * DAY;

/**
 * The boundaries of `s` from the one at or before `a` through the first after `b`, at most `cap` of them (deduplicated across DST
 * gaps, and all finite). Clock units step in instants and keep those on a wall-clock boundary, so none goes missing in a repeated hour
 * (a DST fall-back) or a half-hour change; days and longer step on the wall clock.
 */
export function boundaries(a: number, b: number, s: Step, zone: Zone, cap = 2000): number[] {
	const out: number[] = [];
	a = Math.max(-EDGE, Math.min(EDGE, a));
	b = Math.max(-EDGE, Math.min(EDGE, b));
	// within EDGE every zone's wall clock is a Date's: the floor is finite
	const first = floorTime(a, s, zone);
	const c = clockMs(s.unit);
	if (s.unit === 'ms') {
		for (let t = first; out.length < cap; t += s.n) {
			out.push(t);
			if (t > b) break;
		}
		return out;
	}
	if (c) {
		// a step later, else (the offset changed: DST, or a local mean time with odd seconds) the boundary at or before a step later, or two
		const len = s.n * c;
		for (let t = first; out.length < cap; ) {
			out.push(t);
			if (t > b) break;
			let next = t + len;
			if (!aligned(next, s, zone)) {
				const a1 = floorTime(t + len, s, zone);
				// (in a gap the floor can be a wall time that never showed: then the one a step further)
				next = a1 > t && aligned(a1, s, zone) ? a1 : floorTime(t + 2 * len, s, zone);
			}
			t = next;
		}
		return out;
	}
	let w = zone.wall(first);
	for (let i = 0; out.length < cap && i < cap * 2; i++) {
		const t = zone.instant(w);
		if (!out.length || t > out[out.length - 1]) out.push(t);
		if (t > b) break;
		const next = addWall(w, s, 1);
		// the last year a Date holds: nothing further
		if (!(next > w)) break;
		w = next;
	}
	return out;
}

/** The longest a step can be (a DST day, a long month or leap year), for a window around a time that holds its neighbouring boundaries. */
const longest = (s: Step) => clockMs(s.unit) * s.n || (s.unit === 'day' ? 25 * HOUR : s.unit === 'week' ? 7 * DAY + HOUR : s.unit === 'month' ? s.n * 31 * DAY + HOUR : s.n * 366 * DAY + HOUR);

/** The nearest boundary of `s` to `t` (snapping a dragged time to the ruler's ticks), from the boundaries within a step either side of it. */
export function snapTime(t: number, s: Step, zone: Zone): number {
	const len = longest(s);
	let best = t;
	let gap = Infinity;
	for (const c of boundaries(t - len, t + len, s, zone, 64))
		if (Math.abs(c - t) < gap) {
			gap = Math.abs(c - t);
			best = c;
		}
	return best;
}

/** Label formats per unit, and the one a tick at a larger boundary (a midnight, a January, a New Year) uses instead. */
const FORMATS: Record<Unit, [Intl.DateTimeFormatOptions, Intl.DateTimeFormatOptions | null]> = {
	ms: [{ hour: '2-digit', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3, hourCycle: 'h23' }, null],
	second: [{ hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }, null],
	minute: [{ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }, { month: 'short', day: 'numeric' }],
	hour: [{ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }, { month: 'short', day: 'numeric' }],
	day: [{ month: 'short', day: 'numeric' }, { year: 'numeric', month: 'short', day: 'numeric' }],
	week: [{ month: 'short', day: 'numeric' }, { year: 'numeric', month: 'short', day: 'numeric' }],
	month: [{ month: 'short' }, { year: 'numeric' }],
	year: [{ year: 'numeric' }, null]
};
/** Before year 1: the era is named too. */
const ERA_BEFORE = naive(1, 1);

/**
 * Labels and widths already worked out, by time, unit (or format) and zone: a pan shows mostly the same ticks frame after frame, and each
 * label costs Intl calls. A bounded LRU (a Map in use order).
 */
const LABELS_MAX = 4000;
const labels = new Map<string, string>();
function cached(key: string, make: () => string): string {
	let v = labels.get(key);
	if (v !== undefined) {
		labels.delete(key);
		labels.set(key, v);
		return v;
	}
	v = make();
	labels.set(key, v);
	if (labels.size > LABELS_MAX) labels.delete(labels.keys().next().value!);
	return v;
}

/** A tick's label: the unit's format, or the larger one at a larger boundary (so the ruler says which day, month or year it is in). */
export function tickLabel(t: number, s: Step, zone: Zone): string {
	return cached(`${t}|${s.unit}|${zone.name ?? ''}`, () => makeLabel(t, s, zone));
}
function makeLabel(t: number, s: Step, zone: Zone): string {
	const [y, mo, d, h, mi, sec] = wallOf(zone.wall(t));
	const [fine, big] = FORMATS[s.unit];
	const bigger =
		!!big &&
		((s.unit === 'minute' || s.unit === 'hour') ? h === 0 && mi === 0 && sec === 0 : s.unit === 'month' ? mo === 1 : mo === 1 && d === 1 && (s.unit === 'day' || s.unit === 'week'));
	const opts = bigger ? big! : fine;
	return zone.format(t < ERA_BEFORE && 'year' in opts ? { ...opts, era: 'short' } : opts).format(t);
}

const formatsOf = new WeakMap<Float64Array, Map<string, Intl.DateTimeFormatOptions>>();
/** The ruler's format for an ordered axis: dates when every time is a local midnight, else dates and times (seconds when any has them). Cached per set of times and zone. */
export function orderedFormat(times: Float64Array, zone: Zone): Intl.DateTimeFormatOptions {
	let m = formatsOf.get(times);
	if (!m) formatsOf.set(times, (m = new Map()));
	const key = zone.name ?? '';
	let v = m.get(key);
	if (!v) m.set(key, (v = pickFormat(times, zone)));
	return v;
}
function pickFormat(times: Float64Array, zone: Zone): Intl.DateTimeFormatOptions {
	let time = false;
	let seconds = false;
	// a sample is enough to pick a format (the widest label is still measured on screen)
	const k = Math.max(1, Math.ceil(times.length / 256));
	for (let i = 0; i < times.length; i += k) {
		const [, , , h, mi, sec, ms] = wallOf(zone.wall(times[i]));
		if (h || mi || sec || ms) time = true;
		if (sec || ms) seconds = true;
	}
	return time ? { dateStyle: 'short', timeStyle: seconds ? 'medium' : 'short' } : { dateStyle: 'medium' };
}

/** One tick of the ruler: its time, where it is (pixels from the view's left edge), its label and the label's width. */
export type Tick = { t: TimeValue; x: number; label: string; width: number };
export type Ruler = { ticks: Tick[]; step: Step | null; breaks: number[] };

export type RulerView = { x: number; zoom: number; width: number };

/**
 * Label widths per measure, zone and unit (a unit's usual label, from a sample with two-digit fields; a wider one at a larger boundary may
 * drop its neighbour), and per label (bounded). The chart passes a new measure when its font or theme changes, which starts afresh.
 */
let widths = new WeakMap<(text: string) => number, Map<string, number>>();
/** Forgets every measured label width (the chart's font changed). */
export function clearRulerWidths() {
	widths = new WeakMap();
}
function widthOf(measure: (text: string) => number, label: string): number {
	let memo = widths.get(measure);
	if (!memo) widths.set(measure, (memo = new Map()));
	return memo.get(label) ?? remember(memo, label, measure(label), LABELS_MAX);
}
const SAMPLE = naive(2000, 9, 28, 23, 58, 58, 888);

/** The finest step whose ticks sit at least a label (plus LABEL_GAP) apart at this zoom (proportional). */
export function rulerStep(s: TimeScale, zone: Zone, zoom: number, measure: (text: string) => number): Step {
	const px = s.scale * zoom;
	let memo = widths.get(measure);
	if (!memo) widths.set(measure, (memo = new Map()));
	for (const st of STEPS) {
		const key = `\u0000${zone.name ?? ''}|${st.unit}`;
		let w = memo.get(key);
		if (w === undefined) memo.set(key, (w = measure(zone.format(FORMATS[st.unit][0]).format(SAMPLE))));
		if (st.min * px >= w + LABEL_GAP) return st;
	}
	return STEPS[STEPS.length - 1];
}

const clampT = (t: number) => Math.max(-TIME_MAX, Math.min(TIME_MAX, t));

/**
 * The ruler for a view: ticks at calendar boundaries of the step the zoom allows (proportional), or at the distinct times, thinned to fit
 * (ordered); break markers (ordered) at pixel positions. Work is proportional to what is visible. Labels sit right of their tick; one that
 * would touch the previous label is dropped, so no two overlap.
 */
export function ruler(s: TimeScale, zone: Zone, view: RulerView, measure: (text: string) => number): Ruler {
	const px = (x: number) => (x - view.x) * view.zoom;
	const x0 = view.x;
	const x1 = view.x + view.width / view.zoom;
	const raw: { t: number; label: string }[] = [];
	let st: Step | null = null;
	const breaks: number[] = [];
	if (s.mode === 'proportional') {
		st = rulerStep(s, zone, view.zoom, measure);
		const [a, b] = [clampT(s.t(x0)), clampT(s.t(x1))];
		for (const t of boundaries(a, b, st, zone, 400)) raw.push({ t, label: '' });
	} else if (s.times.length) {
		const opts = orderedFormat(s.times, zone);
		const fmt = zone.format(opts);
		const key = `|${JSON.stringify(opts)}|${zone.name ?? ''}`;
		const label = (t: number) => cached(t + key, () => fmt.format(t));
		const n = s.times.length;
		const k0 = Math.max(0, Math.ceil(s.index(s.t(x0))));
		const k1 = Math.min(n - 1, Math.floor(s.index(s.t(x1))));
		const wide = widthOf(measure, label(s.times[Math.min(n - 1, k0)])) + LABEL_GAP;
		const every = Math.max(1, Math.ceil(wide / (s.scale * view.zoom)));
		for (let i = Math.ceil(k0 / every) * every; i <= k1; i += every) raw.push({ t: s.times[i], label: label(s.times[i]) });
		for (const i of s.breaks) {
			const bx = breakX(s, i);
			if (bx >= x0 && bx <= x1) breaks.push(px(bx));
		}
	}
	const ticks: Tick[] = [];
	let right = -Infinity;
	for (const r of raw) {
		const x = px(s.x(r.t));
		if (!validTime(r.t) || !(x >= -0.5 && x <= view.width + 0.5)) continue;
		const label = r.label || tickLabel(r.t, st!, zone);
		const width = widthOf(measure, label);
		if (x + 4 < right + LABEL_GAP) continue;
		ticks.push({ t: r.t, x, label, width });
		right = x + 4 + width;
	}
	return { ticks, step: st, breaks };
}

/** The nearest of the distinct times to `t` (ordered snapping), or `t` when there are none. */
export function nearestTime(s: TimeScale, t: number): number {
	const n = s.times.length;
	if (!n) return t;
	return s.times[Math.max(0, Math.min(n - 1, Math.round(s.index(t))))];
}

/** The visible range of a view as text (the screen-reader equivalent of the ruler): a localised range, with times when a tick is under a day. */
export function rangeText(s: TimeScale, zone: Zone, view: RulerView, st: Step | null): string {
	const a = clampT(s.t(view.x));
	const b = clampT(s.t(view.x + view.width / view.zoom));
	const fine = st ? st.min < DAY : Math.abs(b - a) < 2 * DAY;
	const f = zone.format(fine ? { dateStyle: 'medium', timeStyle: st && st.min < MINUTE ? 'medium' : 'short' } : { dateStyle: 'medium' });
	return f.formatRange(Math.min(a, b), Math.max(a, b));
}

/**
 * The mapping of a chart's time axis from its items, and the ids of items whose times are unusable: what the chart places by, and what the
 * public `timeScale()` returns (truss-ui#461). The one place a chart's items become its scale.
 */
export function chartScale(axis: TimeAxis, entities: readonly (NetworkEntity | null | undefined)[], links: readonly (NetworkLink | null | undefined)[]): { scale: TimeScale; bad: string[] } {
	const { times, bad } = chartTimes(entities, links, axis.mode);
	return { scale: timeScale(axis, times), bad };
}
