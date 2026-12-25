<script module lang="ts">
	import { FRAME_DEFAULTS, type ChartFrameLabels } from './ChartFrame.svelte';

	export type LineChartLabels = ChartFrameLabels & {
		/** Name of the chart in its accessible name when there is no `title`. */
		name: string;
		/** Accessible name of the chart with `cursorInteractive`: like `keys`, with the hint for the cursor keys (arrows, Home, End; Enter when `select`, i.e. `onselect` is set). */
		keysCursor: (name: string, lines: string, select: boolean) => string;
		/** Accessible name of the chart: its title (or `name`), the keyboard hint, and `lines` (the reference lines, horizontal then vertical, from `referenceLine`, joined by commas; empty when there are none). */
		keys: (name: string, lines: string) => string;
		/** One reference line in that accessible name: its label and the value it marks (formatted with `yFormat`, or `xFormat` for a vertical line). */
		referenceLine: (label: string, value: string) => string;
		/** Name of a reference line that has no label (accessible name and table row header). */
		reference: string;
		/** Name of the shaded band when `band.label` is not set. */
		band: string;
		/** Header of the x column in the table view when x is a date. */
		date: string;
		/** Header of the x column in the table view when x is a number. */
		x: string;
		/** Accessible description of the axis titles (`xLabel`, `yLabel`); each is an empty string when not set. Only used when one is set. */
		axes: (x: string, y: string) => string;
		/** What the live region says after the user moves the cursor (`cursorInteractive`): the x and `values` (each series' name and value, joined by commas). */
		cursor: (x: string, values: string) => string;
	};
	const DEFAULTS: LineChartLabels = {
		...FRAME_DEFAULTS,
		name: 'Line chart',
		keys: (name, lines) => `${name}. Use left and right arrow keys to read values.${lines && ` Reference lines: ${lines}.`}`,
		keysCursor: (name, lines, select) => `${name}. Use left and right arrow keys to move the cursor, Home and End for the first and last point${select ? ', Enter to select the nearest point' : ''}.${lines && ` Reference lines: ${lines}.`}`,
		referenceLine: (label, value) => `${label} at ${value}`,
		reference: 'Reference',
		band: 'Band',
		date: 'Date',
		x: 'X',
		axes: (x, y) => [x && `X axis: ${x}.`, y && `Y axis: ${y}.`].filter(Boolean).join(' '),
		cursor: (x, values) => `${x}: ${values}`
	};
</script>

<script lang="ts">
	import { untrack } from 'svelte';
	import ChartFrame from './ChartFrame.svelte';
	import { useLabels } from './labels.js';
	import { cssvars } from './cssvars.js';
	import Tooltip from './Tooltip.svelte';
	import { watchFill } from './fill.js';
	import { safeColor } from '@ruckc/truss-ui';
	import type { Series, Band, ReferenceLine, ChartSelection, CursorValue } from './types.js';
	import { axisProbe, ESTIMATE, everyAxis, numberAxis, timeAxis, type AxisLayout, type Measure, type RotateOption, type TickContext } from './axis-ticks.js';
	import { fmtAxis, fmtValue, fmtX, isPos, linear, logLinear, logTicks, niceTicks, seriesColor, str, spreadLabels, labelGap, labelsFit, isDisplaced, estimateLabelWidth, MAX_SERIES, bracket, lerp, extent, widestText, onFontsLoaded } from './util.js';

	let {
		x,
		series,
		title,
		subtitle,
		height = 240,
		area = false,
		stacked = false,
		zeroBaseline = false,
		directLabels = 'auto',
		yFormat: yFormatProp,
		xFormat,
		band,
		referenceLines = [],
		xScale = 'linear',
		yScale: yScaleKind = 'linear',
		onselect,
		minLabelGap = 10,
		maxTicks,
		tickFormat,
		ticks: xTickValues,
		rotateLabels = false,
		locale = 'en-US',
		labels,
		xLabel,
		yLabel,
		cursor = $bindable(),
		cursorValues = $bindable([]),
		cursorReadout = false,
		cursorInteractive = false
	}: {
		/** Shared x positions: numbers or Dates. */
		x: (number | Date)[];
		/** Max 8 (fixed-order palette, never cycled). Fold extras into "Other" upstream. */
		series: Series[];
		title?: string;
		subtitle?: string;
		/**
		 * Plot height in px (default 240), or `'fill'` to size to the container's height. `'fill'` measures the
		 * parent with a ResizeObserver, so the parent needs a definite height (e.g. `height: 360px`, or a grid/flex
		 * track with a fixed size). A parent with `height: auto` collapses to the 120px minimum.
		 */
		height?: number | 'fill';
		area?: boolean;
		/** Only meaningful with `area`. `true` stacks the series; `'percent'` normalises each x to 100%. Missing values count as 0 in a stack; tooltips and the table show the raw values. */
		stacked?: boolean | 'percent';
		/** Ensures 0 is inside the y-domain. It does not draw a line at 0: add `referenceLines={[{ value: 0 }]}` for that. */
		zeroBaseline?: boolean;
		/**
		 * Name labels at the line ends (2 to 4 series; never for 1 or more than 4). `'auto'` (default) spaces the labels
		 * by their rendered line height, reserves a right margin as wide as the widest label, draws a leader line for
		 * any label moved away from its line end, and falls back to the legend alone when the labels cannot fit the
		 * plot height or would take too much of the width. `true` always draws them (no fallback). `false` is
		 * legend-only. The label text uses a text token; a series-colour marker links it to its line.
		 */
		directLabels?: boolean | 'auto';
		/** Formats y values for axis ticks, tooltip, table and reference lines. Default: compact ticks (1.2K), plain numbers elsewhere. */
		yFormat?: (n: number) => string;
		/** Formats x values (a Date when `x` holds Dates) for axis ticks, tooltip and table. Default: number or date-aware short format. */
		xFormat?: (x: number | Date) => string;
		/**
		 * A chart-level shaded envelope drawn behind the lines (e.g. a confidence or min/max range). `lo` and `hi` align
		 * with `x` by index; `null` in either leaves a gap. It widens the y-domain, appears in the tooltip and table as
		 * `lo – hi` under `label` (default "Band"), and uses `color` (default: the first series' colour).
		 * Ignored when `stacked` is on.
		 */
		band?: Band;
		/**
		 * Emphasised, labelled lines, announced in the chart's accessible name and listed under the table view. Horizontal lines
		 * (`axis: 'y'`, the default) mark a y value and widen the y-domain. Vertical lines (`axis: 'x'`) mark an x value (a number,
		 * or a Date when `x` holds Dates) and are drawn only inside the x domain, which they do not widen; their label sits above the plot.
		 */
		referenceLines?: ReferenceLine[];
		/**
		 * `'log'` plots x on a base-10 log axis with ticks at powers of 10. Points with x <= 0 are dropped (not drawn,
		 * not in the tooltip or table). Ignored for Date x values.
		 */
		xScale?: 'linear' | 'log';
		/**
		 * `'log'` plots y on a base-10 log axis with ticks at powers of 10. Values <= 0 (including band and
		 * reference values) are treated as missing and shown as an em dash; area fills run down to the axis
		 * minimum. `stacked` is ignored (series draw independently).
		 */
		yScale?: 'linear' | 'log';
		/** Called with the nearest `x` / `index`, the `series` and its raw `value` when the plot is clicked (the series nearest the pointer) or Enter / Space is pressed on a position reached with the arrow keys (the first visible series with a value). Also makes the table view's value cells buttons. Sets a pointer cursor on the plot. */
		onselect?: (d: ChartSelection) => void;
		/** Least space (px) between two x-axis labels; ticks thin out until their measured labels keep it. Default 10. */
		minLabelGap?: number;
		/** Most x-axis ticks to show (after the fit by width). */
		maxTicks?: number;
		/**
		 * Text of an x-axis tick (a Date when `x` holds Dates). `ctx.interval` is the density the axis chose (for dates
		 * `{ kind: 'time', unit, step, name }`, e.g. `name: '3h'` or `'1d'`), so the text can follow it: "14:00" at hour steps,
		 * "Dec 4" at day steps. Also `index`, `first` and `boundary` (a new day below 1-day steps). Wins over `xFormat` on the axis;
		 * tooltips and the table keep `xFormat` (the full value of every point).
		 */
		tickFormat?: (x: number | Date, ctx: TickContext) => string;
		/** Exact x-axis ticks (numbers or Dates), drawn as given instead of the automatic choice. */
		ticks?: (number | Date)[];
		/** Opt-in fallback: `true` draws the x labels at -45° (more of them fit; the plot gives up bottom room for them); `'auto'` only when level labels would have to thin out. Default `false`. */
		rotateLabels?: RotateOption;
		/** Locale of the default date texts (axis, tooltip, table). Default `'en-US'`. */
		locale?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<LineChartLabels>;
		/**
		 * Title of the x axis, drawn under the tick labels, part of the chart's accessible description (`labels.axes`)
		 * and the header of the table's x column. Put the unit in it ("Crank angle (°)"). It is not repeated in the tooltip or the
		 * readout: for units there, format the values with `xFormat`.
		 */
		xLabel?: string;
		/**
		 * Title of the y axis, drawn rotated along it (the left margin grows to fit the widest tick beside it) and part of the accessible
		 * description. Put the unit in it ("Velocity (mm/s)"). It is not used in the tooltip, readout or table: for units there, format the
		 * values with `yFormat`.
		 */
		yLabel?: string;
		/**
		 * A vertical marker at this x (a number, or a Date when `x` holds Dates), with a dot where it meets each visible series. Bindable.
		 * Cheap to update every animation frame: only the marker's transform and its dots move, the axes and lines are not redrawn.
		 * Between two points the values are interpolated along the drawn line; next to a missing value (a gap) a series has no dot and a
		 * `null` value; on a stacked area, where the stack runs through a gap as 0, the dot stays on the stack and the value is still `null`.
		 * Outside the x domain (or not a number) the cursor is ignored: nothing is drawn and `cursorValues` is empty. Needs `x` in
		 * ascending order. Setting it from code is never announced.
		 */
		cursor?: number | Date;
		/**
		 * Read-only output, bind it to read the values at `cursor`: one entry per visible series, in order (`[]` when the cursor is unset or
		 * ignored). Written on the client only (not during server rendering), and only when a series or a value changed.
		 */
		cursorValues?: CursorValue[];
		/** Shows the x and the values at `cursor` in a row above the plot (formatted with `xFormat` / `yFormat`; a missing value is an em dash). It is not a live region. */
		cursorReadout?: boolean;
		/**
		 * Lets the user set `cursor`: drag on the plot with the primary button (any x, kept inside the domain), or Left / Right arrow keys
		 * (the previous / next x point) and Home / End. Those moves are announced politely (`labels.cursor`, 250 ms after the last key, a
		 * drag once when it ends). The arrow keys then move the cursor instead of the tooltip, Enter / Space select the point nearest the
		 * cursor (`onselect`), and the click that ends a drag does not select.
		 */
		cursorInteractive?: boolean;
	} = $props();

	const L = useLabels('LineChart', DEFAULTS, () => labels);

	const yFormat = $derived(yFormatProp ?? fmtValue);
	const yTick = $derived(yFormatProp ?? fmtAxis);

	let hidden = $state<string[]>([]);
	let hover = $state<number | null>(null);

	const isDate = $derived(x[0] instanceof Date);
	const xLog = $derived(xScale === 'log' && !isDate);
	const yLog = $derived(yScaleKind === 'log');
	/** Indices of x kept after dropping non-positive x on a log axis. */
	const ix = $derived(x.map((_, i) => i).filter((i) => !xLog || +x[i] > 0));
	const clean = (v: number | null | undefined) => (v == null || (yLog && !isPos(v)) ? null : v);
	const pick = (vals: (number | null)[]) => ix.map((i) => clean(vals[i]));
	const all = $derived(series.slice(0, MAX_SERIES).map((s, i) => ({ ...s, i, color: safeColor(s.color) ?? seriesColor(i), values: pick(s.values) })));
	const vis = $derived(all.filter((s) => !hidden.includes(s.name)));
	const xs = $derived(ix.map((i) => +x[i]));
	const isStack = $derived(area && !!stacked && !yLog);
	const percent = $derived(isStack && stacked === 'percent');
	const bandData = $derived(band && !isStack ? { lo: pick(band.lo), hi: pick(band.hi) } : null);
	const bandAt = (i: number) => { const lo = bandData?.lo[i], hi = bandData?.hi[i]; return lo != null && hi != null ? { lo, hi } : null; };
	const bandColor = $derived(safeColor(band?.color) ?? all[0]?.color ?? 'var(--tr-outline)');
	const bandLabel = $derived(band?.label ?? L.band);
	/** Horizontal reference lines (`axis: 'y'`, the default). */
	const refs = $derived(referenceLines.flatMap((r) => (r.axis !== 'x' && (!yLog || isPos(r.value)) ? [r] : [])));
	const xExt = $derived(extent(xs));
	const xMin = $derived(xExt[0]);
	const xMax = $derived(xExt[1]);
	/** Vertical reference lines (`axis: 'x'`) inside the x domain, as numbers. */
	const xRefs = $derived(referenceLines.flatMap((r) => (r.axis === 'x' && +r.value >= xMin && +r.value <= xMax ? [{ value: +r.value, label: r.label }] : [])));
	const xSpan = $derived(xMax - xMin);
	/** Smallest gap between neighbouring x values: below a day, dates show their time of day in the tooltip and table. */
	const xStep = $derived(xs.reduce((a, v, i) => (i ? Math.min(a, Math.abs(v - xs[i - 1])) : a), Infinity));
	const fx = (v: number) => (xFormat ? xFormat(isDate ? new Date(v) : v) : fmtX(v, xSpan, isDate, xSpan <= 1728e5 || xStep < 864e5, locale));
	/** The x-axis label measure: an estimate until the probe in the svg is mounted, then the real font. */
	let measure = $state<Measure>(ESTIMATE);
	const asX = (v: number) => (isDate ? new Date(v) : v);
	/** The x ticks and their labels for plot width `w` and x scale `X`: thinned until the measured labels fit (#351). */
	const xAxis = (X: (v: number) => number, w: number): AxisLayout<number> => {
		if (!xs.length) return { interval: null, ticks: [], rotated: false, extent: 0 };
		const lo = xMin, hi = xMax;
		const format = tickFormat ? (v: number, c: TickContext) => str(tickFormat(asX(v), c)) : xFormat ? (v: number) => str(xFormat(asX(v))) : undefined;
		const o = { pos: X, measure, lo: 0, hi: w, gap: minLabelGap, maxTicks, rotate: rotateLabels, ticks: xTickValues?.map((t) => +t) };
		if (isDate) return timeAxis(lo, hi, { ...o, format, locale, minStep: xStep });
		const fmt = format ?? fmtValue;
		if (xLog) return everyAxis(logTicks(lo, hi).ticks.filter((t) => t >= lo && t <= hi), { ...o, format: fmt });
		if (xs.length <= 8) return everyAxis(xs, { ...o, format: fmt });
		const start = niceTicks(lo, hi, Math.max(2, Math.floor(w / 100))).ticks;
		return numberAxis(lo, hi, { ...o, format: fmt, startStep: start[1] - start[0] });
	};
	const refsText = $derived([...refs.map((r) => L.referenceLine(r.label ?? L.reference, yFormat(r.value))), ...xRefs.map((r) => L.referenceLine(r.label ?? L.reference, fx(r.value)))].join(', '));
	const axesText = $derived(xLabel || yLabel ? L.axes(xLabel || '', yLabel || '') : undefined);

	let readoutEl = $state<HTMLElement>();
	/** Bumped when web fonts finish loading, so the readout's slots are measured again in the real fonts. */
	let fontsLoaded = $state(0);
	$effect(() => {
		if (readoutEl) return onFontsLoaded(() => fontsLoaded++);
	});
	/**
	 * The readout's slot widths, set once per data and formats (never per cursor move), and again when fonts load: the widest formatted
	 * x and value the cursor can show. The candidates are the data's texts (every point, or, above 2,000 per axis, about 2,000 evenly
	 * spaced ones plus up to 32 with the longest plain `String(v)`: formatting 100k values takes most of a second, that pass a tenth)
	 * and the ends of each range, also nudged off round numbers (an interpolated value has more digits than the data). Each distinct text is measured on a canvas in its slot's font, read off the hidden probes. Slots keep an 8ch floor (CSS).
	 */
	$effect(() => {
		const el = readoutEl;
		if (!el) return;
		void fontsLoaded;
		const ys: number[] = [];
		for (const s of vis) for (const v of s.values) if (v != null) ys.push(v);
		const [lo, hi] = extent(ys);
		const nudge = (a: number, b: number) => [a, b, a + (b - a) * 0.123457, b - (b - a) * 0.123457];
		const texts = (vals: number[], ends: number[], f: (v: number) => string) => {
			const out = new Set<string>();
			const step = Math.max(1, Math.floor(vals.length / SAMPLE));
			for (let i = 0; i < vals.length; i += step) out.add(f(vals[i]));
			if (step > 1) {
				// a cheap pass for the values whose plain text is longest: the likeliest to format long too
				let n = 0, long: number[] = [];
				for (const v of vals) {
					const k = String(v).length;
					if (k > n) { n = k; long = [v]; }
					else if (k === n && long.length < 32) long.push(v);
				}
				for (const v of long) out.add(f(v));
			}
			for (const v of ends) out.add(f(v));
			return out;
		};
		const [xp, yp] = el.querySelectorAll<HTMLElement>('.rprobe');
		const rx = widestText(xp, texts(xs, xs.length ? nudge(xMin, xMax) : [], (v) => str(fx(v))));
		const rv = widestText(yp, texts(ys, ys.length ? nudge(lo, hi) : [], (v) => str(yFormat(v))));
		el.style.setProperty('--trc-rx-w', `${Math.ceil(rx)}px`);
		el.style.setProperty('--trc-rv-w', `${Math.ceil(rv)}px`);
	});
	const valueText = (v: number | null) => (v == null ? '—' : yFormat(v));
	const curText = (c: NonNullable<typeof cur>) => L.cursor(fx(c.c), c.pts.map((p) => `${p.s.name} ${valueText(p.value)}`).join(', '));
	/** The live region's text: written only by the user's own cursor moves, never by `cursor` changing from code. */
	let announce = $state('');
	let dragging = false;
	/** The pointer moved while the button was down: the click that ends that drag is not a selection. */
	let scrubbed = false;
	/** Where the press began: a drag is a move of more than 3px (Chrome sends a still pointer a move when the content under it changes). */
	let downX = 0;
	/** A touch press whose cursor is not set yet (see onpointerdown). */
	let touchWait = false;
	let sayFrame = 0;
	let sayTimer: ReturnType<typeof setTimeout> | undefined;
	$effect(() => () => { clearTimeout(sayTimer); cancelAnimationFrame(sayFrame); });
	const setCursor = (v: number) => (cursor = isDate ? new Date(v) : v);
	/** The x under pixel `px` of a plot running from `x0` to `x1`, kept inside the domain. */
	const xAt = (px: number, x0: number, x1: number) => {
		const f = (px - x0) / (x1 - x0);
		// the ends exactly: 10 ** log10(7000) is 7000.000000000002, just outside the domain
		if (!(f > 0)) return xMin;
		if (f >= 1) return xMax;
		return xLog ? 10 ** (Math.log10(xMin) + f * (Math.log10(xMax) - Math.log10(xMin))) : xMin + f * xSpan;
	};
	/**
	 * Announces the cursor 250 ms after the last move (a held arrow key says only where it stopped). The same text again (a key held at an
	 * edge) is cleared first and set on the next frame, so a screen reader reads it again.
	 */
	const said = () => {
		// the text of this move, taken now: a change from code in the next 250 ms must not be what gets announced
		const text = cur ? curText(cur) : '';
		clearTimeout(sayTimer);
		sayTimer = setTimeout(() => {
			if (text !== announce) announce = text;
			else { announce = ''; sayFrame = requestAnimationFrame(() => (announce = text)); }
		}, 250);
	};
	/**
	 * Enter / Space on an interactive cursor: the x point nearest the cursor, for the first visible series with a value there; when no
	 * series has one (a gap), the other neighbouring point. Whether something was selected (else the key keeps its default, Space scrolls).
	 */
	function selectAtCursor() {
		const b = cursor == null ? null : bracket(xs, +cursor, xLog);
		if (!b) return false;
		for (const i of b.t < 0.5 ? [b.i, b.i + 1] : [b.i + 1, b.i]) {
			const s = vis.find((q) => q.values[i] != null);
			if (s) { choose(i, s.name); return true; }
		}
		return false;
	}
	/** Left / Right / Home / End on an interactive cursor: to the previous / next x point (or the first / last). */
	function stepCursor(key: string) {
		const b = cursor == null ? null : bracket(xs, +cursor, xLog);
		const last = xs.length - 1;
		const i = key === 'Home' ? 0 : key === 'End' ? last : !b ? (key === 'ArrowRight' ? 0 : last) : key === 'ArrowRight' ? Math.min(last, b.i + 1) : b.t > 0 ? b.i : Math.max(0, b.i - 1);
		setCursor(xs[i]);
	}
	/**
	 * The x reference labels are the tick size at weight 600; the measure is the regular-weight tick font, so a label is taken as 10% wider
	 * than it measures (bold glyphs run about that much wider), enough to keep it inside the svg at the plot edges.
	 */
	const REF_LABEL_WIDTH = 1.1;
	/** Above this many values on an axis, the readout's slot widths are measured from an even sample of them (plus the range ends). */
	const SAMPLE = 2000;
	const rangeText = (b: { lo: number; hi: number }) => `${yFormat(b.lo)} – ${yFormat(b.hi)}`;

	let wrap = $state<HTMLElement>();
	let fillH = $state(240);
	const fill = $derived(height === 'fill');
	const H = $derived(height === 'fill' ? fillH : height);
	$effect(() => {
		if (!fill || !wrap) return;
		return watchFill(wrap, (h) => (fillH = h));
	});
	/** Per visible series: [lo, hi] band at each x (stacked), else lo = 0, hi = value. */
	const bands = $derived.by(() => {
		if (!isStack) return vis.map((s) => s.values.map((v) => (v == null ? null : { lo: 0, hi: v })));
		const out = vis.map((s) => s.values.map(() => ({ lo: 0, hi: 0 })));
		xs.forEach((_, i) => {
			const total = percent ? vis.reduce((a, s) => a + Math.abs(s.values[i] ?? 0), 0) || 1 : 1;
			let acc = 0;
			vis.forEach((s, k) => {
				const v = percent ? (Math.abs(s.values[i] ?? 0) / total) * 100 : (s.values[i] ?? 0);
				out[k][i] = { lo: acc, hi: acc + v };
				acc += v;
			});
		});
		return out;
	});
	/**
	 * The cursor: its x and, per visible series, the interpolated raw value and the (stacked) height its dot sits at. Only the cursor
	 * block of the markup reads this, so an update moves the marker without touching the axes or the lines.
	 */
	const cur = $derived.by(() => {
		const c = cursor == null ? NaN : +cursor;
		const b = bracket(xs, c, xLog);
		if (!b) return null;
		return {
			c,
			pts: vis.map((s, si) => {
				const v = lerp(s.values[b.i], s.values[b.i + 1], b.t, yLog);
				// a stack runs through a gap (as 0): its dot stays on the stack; a plain line has none there
				return { s, value: v, y: v == null && !isStack ? null : lerp(bands[si][b.i]!.hi, bands[si][b.i + 1]?.hi, b.t, yLog) };
			})
		};
	});
	$effect.pre(() => {
		const next = cur ? cur.pts.map((p) => ({ series: p.s.name, value: p.value, color: p.s.color })) : [];
		const prev = untrack(() => cursorValues);
		// a cursor that moved inside a flat stretch (or stayed out of the domain) changes nothing: no write, no update upstream
		if (prev.length === next.length && next.every((n, k) => n.series === prev[k].series && n.value === prev[k].value && n.color === prev[k].color)) return;
		cursorValues = next;
	});
	// only read in percent mode, which is always stacked: every band is then filled in
	const share = (i: number, k: number) => { const b = bands[k][i]!; return b.hi - b.lo; };
	// built in script: interpolating in markup would add unreachable `?? ''` branches
	const areaPath = (seg: number[], X: (v: number) => number, Y: (v: number) => number, k: number) =>
		`M${seg.map((i) => `${X(xs[i])},${Y(bands[k][i]!.hi)}`).join(' L')} L${seg.toReversed().map((i) => `${X(xs[i])},${Y(bands[k][i]!.lo)}`).join(' L')}Z`;
	const tipName = (name: string, i: number, k: number) => `${name}${percent && vis[k].values[i] != null ? ` · ${fmtValue(share(i, k))}%` : ''}`;
	const cellText = (s: (typeof all)[number], i: number) =>
		`${s.values[i] == null ? '—' : str(yFormat(s.values[i]!))}${percent && s.values[i] != null && !hidden.includes(s.name) ? ` (${fmtValue(share(i, vis.indexOf(s)))}%)` : ''}`;
	/** Direct labels are possible: not switched off, and 2 to 4 series. */
	const cand = $derived(directLabels !== false && all.length > 1 && all.length <= 4);
	let svgEl = $state<SVGSVGElement>();
	/** Rendered label metrics; null until measured (server render, first client paint), when estimates stand in. */
	let meas = $state<{ lh: number; w: Record<string, number> } | null>(null);
	$effect(() => {
		if (!cand || !svgEl) return;
		const el = svgEl, names = all.map((s) => s.name);
		const measure = () => {
			// the fonts can settle after the probes have left (the labels re-laid out): nothing to measure then
			const probes = [...el.querySelectorAll<SVGTextElement>('text.dprobe')];
			if (probes.length < names.length) return;
			const cs = getComputedStyle(probes[0]);
			meas = { lh: parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.4, w: Object.fromEntries(names.map((n, i) => [n, probes[i].getComputedTextLength()])) };
		};
		measure();
		// web fonts that arrive later (ready, or any later loadingdone) change the label widths: measured again, once per frame
		return onFontsLoaded(measure);
	});
	/** Reports position `i` (into the kept x) for the series called `name`. */
	const choose = (i: number, name: string) => {
		const v = all.find((s) => s.name === name)?.values[i];
		if (v != null) onselect?.({ index: ix[i], x: x[ix[i]], series: name, value: v });
	};
	const items = $derived(all.map((s) => ({ name: s.name, color: s.color, hidden: hidden.includes(s.name) })));
	const toggle = (n: string) => (hidden = hidden.includes(n) ? hidden.filter((h) => h !== n) : [...hidden, n]);

	const yDom = $derived.by(() => {
		let lo = Infinity, hi = -Infinity;
		const add = (v: number) => { if (!yLog || v > 0) { lo = Math.min(lo, v); hi = Math.max(hi, v); } };
		for (const b of bands) for (const v of b) if (v != null) { add(v.lo); add(v.hi); }
		for (let i = 0; i < xs.length; i++) { const b = bandAt(i); if (b) { add(b.lo); add(b.hi); } }
		for (const r of refs) add(r.value);
		if (percent) hi = 100;
		if (!isFinite(lo)) { lo = yLog ? 1 : 0; hi = yLog ? 10 : 1; }
		if (!yLog && (area || zeroBaseline)) lo = Math.min(lo, 0);
		return yLog ? logTicks(lo, hi) : niceTicks(lo, hi, 5);
	});

	function segments(values: (number | null)[], forceGaps = false) {
		if (isStack && !forceGaps) return [values.map((_, i) => i)];
		const out: number[][] = [];
		let cur: number[] = [];
		values.forEach((v, i) => { if (v == null) { if (cur.length) out.push(cur); cur = []; } else cur.push(i); });
		if (cur.length) out.push(cur);
		return out;
	}
</script>

{#snippet chart()}
<ChartFrame {title} {subtitle} {items} ontoggle={toggle} labels={{ chart: L.chart, table: L.table, legend: L.legend }}>
	{#snippet plot(w, uid)}
		{const height = $derived(H)}
		{const endAt = $derived(vis.map((s, si) => ({ s, si, xi: s.values.findLastIndex((v) => v != null) })).filter((e) => e.xi >= 0))}
		{const lh = $derived(meas?.lh ?? 20)}
		{const gap = $derived(labelGap(lh))}
		{const widest = $derived(Math.max(0, ...endAt.map((e) => meas?.w[e.s.name] ?? estimateLabelWidth(e.s.name))))}
		{const gutter = $derived(24 + Math.ceil(widest) + 6)}
		{const top = $derived(xRefs.some((r) => r.label) ? 28 : 12)}
		{const left = $derived(yLabel ? Math.max(64, Math.ceil(Math.max(...yDom.ticks.map((t) => measure.width(str(yTick(t)))))) + 30) : 46)}
		{const tb = $derived(xLabel ? 18 : 0)}
		{const show = $derived(cand && (directLabels === true || (labelsFit(endAt.length, gap, top + lh / 2, height - 26 - tb - lh / 2) && gutter <= w * 0.4)))}
		{const right = $derived(show ? gutter : 14)}
		{const X = $derived((xLog ? logLinear : linear)(xMin, xMax, left, w - right))}
		{const ax = $derived(xAxis(X, w))}
		{const m = $derived({ top, right, bottom: Math.max(26, ax.extent) + tb, left })}
		{const Y = $derived((yLog ? logLinear : linear)(yDom.min, yDom.max, height - m.bottom, top))}
		{const ends = $derived(endAt.map((e) => ({ s: e.s, xi: e.xi, y: Y(bands[e.si][e.xi]!.hi) })))}
		{const labelLo = $derived(top + lh / 2)}
		{const labelHi = $derived(height - m.bottom - lh / 2)}
		{const labelY = $derived(spreadLabels(ends.map((e) => e.y), gap, labelLo, labelHi))}

		{#if cursorReadout}
			<div class="readout" bind:this={readoutEl}>
				<!-- empty hidden probes that carry the slots' own fonts, read when measuring the slots on a canvas (#374) -->
				<span class="rprobe rprobe-x" aria-hidden="true"></span><b class="rprobe" aria-hidden="true"></b>
				{#if cur}
					<span class="rx">{fx(cur.c)}</span>
					<!-- over the stable series, not the per-frame points: the swatches are styled once, only the value text changes -->
					{#each vis as s, si (s.name)}
						<span class="rv"><span class="line-key" {@attach cssvars(() => ({ background: s.color }))}></span><b>{valueText(cur.pts[si].value)}</b> <span class="name">{s.name}</span></span>
					{/each}
				{/if}
			</div>
		{/if}<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions --><svg
			data-plot bind:this={svgEl} width={w} {height} role="group" tabindex="0" class={{ act: !!onselect, drag: cursorInteractive }}
			aria-label={cursorInteractive ? L.keysCursor(title ?? L.name, refsText, !!onselect) : L.keys(title ?? L.name, refsText)}
			aria-describedby={axesText && `${uid}-axes`}
			onpointerdown={cursorInteractive && xs.length ? (e) => {
				scrubbed = false;
				if (e.button !== 0 || !e.isPrimary) return;
				e.preventDefault(); // no text selection while scrubbing; focus is set here instead
				e.currentTarget.focus({ preventScroll: true });
				e.currentTarget.setPointerCapture(e.pointerId);
				dragging = true;
				downX = e.clientX;
				// a touch may turn into a page scroll (pointercancel): its cursor waits for the first move, or the lift of a tap
				touchWait = e.pointerType === 'touch';
				if (!touchWait) setCursor(xAt(e.clientX - e.currentTarget.getBoundingClientRect().left, m.left, w - m.right));
			} : undefined}
			onpointerup={(e) => {
				if (!dragging) return;
				if (touchWait) setCursor(xAt(e.clientX - e.currentTarget.getBoundingClientRect().left, m.left, w - m.right));
				dragging = touchWait = false;
				said();
			}}
			onpointercancel={() => (dragging = touchWait = false)}
			onpointermove={(e) => {
				const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
				if (dragging) {
					// the hover dot stays until the press becomes a drag: removing the element under the press would cancel its click
					if (Math.abs(e.clientX - downX) > 3) { scrubbed = true; hover = null; }
					touchWait = false;
					setCursor(xAt(px, m.left, w - m.right));
					return;
				}
				let best = 0;
				for (let i = 1; i < xs.length; i++) if (Math.abs(X(xs[i]) - px) < Math.abs(X(xs[best]) - px)) best = i;
				hover = best;
			}}
			onclick={onselect && ((e) => {
				if (scrubbed) { scrubbed = false; return; }
				const r = e.currentTarget.getBoundingClientRect();
				const px = e.clientX - r.left, py = e.clientY - r.top;
				let best = 0;
				for (let i = 1; i < xs.length; i++) if (Math.abs(X(xs[i]) - px) < Math.abs(X(xs[best]) - px)) best = i;
				let k = -1;
				vis.forEach((s, si) => { if (bands[si][best] != null && (k < 0 || Math.abs(Y(bands[si][best]!.hi) - py) < Math.abs(Y(bands[k][best]!.hi) - py))) k = si; });
				if (k >= 0) choose(best, vis[k].name);
			})}
			onpointerleave={() => (hover = null)}
			onblur={() => (hover = null)}
			onkeydown={(e) => {
				if (cursorInteractive && xs.length && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) { stepCursor(e.key); said(); }
				// nothing at the cursor (none set, outside the domain, a gap): Enter / Space fall through to the hover position below
				else if (cursorInteractive && onselect && (e.key === 'Enter' || e.key === ' ') && selectAtCursor()) { /* selected */ }
				else if (e.key === 'ArrowRight') hover = Math.min(xs.length - 1, (hover ?? -1) + 1);
				else if (e.key === 'ArrowLeft') hover = Math.max(0, (hover ?? xs.length) - 1);
				else if (e.key === 'Escape') hover = null;
				// with the cursor interactive, Space never scrolls the page, even with nothing to select
				else if ((e.key === 'Enter' || e.key === ' ') && onselect && (hover != null || (cursorInteractive && e.key === ' '))) { const h = hover, s = h == null ? undefined : vis.find((q) => q.values[h] != null); if (s) choose(h!, s.name); }
				else return;
				e.preventDefault();
			}}
		>
			<!-- the accessible description; the id comes from the frame, so LineChart takes no id of its own (#374) -->
			{#if axesText}<desc id="{uid}-axes">{axesText}</desc>{/if}
			{#each yDom.ticks as t}
				<line class="grid" x1={m.left} x2={w - m.right} y1={Y(t)} y2={Y(t)} />
				<text class="tick" x={m.left - 8} y={Y(t)} text-anchor="end" dominant-baseline="middle">{yTick(t)}</text>
			{/each}
			{#each ax.ticks as t}
				{#if ax.rotated}
					<text class="tick xt" data-v={t.value} x={t.x} y={height - m.bottom + 12} text-anchor="end" transform="rotate(-45 {t.x} {height - m.bottom + 12})">{t.text}</text>
				{:else}
					<text class="tick xt" data-v={t.value} x={t.x} y={height - 8 - tb} text-anchor="middle">{t.text}</text>
				{/if}
			{/each}
			{#if xLabel}<text class="axtitle xtitle" aria-hidden="true" x={(m.left + w - m.right) / 2} y={height - 4} text-anchor="middle">{xLabel}</text>{/if}
			{#if yLabel}<text class="axtitle ytitle" aria-hidden="true" transform="rotate(-90)" x={-(m.top + height - m.bottom) / 2} y="12" text-anchor="middle">{yLabel}</text>{/if}
			<text class="xprobe" visibility="hidden" aria-hidden="true" {@attach axisProbe((v) => (measure = v))}></text>

			{#if bandData}
				{#each segments(bandData.lo.map((_, i) => (bandAt(i) ? 0 : null)), true) as seg}
					<path class="band" fill={bandColor} d="M{seg.map((i) => `${X(xs[i])},${Y(bandAt(i)!.hi)}`).join(' L')} L{seg.toReversed().map((i) => `${X(xs[i])},${Y(bandAt(i)!.lo)}`).join(' L')}Z" />
				{/each}
			{/if}

			{#each vis as s, si (s.name)}
				{#if area}
					{#each segments(s.values) as seg}
						<path class={['area', { stack: isStack }]} fill={s.color}
							d={areaPath(seg, X, Y, si)} />
					{/each}
				{/if}
				<path class="line" pathLength="1" stroke={s.color} color={s.color} d={segments(s.values).map((seg) => seg.map((i, k) => `${k ? 'L' : 'M'}${X(xs[i]).toFixed(1)},${Y(bands[si][i]!.hi).toFixed(1)}`).join(' ')).join(' ')} />
			{/each}
			<path class="axisline" d="M{m.left},{m.top}V{height - m.bottom}H{w - m.right}" />

			{#each refs as r}
				<line class="ref" x1={m.left} x2={w - m.right} y1={Y(r.value)} y2={Y(r.value)} />
				{#if r.label}<text class="reflabel" x={m.left + 4} y={Y(r.value) - 4}>{r.label}</text>{/if}
			{/each}
			{#each xRefs as r}
				<line class="ref xref" x1={X(r.value)} x2={X(r.value)} y1={m.top} y2={height - m.bottom} />
				<!-- centred on the line, but kept inside the svg at the edges (centred, so the same in RTL) -->
				{#if r.label}{const half = $derived(Math.min(w / 2, (measure.width(r.label) * REF_LABEL_WIDTH) / 2))}<text class="reflabel xreflabel" x={Math.min(Math.max(X(r.value), half), w - half)} y={m.top - 6} text-anchor="middle">{r.label}</text>{/if}
			{/each}

			{#if cand}
				<g class="probes" visibility="hidden" aria-hidden="true">{#each all as s}<text class="dprobe" x="0" y="0">{s.name}</text>{/each}</g>
			{/if}
			{#if show}
				{#each ends as e, k}
					{#if isDisplaced(e.y, labelY[k], lh / 3)}
						<line class="leader" stroke={e.s.color} x1={X(xs[e.xi]) + 2} y1={e.y} x2={w - m.right + 12} y2={labelY[k]} />
					{/if}
					<circle class="dkey" fill={e.s.color} cx={w - m.right + 16} cy={labelY[k]} r="3.5" />
					<text class="direct" x={w - m.right + 24} y={labelY[k]} dominant-baseline="middle">{e.s.name}</text>
				{/each}
			{/if}

			{#if cur}
				<!-- only a transform and the dots' cy change as the cursor moves (#374) -->
				<g class="cursor" transform="translate({X(cur.c)} 0)">
					<line x1="0" x2="0" y1={m.top} y2={height - m.bottom} />
					{#each cur.pts as p (p.s.name)}
						{#if p.y != null}<circle class="cdot" cx="0" cy={Y(p.y)} r="4" fill={p.s.color} />{/if}
					{/each}
				</g>
			{/if}
			{#if hover != null}
				<line class="cross" x1={X(xs[hover])} x2={X(xs[hover])} y1={m.top} y2={height - m.bottom} />
				{#each vis as s, si}
					{#if bands[si][hover] != null}<circle class="dot" cx={X(xs[hover])} cy={Y(bands[si][hover]!.hi)} r="4" fill={s.color} />{/if}
				{/each}
			{/if}
		</svg>{#if cursorInteractive}<div class="sr" aria-live="polite" aria-atomic="true">{announce}</div>{/if}{#if hover != null}
			<Tooltip x={X(xs[hover])} y={height / 2} width={w}>
				<div class="head">{fx(xs[hover])}</div>
				{#each vis as s, si}
					<div class="row"><span class="line-key" {@attach cssvars(() => ({ background: s.color }))}></span><b>{s.values[hover] == null ? '—' : yFormat(s.values[hover]!)}</b><span class="name">{tipName(s.name, hover, si)}</span></div>
				{/each}
				{#if bandAt(hover)}
					<div class="row"><span class="band-key" {@attach cssvars(() => ({ background: bandColor }))}></span><b>{rangeText(bandAt(hover)!)}</b><span class="name">{bandLabel}</span></div>
				{/if}
			</Tooltip>
		{/if}
	{/snippet}

	{#snippet table()}
		<table>
			<thead><tr><th>{xLabel || (isDate ? L.date : L.x)}</th>{#each all as s}<th>{s.name}</th>{/each}{#if bandData}<th>{bandLabel}</th>{/if}</tr></thead>
			<tbody>
				{#each xs as v, i}
					<tr><td>{fx(v)}</td>{#each all as s}<td>{#if onselect && s.values[i] != null}<button type="button" class="act" onclick={() => choose(i, s.name)}>{cellText(s, i)}</button>{:else}{cellText(s, i)}{/if}</td>{/each}{#if bandData}<td>{bandAt(i) ? rangeText(bandAt(i)!) : '—'}</td>{/if}</tr>
				{/each}
			</tbody>
			{#if refs.length || xRefs.length}
				<tfoot>
					{#each refs as r}<tr><th scope="row">{r.label ?? L.reference}</th><td colspan={all.length + (bandData ? 1 : 0)}>{yFormat(r.value)}</td></tr>{/each}
					{#each xRefs as r}<tr><th scope="row">{r.label ?? L.reference}</th><td colspan={all.length + (bandData ? 1 : 0)}>{fx(r.value)}</td></tr>{/each}
				</tfoot>
			{/if}
		</table>
	{/snippet}
</ChartFrame>
{/snippet}

{#if fill}
	<div class="fillwrap" bind:this={wrap}>{@render chart()}</div>
{:else}
	{@render chart()}
{/if}

<style>
	svg { display: block; outline: none; overflow: visible; }
	svg.act { cursor: pointer; }
	svg:focus-visible { border-radius: var(--tr-radius-sm); box-shadow: var(--tr-focus-ring); }
	.grid { stroke: var(--tr-chart-grid-color, var(--tr-outline-variant)); stroke-opacity: var(--tr-chart-grid-opacity, 0.6); stroke-dasharray: var(--tr-chart-grid-dash, none); stroke-width: 1; }
	/* the axis lines (left and bottom edge of the plot): none in classic, ink in a theme that draws them */
	.axisline { fill: none; stroke: var(--tr-chart-axis-color, none); stroke-width: var(--tr-chart-axis-width, 1); shape-rendering: crispEdges; pointer-events: none; }
	.tick, .xprobe { fill: var(--tr-chart-tick-color, var(--tr-on-surface-variant)); font-family: var(--tr-chart-tick-font, inherit); font-size: var(--tr-text-xs); font-variant-numeric: tabular-nums; }
	.line { fill: none; stroke-width: var(--tr-chart-line-width, 2); stroke-linejoin: round; stroke-linecap: round; filter: var(--tr-chart-line-glow, none); }
	/* an unstacked area: its tint, and an optional fade toward the baseline (a mask image, e.g. linear-gradient(#000, transparent)) */
	.area { fill-opacity: var(--tr-chart-area-opacity, 0.14); -webkit-mask-image: var(--tr-chart-area-fade, none); mask-image: var(--tr-chart-area-fade, none); }
	.area.stack { fill-opacity: 0.55; -webkit-mask-image: none; mask-image: none; }
	/* the load orchestration a theme can opt into (--tr-load-dur, 0s by default; no travel under reduced motion): the lines draw in
	   along their length (pathLength 1) and the areas rise from the baseline. Nothing stays applied once it ends. */
	.line, .area { animation-duration: calc(var(--tr-load-dur, 0s) * var(--tr-motion-distance)); animation-timing-function: var(--tr-load-ease, var(--tr-ease)); animation-fill-mode: backwards; }
	.line { animation-name: tr-draw; }
	.area { animation-name: tr-rise; transform-box: fill-box; transform-origin: 50% 100%; }
	@keyframes tr-draw { from { stroke-dasharray: 1; stroke-dashoffset: 1; } to { stroke-dasharray: 1; stroke-dashoffset: 0; } }
	@keyframes tr-rise { from { opacity: 0; transform: scaleY(0.6); } }
	.band { fill-opacity: 0.18; stroke: none; }
	.ref { stroke: var(--tr-on-surface); stroke-width: 1.5; stroke-dasharray: 6 3; }
	.reflabel { fill: var(--tr-on-surface); font-size: var(--tr-text-xs); font-weight: 600; }
	.band-key { width: 12px; height: 8px; border-radius: 2px; flex: none; opacity: 0.4; }
	.fillwrap { height: 100%; min-height: 0; overflow: hidden; }
	.leader { stroke-width: 1; stroke-opacity: 0.7; }
	.direct, .dprobe { fill: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); font-weight: 600; }
	svg.drag { touch-action: pan-y; }
	.axtitle { fill: var(--tr-on-surface-variant); font-size: var(--tr-text-xs); font-weight: 600; }
	/* the cursor (#374): a primary-coloured marker, distinct from the dashed hover crosshair */
	.cursor { pointer-events: none; }
	.cursor line { stroke: var(--tr-primary); stroke-width: 1.5; }
	.cdot { stroke: var(--tr-surface-container-low); stroke-width: 2; }
	/* the value slots have a fixed least width, so the row wraps by its width alone, not by the values a moving cursor shows (#374) */
	.readout { position: relative; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; min-height: 1.5em; margin-block-end: 4px; font-size: var(--tr-text-sm); font-variant-numeric: tabular-nums; }
	/* the slots: at least 8ch, and as wide as the widest x / value the data can show (measured, --trc-rx-w / --trc-rv-w) */
	.rx { min-width: max(8ch, var(--trc-rx-w, 0px)); color: var(--tr-on-surface-variant); font-weight: 600; white-space: nowrap; }
	.rprobe { position: absolute; visibility: hidden; white-space: nowrap; pointer-events: none; }
	.rprobe-x { font-weight: 600; }
	.rv { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }
	.rv b { display: inline-block; min-width: max(8ch, var(--trc-rv-w, 0px)); color: var(--tr-on-surface); text-align: end; }
	/* visually hidden, the same rule as the other charts' live regions (the package has no shared utility) */
	.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
	.cross { stroke: var(--tr-outline); stroke-width: 1; stroke-dasharray: 3 3; }
	.dot { stroke: var(--tr-surface-container-low); stroke-width: 2; }
	.head { color: var(--tr-on-surface-variant); margin-bottom: 4px; }
	.row { display: flex; align-items: center; gap: 8px; line-height: 1.5; }
	.row b { color: var(--tr-on-surface); font-variant-numeric: tabular-nums; min-width: 44px; text-align: right; }
	.name { color: var(--tr-on-surface-variant); }
	.line-key { width: 12px; height: 2px; border-radius: 1px; flex: none; }
</style>
