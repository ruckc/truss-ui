// X-axis tick choice and label collision avoidance, shared by every chart with an x-axis. #351
//
// Every axis follows one rule: walk the candidate tick sets from the densest to the sparsest and keep the first whose labels,
// measured with the axis font, fit side by side with `gap` px between them (and within `maxTicks`). The first and last labels are
// shifted inward so they never cross the chart's edges. When even the sparsest candidate collides, labels are dropped greedily
// (the first is always kept), so x labels never overlap.
//   - time axes step through TIME_LADDER (1s … 1 year, then 2, 5, 10 … years) on local-time boundaries;
//   - category axes show every Nth category (the first, and the last when it fits);
//   - numeric axes keep their nice 1-2-5 steps, starting from the chart's own default density and growing the step until the labels fit.

export type TimeUnit = 'second' | 'minute' | 'hour' | 'day' | 'week' | 'month' | 'year';
/** A time-axis tick interval: `step` × `unit`, `ms` its nominal length, `name` a short tag such as `'3h'` or `'1d'`. */
export type TimeInterval = { kind: 'time'; unit: TimeUnit; step: number; ms: number; name: string };
/** A category axis showing every `every`th category. */
export type CategoryInterval = { kind: 'category'; every: number };
/** A numeric axis with ticks `step` apart. */
export type NumberInterval = { kind: 'number'; step: number };
/** The density the axis chose, passed to `tickFormat`. */
export type AxisInterval = TimeInterval | CategoryInterval | NumberInterval;
/**
 * What `tickFormat` receives with each tick value: the chosen `interval`, the tick's `index` among the shown ticks, `first` (the
 * first shown tick) and `boundary` (a time tick that starts a new day below 1-day steps, a new year at day and month steps).
 */
export type TickContext = { interval: AxisInterval; index: number; first: boolean; boundary: boolean };
/** One placed label: `pos` is the tick position, `x` the label anchor (shifted inward at the chart's edges), `width` the measured text width. */
export type PlacedTick<V> = { value: V; pos: number; x: number; text: string; width: number };
export type AxisLayout<V> = {
	interval: AxisInterval | null;
	ticks: PlacedTick<V>[];
	/** The labels are drawn at -45°. */
	rotated: boolean;
	/** Vertical room the labels need below the plot (px), for the bottom margin. */
	extent: number;
};
export type RotateOption = boolean | 'auto';

const S = 1e3, MIN = 6e4, HR = 36e5, DAY = 864e5;
const iv = (unit: TimeUnit, step: number, ms: number, name: string): TimeInterval => ({ kind: 'time', unit, step, ms, name });
/** The nice time intervals, densest first. */
export const TIME_LADDER: TimeInterval[] = [
	iv('second', 1, S, '1s'), iv('second', 5, 5 * S, '5s'), iv('second', 15, 15 * S, '15s'), iv('second', 30, 30 * S, '30s'),
	iv('minute', 1, MIN, '1m'), iv('minute', 5, 5 * MIN, '5m'), iv('minute', 15, 15 * MIN, '15m'), iv('minute', 30, 30 * MIN, '30m'),
	iv('hour', 1, HR, '1h'), iv('hour', 3, 3 * HR, '3h'), iv('hour', 6, 6 * HR, '6h'), iv('hour', 12, 12 * HR, '12h'),
	iv('day', 1, DAY, '1d'), iv('day', 2, 2 * DAY, '2d'), iv('week', 1, 7 * DAY, '7d'),
	iv('month', 1, 30 * DAY, '1mo'), iv('month', 3, 91 * DAY, '3mo'),
	...[1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].map((n) => iv('year', n, n * 365 * DAY, `${n}y`))
];

/** The calendar a time axis works in: local time, or UTC; weeks start on `weekStart` (0 = Sunday, default 1 = Monday). */
export type Calendar = { utc?: boolean; weekStart?: number };
/** A Date whose local getters and setters work in UTC, so the code below serves both calendars. */
class UtcDate extends Date {
	override getFullYear() { return this.getUTCFullYear(); }
	override getMonth() { return this.getUTCMonth(); }
	override getDate() { return this.getUTCDate(); }
	override getDay() { return this.getUTCDay(); }
	override getHours() { return this.getUTCHours(); }
	override getMinutes() { return this.getUTCMinutes(); }
	override getSeconds() { return this.getUTCSeconds(); }
	override setFullYear(y: number) { return this.setUTCFullYear(y); }
	override setMonth(m: number, d = this.getUTCDate()) { return this.setUTCMonth(m, d); }
	override setDate(d: number) { return this.setUTCDate(d); }
	override setHours(h: number, m = this.getUTCMinutes(), s = this.getUTCSeconds(), ms = this.getUTCMilliseconds()) { return this.setUTCHours(h, m, s, ms); }
	override setMinutes(m: number, s = this.getUTCSeconds(), ms = this.getUTCMilliseconds()) { return this.setUTCMinutes(m, s, ms); }
	override setSeconds(s: number, ms = this.getUTCMilliseconds()) { return this.setUTCSeconds(s, ms); }
}
const dateIn = (t: number, cal?: Calendar) => (cal?.utc ? new UtcDate(t) : new Date(t));

/** The start of the interval that contains `t`, in the calendar's time (hours on multiples of the step from midnight, weeks from Monday, …). */
export function floorTime(t: number, i: TimeInterval, cal?: Calendar): number {
	const d = dateIn(t, cal);
	const f = (v: number) => Math.floor(v / i.step) * i.step;
	switch (i.unit) {
		case 'second': d.setSeconds(f(d.getSeconds()), 0); break;
		case 'minute': d.setMinutes(f(d.getMinutes()), 0, 0); break;
		case 'hour': d.setHours(f(d.getHours()), 0, 0, 0); break;
		case 'day': d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDate() - 1) % i.step)); break;
		case 'week': d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() - (cal?.weekStart ?? 1) + 7) % 7)); break;
		case 'month': d.setHours(0, 0, 0, 0); d.setMonth(f(d.getMonth()), 1); break;
		default: d.setHours(0, 0, 0, 0); d.setMonth(0, 1); d.setFullYear(f(d.getFullYear()));
	}
	return +d;
}

/** `t` plus one interval on the calendar: a month is as long as the month is, a day 23 or 25 hours when the clocks change. */
export function addTime(t: number, i: TimeInterval, cal?: Calendar): number {
	const d = dateIn(t, cal);
	switch (i.unit) {
		case 'second': d.setSeconds(d.getSeconds() + i.step); break;
		case 'minute': d.setMinutes(d.getMinutes() + i.step); break;
		case 'hour': d.setHours(d.getHours() + i.step); break;
		case 'day': d.setDate(d.getDate() + i.step); break;
		case 'week': d.setDate(d.getDate() + 7); break;
		case 'month': d.setMonth(d.getMonth() + i.step); break;
		default: d.setFullYear(d.getFullYear() + i.step);
	}
	return +d;
}

/** The boundary after `t` (itself a boundary). Steps that do not divide their parent (2 days in a 31-day month) restart at the parent. */
export function nextTime(t: number, i: TimeInterval, cal?: Calendar): number {
	const d = addTime(t, i, cal);
	// a daylight-saving shift can floor back onto `t`: step on unaligned then
	return [floorTime(d, i, cal), d].find((v) => v > t)!;
}

/** Boundaries of `i` inside [min, max]; null when there would be more than `limit` (the caller can rule the interval out unseen). */
export function timeTicks(min: number, max: number, i: TimeInterval, limit = 2000, cal?: Calendar): number[] | null {
	const out: number[] = [];
	let t = floorTime(min, i, cal);
	if (t < min) t = nextTime(t, i, cal);
	for (; t <= max; t = nextTime(t, i, cal)) {
		if (out.length >= limit) return null;
		out.push(t);
	}
	return out;
}

/** The nice step (1, 2 or 5 × 10^n) following `step`. */
export function nextNiceStep(step: number) {
	const mag = 10 ** Math.floor(Math.log10(step) + 1e-9);
	const n = step / mag;
	return (n < 1.5 ? 2 : n < 3.5 ? 5 : 10) * mag;
}

/** Multiples of `step` inside [min, max], rounded to the step's precision (no 0.30000000000000004). */
export function numberTicks(min: number, max: number, step: number) {
	const dec = Math.max(0, -Math.floor(Math.log10(step)) + 1);
	const out: number[] = [];
	for (let k = Math.ceil(min / step - 1e-9); k * step <= max + step * 1e-9; k++) out.push(Number((k * step).toFixed(dec)));
	return out;
}

/** A position for any value between the given value/position pairs (sorted by value, ascending): piecewise linear, clamped at the ends. */
export function piecewise(values: number[], positions: number[]) {
	return (v: number) => {
		const n = values.length;
		if (n < 2 || v <= values[0]) return positions[0];
		if (v >= values[n - 1]) return positions[n - 1];
		let lo = 0, hi = n - 1;
		while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (values[mid] <= v) lo = mid; else hi = mid; }
		// values[lo] <= v < values[hi], so the divisor is positive
		return positions[lo] + ((v - values[lo]) / (values[hi] - values[lo])) * (positions[hi] - positions[lo]);
	};
}

const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
const SUBDAY = ['second', 'minute', 'hour'];
const wholeHour = (cal?: Calendar) => (t: number) => { const d = dateIn(t, cal); return d.getMinutes() === 0 && d.getSeconds() === 0; };
/** A time tick starts a new period: a new day below 1-day steps, a new year at day steps and longer. */
export function timeBoundary(t: number, prev: number | undefined, i: TimeInterval, cal?: Calendar) {
	if (prev == null) return false;
	const a = dateIn(t, cal), b = dateIn(prev, cal);
	return SUBDAY.includes(i.unit) ? !sameDay(a, b) : a.getFullYear() !== b.getFullYear();
}

const fmtCache = new Map<string, Intl.DateTimeFormat>();
const dtf = (locale: string, o: Intl.DateTimeFormatOptions) => {
	const k = `${locale}|${JSON.stringify(o)}`;
	let f = fmtCache.get(k);
	if (!f) fmtCache.set(k, (f = new Intl.DateTimeFormat(locale, o)));
	return f;
};

/**
 * The default time-tick text for the chosen interval: the time of day below 1-day steps ("2:00 PM", or "2 PM" when `hourOnly` (no tick
 * has minutes or seconds); "14:00" in en-GB, always with two-digit hours and minutes), the date alone
 * at local midnight ("Dec 4") and the date with the time on the first tick when it is not midnight; "Dec 4" at day and week steps; the
 * month ("Feb", with the year on the first tick and in January) at month steps; the year beyond.
 */
export function formatTimeTick(t: number, ctx: TickContext, locale = 'en-US', hourOnly = false, cal?: Calendar) {
	const i = ctx.interval as TimeInterval;
	const d = dateIn(t, cal);
	const tz = cal?.utc ? { timeZone: 'UTC' } : {};
	if (SUBDAY.includes(i.unit)) {
		// 24-hour locales write two digits ("06:00") and keep the ":00"; 12-hour ones drop it ("6 PM") when no tick has minutes
		const h24 = /^h2[34]$/.test(dtf(locale, { hour: 'numeric' }).resolvedOptions().hourCycle ?? '');
		const time: Intl.DateTimeFormatOptions = h24 || !hourOnly || i.unit !== 'hour'
			? { hour: h24 ? '2-digit' : 'numeric', minute: '2-digit', ...(i.unit === 'second' ? { second: '2-digit' } : {}) }
			: { hour: 'numeric' };
		const midnight = d.getHours() === 0 && d.getMinutes() === 0 && d.getSeconds() === 0;
		if (midnight && (ctx.boundary || ctx.first)) return dtf(locale, { month: 'short', day: 'numeric', ...tz }).format(d);
		if (ctx.first || ctx.boundary) return dtf(locale, { month: 'short', day: 'numeric', ...time, ...tz }).format(d);
		return dtf(locale, { ...time, ...tz }).format(d);
	}
	if (i.unit === 'day' || i.unit === 'week') return dtf(locale, { month: 'short', day: 'numeric', ...tz }).format(d);
	if (i.unit === 'month') return dtf(locale, ctx.first || ctx.boundary ? { month: 'short', year: 'numeric', ...tz } : { month: 'short', ...tz }).format(d);
	return dtf(locale, { year: 'numeric', ...tz }).format(d);
}

/**
 * The text of a time range `[from, to)` for a tooltip or table cell. Whole days read as the days they cover ("Dec 4, 2026", "Dec 1 – 7, 2026"),
 * whole months and years as their names ("Dec 2026", "2026"), and anything shorter with its times ("Dec 4, 2026, 2:00 – 3:00 PM").
 */
export function formatTimeRange(from: number, to: number, locale = 'en-US', cal?: Calendar) {
	const tz = cal?.utc ? { timeZone: 'UTC' } : {};
	const whole = (unit: TimeUnit) => [from, to].every((t) => floorTime(t, { kind: 'time', unit, step: 1, ms: 0, name: '' }, cal) === t);
	const o: Intl.DateTimeFormatOptions = whole('year') ? { year: 'numeric' }
		: whole('month') ? { month: 'short', year: 'numeric' }
		: whole('day') ? { month: 'short', day: 'numeric', year: 'numeric' }
		: { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', ...(from % MIN || to % MIN ? { second: '2-digit' } : {}) };
	// the end is exclusive: a range of whole days ends on the last of them, a range of times names its end
	return dtf(locale, { ...o, ...tz }).formatRange(from, o.hour ? to : to - 1);
}

/** The full text of a date for a tooltip or table cell: the date with the time when `withTime`, else the date (with the year past a year's span). */
export function formatDateFull(t: number, span: number, withTime: boolean, locale = 'en-US') {
	const d = new Date(t);
	if (withTime) return dtf(locale, span <= DAY ? { hour: 'numeric', minute: '2-digit' } : { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(d);
	return dtf(locale, span <= 365 * DAY ? { month: 'short', day: 'numeric' } : { month: 'short', year: 'numeric' }).format(d);
}

/** True when any of the times is not a local midnight: the data has a time of day worth showing. */
export const hasTimeOfDay = (ts: number[]) => ts.some((t) => { const d = new Date(t); return d.getHours() || d.getMinutes() || d.getSeconds() || d.getMilliseconds(); });

// ─── measurement ───

const widths = new Map<string, number>();
/** Rough width of `text` at `fontPx` before the text can be measured (server render, first paint): a generous average glyph width. */
export const estimateText = (text: string, fontPx = 12) => Math.ceil(text.length * fontPx * 0.62);

export type Measure = { width: (text: string) => number; fontPx: number };
/** The estimate the charts use until they are mounted. */
export const ESTIMATE: Measure = { width: (s) => estimateText(s), fontPx: 12 };

/**
 * Measures text with the real font of `probe` (an empty, hidden `<text class="tick">` in the chart's svg): `getComputedTextLength`,
 * cached by font and text. The probe's font is read once, so make a new measure after a font or theme change.
 */
export function probeMeasure(probe: SVGTextElement): Measure {
	const cs = getComputedStyle(probe);
	// the count of loaded faces is part of the key: the same family measures differently once its web font has arrived
	const loaded = [...document.fonts].filter((f) => f.status === 'loaded').length;
	const font = [cs.fontStyle, cs.fontWeight, cs.fontSize, cs.fontFamily, cs.fontVariantNumeric, cs.letterSpacing, loaded].join('/');
	const fontPx = parseFloat(cs.fontSize); // computed: always px
	return {
		fontPx,
		width: (text) => {
			const k = `${font}\u0000${text}`;
			let v = widths.get(k);
			if (v == null) {
				probe.textContent = text;
				v = probe.getComputedTextLength();
				probe.textContent = '';
				widths.set(k, v);
			}
			return v;
		}
	};
}

// ─── layout ───

const SIN45 = Math.SQRT1_2;
type Cand<V> = { interval: AxisInterval; values: V[] | null };
export type LayoutOptions<V> = {
	pos: (v: V) => number;
	/** `all` is every value of the candidate being placed (the default time format reads it to decide on hour-only labels). */
	format: (v: V, ctx: TickContext, all: V[]) => string;
	boundary?: (v: V, prev: V | undefined, interval: AxisInterval) => boolean;
	measure: Measure;
	/** The chart's box: labels stay inside [lo, hi]. */
	lo: number;
	hi: number;
	gap: number;
	maxTicks?: number;
	rotate?: RotateOption;
};

/** Texts, widths and anchors for one candidate (anchors shifted inward so no label crosses lo or hi). */
export function place<V>(values: V[], interval: AxisInterval, o: LayoutOptions<V>, rotated = false): PlacedTick<V>[] {
	const lh = o.measure.fontPx * 1.2;
	return values.map((value, index) => {
		const text = o.format(value, { interval, index, first: index === 0, boundary: !!o.boundary?.(value, values[index - 1], interval) }, values);
		const width = o.measure.width(text);
		const pos = o.pos(value);
		// rotated: the text hangs down-left from its anchor (text-anchor end), so its left edge is width·cos45 (plus half a line) left of it
		const [l, r] = rotated ? [width * SIN45 + lh * 0.4, lh * 0.4] : [width / 2, width / 2];
		const x = o.hi - o.lo < l + r ? (o.lo + o.hi) / 2 : Math.min(o.hi - r, Math.max(o.lo + l, pos));
		return { value, pos, x, text, width };
	});
}

/** The along-axis box of a placed label. */
const span = (t: PlacedTick<unknown>, rotated: boolean, lh: number): [number, number] =>
	rotated ? [t.x - (lh * SIN45), t.x + (lh * SIN45)] : [t.x - t.width / 2, t.x + t.width / 2];

/** True when each label clears the next by `gap` px. */
export function fits(ticks: PlacedTick<unknown>[], gap: number, rotated = false, lh = 14) {
	for (let k = 1; k < ticks.length; k++) if (span(ticks[k], rotated, lh)[0] - span(ticks[k - 1], rotated, lh)[1] < gap) return false;
	return true;
}

/** Drops labels that collide: keeps the first, then each label that clears the last one kept. */
export function thin<T extends PlacedTick<unknown>>(ticks: T[], gap: number, rotated = false, lh = 14): T[] {
	const out: T[] = [];
	for (const t of ticks) if (!out.length || span(t, rotated, lh)[0] - span(out[out.length - 1], rotated, lh)[1] >= gap) out.push(t);
	return out;
}

function choose<V>(cands: Iterable<Cand<V>>, o: LayoutOptions<V>, rotated: boolean): { interval: AxisInterval | null; ticks: PlacedTick<V>[]; first: boolean } {
	const lh = o.measure.fontPx * 1.2;
	// the least room one label can take: below that a candidate cannot fit, so its labels are never formatted or measured
	const least = rotated ? lh * 2 * SIN45 + o.gap : o.gap + 2;
	const room = o.hi - o.lo;
	let last: { interval: AxisInterval; ticks: PlacedTick<V>[] } | null = null;
	let k = 0;
	for (const c of cands) {
		const n = c.values?.length ?? Infinity;
		const first = k++ === 0;
		if (n === 0 || n > (o.maxTicks ?? Infinity) || (n > 1 && (n - 1) * least > room)) continue;
		const ticks = place(c.values!, c.interval, o, rotated);
		if (fits(ticks, o.gap, rotated, lh)) return { interval: c.interval, ticks, first };
		last = { interval: c.interval, ticks };
	}
	if (!last) return { interval: null, ticks: [], first: false };
	return { interval: last.interval, ticks: thin(last.ticks, o.gap, rotated, lh), first: false };
}

/** Bottom room for the labels: one line (horizontal), or the widest label's drop at -45°. */
function extentOf(ticks: PlacedTick<unknown>[], rotated: boolean, fontPx: number) {
	return rotated ? Math.ceil(Math.max(0, ...ticks.map((t) => t.width)) * SIN45 + fontPx * 1.2 * SIN45) + 12 : 0;
}

/**
 * Picks the densest candidate whose labels fit (`cands` from the densest). `rotate: true` lays the labels out at -45°; `'auto'` does so
 * only when the horizontal labels had to thin out and the rotated ones show more ticks.
 */
export function layout<V>(cands: () => Iterable<Cand<V>>, o: LayoutOptions<V>): AxisLayout<V> {
	const done = (r: { interval: AxisInterval | null; ticks: PlacedTick<V>[] }, rotated: boolean): AxisLayout<V> => ({ ...r, rotated, extent: extentOf(r.ticks, rotated, o.measure.fontPx) });
	if (o.rotate === true) return done(choose(cands(), o, true), true);
	const flat = choose(cands(), o, false);
	if (o.rotate !== 'auto' || flat.first) return done(flat, false);
	const tilt = choose(cands(), o, true);
	return tilt.ticks.length > flat.ticks.length ? done(tilt, true) : done(flat, false);
}

/** Fixed ticks (the `ticks` prop): drawn as given, anchors still kept inside the chart. */
export function fixed<V>(values: V[], interval: AxisInterval, o: LayoutOptions<V>): AxisLayout<V> {
	const rotated = o.rotate === true;
	const ticks = place(values, interval, o, rotated);
	return { interval, ticks, rotated, extent: extentOf(ticks, rotated, o.measure.fontPx) };
}

// ─── the three axis kinds ───

export type AxisOptions<V> = Omit<LayoutOptions<V>, 'format' | 'boundary'> & {
	/** Forced tick values. */
	ticks?: V[];
};

/** The ladder entry nearest to `ms` (the interval reported for forced time ticks). */
export const nearestInterval = (ms: number) => TIME_LADDER.reduce((a, b) => (Math.abs(Math.log(b.ms / ms)) < Math.abs(Math.log(a.ms / ms)) ? b : a));

/** A time axis over [min, max] (epoch ms). `format` gets the chosen interval; the default is `formatTimeTick` in `locale`. */
export function timeAxis(min: number, max: number, o: AxisOptions<number> & { format?: (t: number, ctx: TickContext) => string; locale?: string; minStep?: number; calendar?: Calendar }): AxisLayout<number> {
	const lo = Math.min(min, max), hi = Math.max(min, max);
	const opts: LayoutOptions<number> = { ...o, format: o.format ?? ((t, ctx, all) => formatTimeTick(t, ctx, o.locale, all.every(wholeHour(o.calendar)), o.calendar)), boundary: (t, p, i) => timeBoundary(t, p, i as TimeInterval, o.calendar) };
	if (o.ticks) {
		const ts = [...o.ticks].sort((a, b) => a - b);
		return fixed(ts, nearestInterval(ts.length > 1 ? Math.max(1, ts[1] - ts[0]) : hi - lo || DAY), opts);
	}
	const room = o.hi - o.lo;
	// more boundaries than pixels can never fit: they are not enumerated
	const cands = function* () {
		for (const i of TIME_LADDER.filter((x) => x.ms >= (o.minStep ?? 0) * 0.999)) yield { interval: i, values: (hi - lo) / i.ms > room ? null : timeTicks(lo, hi, i, undefined, o.calendar) };
	};
	const out = layout(cands, opts);
	if (out.ticks.length || !Number.isFinite(lo)) return out;
	// no boundary inside a tiny span: label the start
	return fixed([lo], TIME_LADDER[0], opts);
}

/**
 * Every Nth of `values` (category indices, histogram edges, the points of a short series, log-axis powers): the smallest N from
 * `startEvery` whose labels fit. Keeps the first value, and the last when it clears its neighbour.
 */
export function everyAxis<V>(values: V[], o: AxisOptions<V> & { format: (v: V, ctx: TickContext) => string; startEvery?: number }): AxisLayout<V> {
	const opts: LayoutOptions<V> = { ...o };
	if (o.ticks) return fixed(o.ticks, { kind: 'category', every: 1 }, opts);
	const cands = function* () {
		for (let n = Math.max(1, o.startEvery ?? 1); n <= Math.max(1, values.length); n++) yield { interval: { kind: 'category', every: n } as AxisInterval, values: values.filter((_, i) => i % n === 0) };
	};
	const out = layout(cands, opts);
	const lastV = values[values.length - 1];
	const kept = out.ticks.at(-1);
	if (kept && kept.value !== lastV && !out.rotated) {
		// the last value, when it clears the last label kept
		const extra = place([...out.ticks.map((t) => t.value), lastV], out.interval!, opts).at(-1)!;
		if (fits([kept, extra], o.gap)) out.ticks.push(extra);
	}
	return out;
}

/** A numeric axis over [min, max]: nice steps from `startStep` (the chart's default density) up until the labels fit. */
export function numberAxis(min: number, max: number, o: AxisOptions<number> & { format: (v: number, ctx: TickContext) => string; startStep: number }): AxisLayout<number> {
	if (o.ticks) {
		const ts = [...o.ticks].sort((a, b) => a - b);
		return fixed(ts, { kind: 'number', step: ts.length > 1 ? ts[1] - ts[0] : 0 }, o);
	}
	const room = o.hi - o.lo;
	const cands = function* () {
		let step = o.startStep > 0 && Number.isFinite(o.startStep) ? o.startStep : 1;
		for (let k = 0; k < 40; k++, step = nextNiceStep(step)) {
			yield { interval: { kind: 'number', step } as AxisInterval, values: (max - min) / step > room ? null : numberTicks(min, max, step) };
			if (step > max - min) return;
		}
	};
	return layout(cands, o);
}

/**
 * Attachment for the hidden `<text class="tick">` probe in a chart's svg: hands `set` a measure with the axis's real font once the
 * chart is mounted, and a fresh one when the web fonts have loaded (until then the charts use `ESTIMATE`).
 */
export const axisProbe = (set: (m: Measure) => void) => (node: SVGTextElement) => {
	let live = true;
	set(probeMeasure(node));
	document.fonts.ready.then(() => live && set(probeMeasure(node)));
	return () => void (live = false);
};
