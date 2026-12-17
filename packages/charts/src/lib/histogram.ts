// Bins for Histogram: counting raw values into them, or reading ones that were counted elsewhere. Everything inside works on numbers
// (epoch ms on a time axis); `readX` and `writeX` convert at the edges, so callers get back the kind of value they passed.
import { addTime, floorTime, nextTime, numberTicks, TIME_LADDER, type Calendar, type TimeInterval, type TimeUnit } from './axis-ticks.js';
import { extent, niceTicks } from './util.js';

/** A position on a histogram's value axis: a number, or a time as a Date or an ISO 8601 string. */
export type HistogramX = number | Date | string;
/**
 * A bin counted elsewhere: `count` values in `[x0, x1)`. Without `x1` the bin is one `binWidth` wide or, when that is not set either, runs
 * to the next bin's `x0` (the last one is as wide as the one before it).
 */
export type HistogramBin<X extends HistogramX = HistogramX> = { x0: X; x1?: X; count: number };
/** How wide a bin is: a number in the axis's units (ms on a time axis), or a calendar unit of a time axis. */
export type HistogramBinWidth = number | TimeUnit;

/** A bin on the number line. */
export type Bin = { x0: number; x1: number; count: number };
/** `unread`: how many bins of the caller's list have no usable position, width or count. */
export type Grid = { bins: Bin[]; min: number; max: number; unread?: number };

/** More bins than this cannot be told apart, so a `binWidth` that would make them is not used. */
export const MAX_BINS = 2000;
const DAY = 864e5;
const DATE_ONLY = /^\d{4}(-\d\d){0,2}$/;

/**
 * The number for an axis position. An ISO string without an offset is read in the chart's time zone, a bare date as its midnight there.
 * Databases also write it with a space and a short offset (Postgres text: `2026-01-05 00:00:00+00`), which `Date.parse` does not take.
 */
export function readX(v: HistogramX, utc = false): number {
	if (typeof v !== 'string') return typeof v === 'number' || v instanceof Date ? +v : NaN;
	const s = v.trim().replace(' ', 'T').replace(/(T.*[+-]\d\d)(\d\d)?$/, (_, t, mm = '00') => `${t}:${mm}`).replace(/(T.*[+-]\d\d:\d\d):00$/, '$1');
	if (DATE_ONLY.test(s)) return Date.parse(utc ? s : `${s}T00:00`);
	return Date.parse(utc && !/(z|[+-]\d\d:\d\d)$/i.test(s) ? `${s}Z` : s);
}

/** Back to the caller's kind of value: a number, a Date, or an ISO string (a bare date when the inputs were and `n` is a midnight). */
export function writer(sample: HistogramX | undefined, inputs: () => Iterable<HistogramX>, cal: Calendar): (n: number) => HistogramX {
	if (sample instanceof Date) return (n) => new Date(n);
	if (typeof sample !== 'string') return (n) => n;
	let bare = true;
	for (const v of inputs()) if (!DATE_ONLY.test(String(v))) { bare = false; break; }
	const pad = (n: number, w = 2) => String(n).padStart(w, '0');
	return (n) => {
		if (!bare || floorTime(n, unit('day'), cal) !== n) return new Date(n).toISOString();
		const d = new Date(n);
		return cal.utc ? d.toISOString().slice(0, 10) : `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
	};
}

const unit = (u: TimeUnit) => TIME_LADDER.find((i) => i.unit === u && i.step === 1)!;
/** One interval on from `t`: hours and shorter are elapsed time (so the repeated hour of a clock change is its own bin), the rest calendar. */
const after = (t: number, i: TimeInterval, cal: Calendar) => (i.ms <= 36e5 ? t + i.ms : addTime(t, i, cal));
/** `binWidth` as a calendar interval, when it is one. */
const interval = (w: HistogramBinWidth | undefined) => (typeof w === 'string' ? unit(w) : undefined);

/** Where a bin ends that does not say so. `prev` is the bin before it, whose width the last bin takes over. */
function endOf(x0: number, next: number | undefined, prev: Bin | undefined, time: boolean, width: HistogramBinWidth | undefined, cal: Calendar) {
	const i = interval(width);
	// clipped to the next bin: 24 hours past the start of a day that the clocks shortened would reach into the next day
	if (time && i) return Math.min(after(x0, i, cal), next ?? Infinity);
	if (typeof width === 'number' && width > 0) return Math.min(x0 + width, next ?? Infinity);
	if (next != null) return next;
	if (!prev) return x0 + (time ? DAY : 1);
	// a run of whole months (years, weeks, days) goes on with one, not with as many milliseconds
	const same = time ? (['year', 'month', 'week', 'day'] as const).find((u) => addTime(prev.x0, unit(u), cal) === prev.x1) : undefined;
	return same ? addTime(x0, unit(same), cal) : x0 + (prev.x1 - prev.x0);
}

/** Bins that were counted elsewhere, in order. Those with the same `x0` are added up. One without a usable position, width or count is left out. */
export function readBins(input: readonly HistogramBin[], o: { time: boolean; width?: HistogramBinWidth; domain?: [number, number]; cal: Calendar }): Grid {
	const read = input
		.map((b) => ({ x0: readX(b.x0, o.cal.utc), x1: b.x1 == null ? undefined : readX(b.x1, o.cal.utc), count: b.count }))
		.filter((b) => Number.isFinite(b.x0) && Number.isFinite(b.count) && b.count >= 0)
		.sort((a, b) => a.x0 - b.x0);
	const at: typeof read = [];
	for (const b of read) {
		const same = at.at(-1);
		if (same?.x0 !== b.x0) at.push({ ...b });
		else {
			same.count += b.count;
			if (b.x1 != null) same.x1 = Math.max(same.x1 ?? b.x1, b.x1);
		}
	}
	let unread = input.length - read.length;
	const bins: Bin[] = [];
	at.forEach((b, k) => {
		const x1 = b.x1 ?? endOf(b.x0, at[k + 1]?.x0, bins.at(-1), o.time, o.width, o.cal);
		if (x1 > b.x0) bins.push({ x0: b.x0, x1, count: b.count });
		else unread++;
	});
	const shown = o.domain ? bins.filter((b) => b.x1 > o.domain![0] && b.x0 < o.domain![1]) : bins;
	const [min, max] = extent([...(o.domain ?? []), ...shown.flatMap((b) => [b.x0, b.x1])]);
	return max > min ? { bins: shown, min, max, unread } : { bins: [], min: 0, max: 1, unread };
}

/** The calendar interval whose bins over `ms` come closest to `want` in number. Not two days: those restart each month, so a bin there can hold one. */
const intervalFor = (ms: number, want: number) =>
	TIME_LADDER.filter((i) => i.name !== '2d').reduce((a, b) => (Math.abs(Math.log(ms / b.ms / want)) < Math.abs(Math.log(ms / a.ms / want)) ? b : a));

function timeEdges(lo: number, hi: number, closed: boolean, i: TimeInterval | number, cal: Calendar): number[] | null {
	const out = [floorTime(lo, typeof i === 'number' ? unit('day') : i, cal)];
	if (typeof i === 'number') out[0] += Math.floor((lo - out[0]) / i) * i;
	const next = (t: number) => (typeof i === 'number' ? t + i : i.ms <= 36e5 ? t + i.ms : nextTime(t, i, cal));
	// a value on the last boundary starts a new bin, but a domain that ends on one does not need it
	while (closed ? out.at(-1)! < hi : out.at(-1)! <= hi) {
		if (out.length > MAX_BINS) return null;
		out.push(next(out.at(-1)!));
	}
	return out.length > 1 ? out : [out[0], next(out[0])];
}

/** Counts raw values (finite numbers) into bins: calendar intervals on a time axis, nice round ones otherwise. */
export function countBins(xs: number[], o: { time: boolean; bins: number | 'auto'; width?: HistogramBinWidth; domain?: [number, number]; cal: Calendar }): Grid {
	const want = o.bins === 'auto' ? Math.min(60, Math.max(5, Math.ceil(Math.log2(Math.max(xs.length, 1)) + 1))) : o.bins;
	const [lo, hi] = extent(xs);
	let edges: number[] | null = null;
	if (o.time) {
		if (!xs.length && !o.domain) return { bins: [], min: 0, max: 1 };
		const [a, b] = o.domain ?? [lo, hi];
		const width = interval(o.width) ?? (typeof o.width === 'number' && o.width > 0 ? (TIME_LADDER.find((i) => i.ms === o.width) ?? o.width) : undefined);
		if (width != null) edges = timeEdges(a, b, !!o.domain, width, o.cal);
		edges ??= timeEdges(a, b, !!o.domain, b > a ? intervalFor(b - a, Math.min(Math.max(1, want), MAX_BINS / 4)) : unit('day'), o.cal)!;
	} else {
		const [a, b] = o.domain ?? [Math.min(lo, 0), Math.max(hi, 1)];
		const w = typeof o.width === 'number' && o.width > 0 ? o.width : 0;
		if (w && (b - a) / w < MAX_BINS) edges = numberTicks(Math.floor(a / w + 1e-9) * w, Math.ceil(b / w - 1e-9) * w, w);
		if (!edges || edges.length < 2) return niceBins(xs, a, b, want);
	}
	const bins = edges.slice(1).map((x1, k) => ({ x0: edges![k], x1, count: 0 }));
	const grid = { bins, min: edges[0], max: edges.at(-1)! };
	for (const v of xs) {
		const k = v === grid.max ? bins.length - 1 : binAt(bins, v);
		if (k >= 0) bins[k].count++;
	}
	return grid;
}

function niceBins(xs: number[], lo: number, hi: number, want: number): Grid {
	const { ticks, min, max } = niceTicks(lo, hi, want);
	const n = Math.max(1, ticks.length - 1);
	const step = (max - min) / n;
	const bins = Array.from({ length: n }, (_, k) => ({ x0: ticks[k], x1: ticks[k + 1], count: 0 }));
	for (const v of xs) if (v >= min && v <= max) bins[Math.min(n - 1, Math.floor((v - min) / step))].count++;
	return { bins, min, max };
}

/** The index of the bin that holds `v`, -1 when none does (outside, or in a gap between bins). */
export function binAt(bins: readonly Bin[], v: number): number {
	let lo = 0, hi = bins.length;
	while (lo < hi) {
		const mid = (lo + hi) >> 1;
		if (bins[mid].x0 <= v) lo = mid + 1;
		else hi = mid;
	}
	return lo && v < bins[lo - 1].x1 ? lo - 1 : -1;
}

/** The bins that `[lo, hi]` touches, as the range they cover; null when it lies in a gap. */
export function snapRange(bins: readonly Bin[], lo: number, hi: number, eps: number): [number, number] | null {
	const a = bins.find((b) => b.x1 > lo + eps);
	let k = bins.length - 1;
	while (k >= 0 && bins[k].x0 >= hi - eps) k--;
	return a && k >= 0 && a.x0 <= bins[k].x0 ? [a.x0, bins[k].x1] : null;
}
