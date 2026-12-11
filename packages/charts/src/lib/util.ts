import { formatDateFull } from './axis-ticks.js';

export const MAX_SERIES = 8;
/** Color follows the entity (its index in the full series list), never its rank among visible ones. */
export const seriesColor = (i: number) => `var(--trc-s${(i % MAX_SERIES) + 1})`;

export type ScaleKind = 'sequential' | 'diverging';
/** A CSS `linear-gradient` over the seven palette tokens (`--trc-seq-1..7` or `--trc-div-1..7`), low to high. `direction` is any gradient direction, default `to right`. Retheme-aware: it uses the tokens, not colours. */
export const gradientFrom = (kind: ScaleKind, direction = 'to right') => {
	const p = kind === 'diverging' ? 'div' : 'seq';
	return `linear-gradient(${direction}, ${[1, 2, 3, 4, 5, 6, 7].map((i) => `var(--trc-${p}-${i})`).join(', ')})`;
};

export const linear =(d0: number, d1: number, r0: number, r1: number) => (v: number) =>
	r0 + ((v - d0) / (d1 - d0 || 1)) * (r1 - r0);

/** True for a finite value > 0: the only values a log axis can place. */
export const isPos = (v: number | null | undefined): v is number => v != null && v > 0 && isFinite(v);

/** Base-10 log scale; non-positive input clamps to the domain start. */
export const logLinear = (d0: number, d1: number, r0: number, r1: number) => {
	const f = linear(Math.log10(d0), Math.log10(d1), r0, r1);
	return (v: number) => f(Math.log10(v > 0 ? v : d0));
};

/** Ticks at powers of 10 covering [min, max]; the domain snaps outward to those powers. */
export function logTicks(min: number, max: number) {
	const lo = Math.floor(Math.log10(min));
	let hi = Math.ceil(Math.log10(max));
	if (hi === lo) hi++;
	const ticks: number[] = [];
	for (let k = lo; k <= hi; k++) ticks.push(10 ** k);
	return { ticks, min: 10 ** lo, max: 10 ** hi };
}

export function niceTicks(min: number, max: number, count = 5) {
	if (min === max) { min -= 1; max += 1; }
	const raw = (max - min) / count;
	const mag = 10 ** Math.floor(Math.log10(raw));
	const n = raw / mag;
	const step = (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * mag;
	const lo = Math.floor(min / step) * step;
	const hi = Math.ceil(max / step) * step;
	const dec = Math.max(0, -Math.floor(Math.log10(step)) + 1);
	const ticks: number[] = [];
	for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Number(v.toFixed(dec)));
	return { ticks, min: lo, max: hi };
}

const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
const full = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
/** Text for a value a consumer-supplied formatter returned: nothing (not "undefined") when it returned nothing. */
export const str = (v: unknown) => (v == null ? '' : String(v));
export const fmtAxis = (n: number) => compact.format(n);
export const fmtValue = (n: number) => full.format(n);

/**
 * Default x text for tooltips and tables: numbers plainly; dates with the time of day when `withTime` (by default when the span is two
 * days or less; just the time within one day), else the date (month and year past a year's span).
 */
export function fmtX(v: number, span: number, isDate: boolean, withTime = span <= 2 * 864e5, locale = 'en-US') {
	return isDate ? formatDateFull(v, span, withTime, locale) : fmtValue(v);
}

/**
 * Spread label y-positions so they are at least `gap` apart, preserving order, inside `[lo, hi]`.
 * When `n` labels cannot fit (see `labelsFit`) the result overflows `hi`; callers should check first.
 */
export function spreadLabels(ys: number[], gap: number, lo: number, hi: number) {
	const idx = ys.map((_, i) => i).sort((a, b) => ys[a] - ys[b]);
	const out = [...ys];
	for (let k = 0; k < idx.length; k++) {
		const i = idx[k];
		out[i] = Math.max(k ? out[idx[k - 1]] + gap : lo, out[i]);
	}
	for (let k = idx.length - 1; k >= 0; k--) {
		const i = idx[k];
		out[i] = Math.min(k < idx.length - 1 ? out[idx[k + 1]] - gap : hi, out[i]);
	}
	return out;
}

/** Minimum centre-to-centre spacing for direct labels: the rendered line height plus a little padding. */
export const labelGap = (lineHeight: number, pad = 2) => lineHeight + pad;

/** True when `n` labels spaced `gap` apart fit between `lo` and `hi`. */
export const labelsFit = (n: number, gap: number, lo: number, hi: number) => (n - 1) * gap <= hi - lo;

/** True when a label moved from `y` to `placed` is far enough from its line end to need a leader line. */
export const isDisplaced = (y: number, placed: number, threshold: number) => Math.abs(placed - y) > threshold;

/** Rough label width (px) for server rendering and the first client paint, before the text can be measured. */
export const estimateLabelWidth = (name: string, fontPx = 14) => Math.ceil(name.length * fontPx * 0.56);

/** Bar with a rounded data-end, square against the baseline. `y0` is the baseline, `y1` the data end. */
export function barPath(x: number, y0: number, y1: number, w: number, r: number, round = true) {
	const top = Math.min(y0, y1), h = Math.abs(y1 - y0);
	if (h < 0.5) return '';
	const rr = round ? Math.min(r, w / 2, h) : 0;
	// square (a radius of 0 from the theme's bar-radius hook, or round = false): a plain rectangle, no degenerate curves
	if (rr <= 0) return `M${x},${y0}V${y1}H${x + w}V${y0}Z`;
	return y1 < y0
		? `M${x},${y0}V${top + rr}Q${x},${top} ${x + rr},${top}H${x + w - rr}Q${x + w},${top} ${x + w},${top + rr}V${y0}Z`
		: `M${x},${y0}V${top + h - rr}Q${x},${top + h} ${x + rr},${top + h}H${x + w - rr}Q${x + w},${top + h} ${x + w},${top + h - rr}V${y0}Z`;
}

/** A keydown handler that runs `fn` on Enter or Space (and stops the page scrolling on Space). */
export const activate = (fn: () => void) => (e: KeyboardEvent) => {
	if (e.key !== 'Enter' && e.key !== ' ') return;
	e.preventDefault();
	fn();
};

/**
 * Where `c` falls among ascending `xs`: the index `i` with `xs[i] <= c < xs[i + 1]` (the last index when `c` is the last x) and the
 * fraction `t` of the way to the next x, measured on a log scale when `log`. `null` outside `[xs[0], xs.at(-1)]`.
 */
export function bracket(xs: number[], c: number, log = false): { i: number; t: number } | null {
	const n = xs.length;
	if (!n || !(c >= xs[0] && c <= xs[n - 1])) return null;
	let lo = 0, hi = n - 1;
	while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (xs[mid] <= c) lo = mid; else hi = mid; }
	if (c >= xs[hi]) return { i: hi, t: 0 };
	const f = log ? Math.log10 : (v: number) => v;
	return { i: lo, t: (f(c) - f(xs[lo])) / (f(xs[hi]) - f(xs[lo])) };
}

/** The value `t` of the way from `a` to `b` (geometric when `log`, so it lands on the straight line a log axis draws); `null` if either end is. */
export function lerp(a: number | null | undefined, b: number | null | undefined, t: number, log = false): number | null {
	if (a == null || (t > 0 && b == null)) return null;
	if (t <= 0) return a;
	return log ? a * (b! / a) ** t : a + (b! - a) * t;
}

/** The least and greatest of `vs` (`[Infinity, -Infinity]` when empty), in a loop: spreading a large array into `Math.min` overflows the stack. */
export function extent(vs: ArrayLike<number>): [number, number] {
	let lo = Infinity, hi = -Infinity;
	for (let i = 0; i < vs.length; i++) {
		const v = vs[i];
		if (v < lo) lo = v;
		if (v > hi) hi = v;
	}
	return [lo, hi];
}

let ctx2d: CanvasRenderingContext2D | undefined;
/**
 * The width in px of the widest of `texts` set in `el`'s font, measured on a shared offscreen canvas (no layout). Digits are measured
 * as the font's widest digit, so the result also holds for `font-variant-numeric: tabular-nums`, which a canvas cannot set.
 */
export function widestText(el: Element, texts: Iterable<string>): number {
	ctx2d ??= document.createElement('canvas').getContext('2d')!;
	const cs = getComputedStyle(el);
	ctx2d.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
	let digit = '0', dw = 0;
	for (const d of '0123456789') { const w = ctx2d.measureText(d).width; if (w > dw) { dw = w; digit = d; } }
	const seen = new Set<string>();
	let max = 0;
	for (const t of texts) {
		const s = t.replace(/\d/g, digit);
		if (seen.has(s)) continue;
		seen.add(s);
		max = Math.max(max, ctx2d.measureText(s).width);
	}
	return max;
}
