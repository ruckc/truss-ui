<script module lang="ts">
	import { FRAME_DEFAULTS, type ChartFrameLabels } from './ChartFrame.svelte';

	export type DensityChartLabels = ChartFrameLabels & {
		/** Name of the chart in its accessible name when there is no `title`. */
		name: string;
		/** Accessible name of the chart: its title (or `name`), the number of points and the keyboard and pointer hints. `total` is already formatted. */
		keys: (name: string, total: string) => string;
		/** Name of the `highlight` set when it has no `name`. */
		highlighted: string;
		/** Legend entry for the points when highlights exist and the points have no groups; also the count column of the table view. */
		points: string;
		/** Tooltip title of a heatmap cell. */
		bin: string;
		/** Name of the count in a heatmap cell's tooltip (lower case, after the number). */
		pointsLower: string;
		/** Tooltip title of a point that has no label or group; header of the first column of the highlight table. */
		point: string;
		/** Name of the x axis in the readout and tooltip when there is no `xLabel`. */
		x: string;
		/** Name of the y axis in the readout and tooltip when there is no `yLabel`. */
		y: string;
		/** Header of the x column in the tables when there is no `xLabel`. */
		xHeader: string;
		/** Header of the y column in the tables when there is no `yLabel`. */
		yHeader: string;
		/** Button that returns to the full view. */
		resetView: string;
		/** Caption of the colour key under the plot. */
		colorKey: string;
		/** Live-region text: how many points are in view (formatted), the total (formatted), and how they are drawn (`markers` true: as individual markers, false: as a density heatmap). */
		readout: (inView: string, total: string, markers: boolean) => string;
		/** Live-region text: the visible range of each axis (the axis names, then the formatted limits). */
		readoutRange: (xName: string, x0: string, x1: string, yName: string, y0: string, y1: string) => string;
		/** Live-region text: how many of the highlighted points are in view (formatted). */
		highlightReadout: (name: string, inView: string) => string;
		/** A range of values: from and to (formatted), in the table's region cells. */
		span: (from: string, to: string) => string;
		/** Caption of the table: the points in view (formatted) and into how many regions they are grouped. */
		summary: (n: string, regions: number) => string;
		/** Added to that caption when only the busiest regions are listed; `shown` is how many. */
		busiest: (shown: number) => string;
		/** Header of the percentage column in the table view. */
		share: string;
		/** Table row when no point is in view. */
		noPoints: string;
		/** Caption of the highlight table: the set's name and its state (`hidden`, or `inView` with `firstShown` added when the list is cut). */
		highlightCaption: (name: string, text: string) => string;
		/** State of a hidden highlight set. */
		hidden: string;
		/** State of a visible highlight set: how many points are in view (formatted). */
		inView: (n: string) => string;
		/** Added to that state when the table lists only the first rows; `shown` is how many. */
		firstShown: (shown: number) => string;
		/** Highlight table row when no highlighted point is in view. */
		noHighlights: string;
	};
	const DEFAULTS: DensityChartLabels = {
		...FRAME_DEFAULTS,
		name: 'Density chart',
		keys: (name, total) => `${name}, ${total} points. Drag or arrow keys pan, wheel or plus and minus zoom, 0 resets the view.`,
		highlighted: 'Highlighted',
		points: 'Points',
		bin: 'Bin',
		pointsLower: 'points',
		point: 'Point',
		x: 'x',
		y: 'y',
		xHeader: 'X',
		yHeader: 'Y',
		resetView: 'Reset view',
		colorKey: 'Points per cell, log scale',
		readout: (inView, total, markers) => `${inView} of ${total} points in view, drawn as ${markers ? 'individual markers' : 'a density heatmap'}.`,
		readoutRange: (xName, x0, x1, yName, y0, y1) => `${xName} ${x0} to ${x1}, ${yName} ${y0} to ${y1}.`,
		highlightReadout: (name, inView) => `${name}: ${inView} in view.`,
		span: (from, to) => `${from} to ${to}`,
		summary: (n, regions) => `${n} points in view, grouped into ${regions} regions`,
		busiest: (shown) => `(busiest ${shown} shown)`,
		share: 'Share',
		noPoints: 'No points in view',
		highlightCaption: (name, text) => `${name}: ${text}`,
		hidden: 'hidden',
		inView: (n) => `${n} in view`,
		firstShown: (shown) => `(first ${shown} shown)`,
		noHighlights: 'No highlighted points in view'
	};
</script>

<script lang="ts">
	import { useLabels } from './labels.js';
	import type { Snippet } from 'svelte';
	import { startDrag, readColorTokens, resolveColors, onThemeChange } from '@ruckc/truss-ui';
	import ChartFrame from './ChartFrame.svelte';
	import { cssvars, csstext } from './cssvars.js';
	import SsrStyle from './SsrStyle.svelte';
	const uid = $props.id();
	import { watchFill } from './fill.js';
	import ColorScale from './ColorScale.svelte';
	import Tooltip from './Tooltip.svelte';
	import { bin, DEFAULT_RAMP, extentOf, isHome, mergeExtent, nearest, panView, parseColor, prepare, rampColor, zoomView, type DensityHighlight, type DensityHover, type DensityPoint, type Prepared, type View } from './density.js';
	import { fmtAxis, fmtValue, linear, niceTicks, seriesColor, MAX_SERIES } from './util.js';
	import { PALETTE } from './palette.js';

	let {
		points,
		xs,
		ys,
		groupIds,
		groupNames,
		title,
		subtitle,
		height = 320,
		xLabel,
		yLabel,
		xFormat = fmtValue,
		yFormat = fmtValue,
		cellSize = 8,
		markerThreshold = 2,
		markerSize = 3,
		highlight,
		highlightSize = 9,
		tooltip,
		colorKey = true,
		maxCount = $bindable(0),
		ramp = $bindable([]),
		labels
	}: {
		/** Object input, convenient up to ~10^5 points. `group` picks the palette colour of markers and a legend entry (max 8). */
		points?: DensityPoint[];
		/** Typed-array input for 10^5 to 10^6+ points (used as-is, no copy); wins over `points` when both `xs` and `ys` are set. */
		xs?: ArrayLike<number>;
		ys?: ArrayLike<number>;
		/** Optional palette slot (0-7) per point for typed-array input, with `groupNames` naming the slots. */
		groupIds?: Uint8Array;
		groupNames?: string[];
		title?: string;
		subtitle?: string;
		/**
		 * Plot height in px (default 320), or `'fill'` to size to the container's height. `'fill'` measures the
		 * parent with a ResizeObserver, so the parent needs a definite height (e.g. `height: 360px`, or a grid/flex
		 * track with a fixed size). A parent with `height: auto` collapses to the 120px minimum.
		 */
		height?: number | 'fill';
		xLabel?: string;
		yLabel?: string;
		xFormat?: (n: number) => string;
		yFormat?: (n: number) => string;
		/** Heatmap cell edge in CSS px. */
		cellSize?: number;
		/**
		 * Switch from heatmap to individual markers once the visible points number at most this many per heatmap cell.
		 * Colour ramp: `--trc-seq-1` … `--trc-seq-9` (low to high count); falls back to a built-in colour-blind-safe ramp.
		 */
		markerThreshold?: number;
		/** Marker edge in CSS px. */
		markerSize?: number;
		/**
		 * A small set of notable points that stay drawn as markers on top of the heatmap at every zoom, with their
		 * own legend entry (toggleable), tooltip hit-testing and a table section. Pass them separately from `points` /
		 * `xs`: highlights are not part of the bin counts, so do not repeat them in the main data. Cost is linear in
		 * the highlight count per frame, so keep the set small (thousands, not 10^5).
		 */
		highlight?: DensityHighlight;
		/** Highlight marker diameter in CSS px (a surface-coloured halo is added around it). */
		highlightSize?: number;
		/** Replaces the default tooltip body. Receives the hovered point (index, x, y, group, highlight flag) or bin (count and ranges). */
		tooltip?: Snippet<[item: DensityHover]>;
		/** Show a colour key (points per cell, 1 to the busiest cell in view) under the plot while in heatmap mode. */
		colorKey?: boolean;
		/** Bindable: the busiest cell's point count in the current view (heatmap mode; 0 while drawing markers). Cells are coloured on a log scale from 1 to this value. */
		maxCount?: number;
		/** Bindable: the resolved heatmap ramp, low to high, as CSS colours (from `--trc-seq-*` or the built-in fallback). */
		ramp?: string[];
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<DensityChartLabels>;
	} = $props();

	const L = useLabels('DensityChart', DEFAULTS, () => labels);

	const full = $derived(prepare(points, xs, ys, groupIds, groupNames));
	let hidden = $state<string[]>([]);
	const hlName = $derived(highlight?.name ?? L.highlighted);
	const hlHidden = $derived(hidden.includes(hlName));
	// an ungrouped set gets a "Points" legend entry once highlights exist, so the two can be toggled independently
	const dotsEntry = $derived(!!highlight && full.names.length === 0);
	const dotsHidden = $derived(dotsEntry && hidden.includes(L.points));
	const data = $derived<Prepared>(dotsHidden ? { ...full, n: 0 } : full);
	const hid = $derived(Uint8Array.from({ length: 8 }, (_, i) => (hidden.includes(full.names[i]) ? 1 : 0)));
	const hl = $derived<Prepared | null>(highlight ? { xs: highlight.xs, ys: highlight.ys, g: null, names: [], n: Math.min(highlight.xs.length, highlight.ys.length), extent: null } : null);
	const items = $derived([
		...(dotsEntry ? [{ name: L.points, color: seriesColor(0), hidden: dotsHidden }] : full.names.map((name, i) => ({ name, color: seriesColor(i), hidden: hidden.includes(name) }))),
		...(highlight ? [{ name: hlName, color: 'var(--tr-on-surface)', hidden: hlHidden }] : [])
	]);
	const noHid = new Uint8Array(8);
	const toggle = (n: string) => (hidden = hidden.includes(n) ? hidden.filter((h) => h !== n) : [...hidden, n]);

	const home = $derived.by<View>(() => {
		const e = mergeExtent(full.extent, hl ? extentOf(hl.xs, hl.ys, hl.n) : null);
		if (!e) return { x0: 0, x1: 1, y0: 0, y1: 1 };
		const xt = niceTicks(e.x0, e.x1, 6), yt = niceTicks(e.y0, e.y1, 5);
		return { x0: xt.min, x1: xt.max, y0: yt.min, y1: yt.max };
	});
	let zoom = $state<View | null>(null);
	const cur = $derived(zoom ?? home);
	// new data starts from the full view
	$effect(() => { void full; void hl; zoom = null; });

	let cw = $state(640);
	let canvas = $state<HTMLCanvasElement | null>(null);
	let box = $state<HTMLDivElement | null>(null);
	let mode = $state<'heatmap' | 'markers' | ''>('');
	let inView = $state(0);
	let peak = $state(0);
	let hover = $state<{ x: number; y: number; head: string; rows: [string, string][]; rx: number; ry: number; rw: number; rh: number; item: DensityHover } | null>(null);

	// height='fill': plot = container height minus the frame's own chrome (title, legend, key, padding)
	let wrap = $state<HTMLElement>();
	let fillH = $state(320);
	const fill = $derived(height === 'fill');
	const H = $derived(height === 'fill' ? fillH : height);
	$effect(() => {
		void [mode, colorKey, items.length];
		if (!fill || !wrap) return;
		return watchFill(wrap, (h) => (fillH = h));
	});

	const m = $derived({ top: 32, right: 16, bottom: xLabel ? 44 : 28, left: yLabel ? 62 : 48 });
	const pw = $derived(Math.max(1, cw - m.left - m.right));
	const ph = $derived(Math.max(1, H - m.top - m.bottom));
	const total = $derived(full.n);
	const hlIn = $derived.by(() => {
		if (!hl || hlHidden) return 0;
		let k = 0;
		for (let i = 0; i < hl.n; i++) if (hl.xs[i] >= cur.x0 && hl.xs[i] <= cur.x1 && hl.ys[i] >= cur.y0 && hl.ys[i] <= cur.y1) k++;
		return k;
	});

	const readout = $derived(
		`${L.readout(fmtValue(inView), fmtValue(total), mode === 'markers')} ` +
			L.readoutRange(xLabel ?? L.x, xFormat(cur.x0), xFormat(cur.x1), yLabel ?? L.y, yFormat(cur.y0), yFormat(cur.y1)) +
			(hl ? ` ${L.highlightReadout(hlName, fmtValue(hlIn))}` : '')
	);

	// ── drawing (redraw once per frame, whatever changed)
	let grid = new Uint32Array(0), gCols = 1, gRows = 1;
	let raf = 0;
	const schedule = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); };
	$effect(() => {
		void [canvas, cw, H, cur, data, hl, hlHidden, highlightSize, hid, cellSize, markerThreshold, markerSize, m];
		schedule();
		return () => { cancelAnimationFrame(raf); raf = 0; };
	});
	// colours come from CSS custom properties, so follow theme switches (data-theme or data-truss-theme on any ancestor, or the OS preference)
	$effect(() => {
		if (canvas) return onThemeChange(canvas, schedule);
	});

	const cssVar = (st: CSSStyleDeclaration, name: string, fallback: string) => st.getPropertyValue(name).trim() || fallback;
	const COLOR_TOKENS = [
		'--tr-on-surface', '--tr-on-surface-variant', '--tr-outline-variant', '--tr-surface', '--tr-chart-tick-color', '--tr-chart-grid-color', '--tr-chart-axis-color',
		...Array.from({ length: 9 }, (_, i) => `--trc-seq-${i + 1}`)
	];

	function draw() {
		raf = 0;
		const c = canvas;
		if (!c) return;
		const ctx = c.getContext('2d')!;
		const dpr = window.devicePixelRatio;
		const W = cw;
		if (c.width !== Math.round(W * dpr)) c.width = Math.round(W * dpr);
		if (c.height !== Math.round(H * dpr)) c.height = Math.round(H * dpr);
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.clearRect(0, 0, W, H);
		const st = getComputedStyle(c);
		// every colour the canvas uses, resolved by the browser at the canvas (any CSS colour syntax: oklch(), light-dark()…)
		const col = readColorTokens(c, COLOR_TOKENS);
		const v = cur;
		const X = linear(v.x0, v.x1, m.left, m.left + pw), Y = linear(v.y0, v.y1, m.top + ph, m.top);

		// axes
		ctx.font = `11px ${cssVar(st, '--tr-chart-tick-font', cssVar(st, '--tr-font-sans', 'sans-serif'))}`;
		ctx.fillStyle = col['--tr-chart-tick-color'] ?? col['--tr-on-surface-variant'] ?? '#666';
		ctx.strokeStyle = col['--tr-chart-grid-color'] ?? col['--tr-outline-variant'] ?? '#ccc';
		const gridAlpha = Number.parseFloat(cssVar(st, '--tr-chart-grid-opacity', '0.6'));
		ctx.globalAlpha = 1;
		ctx.lineWidth = 1;
		ctx.textBaseline = 'middle';
		ctx.textAlign = 'right';
		for (const t of niceTicks(v.y0, v.y1, 5).ticks) {
			if (t < v.y0 || t > v.y1) continue;
			const y = Math.round(Y(t)) + 0.5;
			ctx.globalAlpha = gridAlpha;
			ctx.beginPath(); ctx.moveTo(m.left, y); ctx.lineTo(m.left + pw, y); ctx.stroke();
			ctx.globalAlpha = 1;
			ctx.fillText(fmtAxis(t), m.left - 8, y);
		}
		ctx.textAlign = 'center';
		for (const t of niceTicks(v.x0, v.x1, 6).ticks) if (t >= v.x0 && t <= v.x1) ctx.fillText(fmtAxis(t), X(t), m.top + ph + 16);
		ctx.font = `600 ${ctx.font}`;
		if (xLabel) ctx.fillText(xLabel, m.left + pw / 2, H - 8);
		if (yLabel) {
			ctx.save();
			ctx.translate(12, m.top + ph / 2);
			ctx.rotate(-Math.PI / 2);
			ctx.fillText(yLabel, 0, 0);
			ctx.restore();
		}

		// data: one binning pass decides heatmap vs markers
		gCols = Math.max(1, Math.ceil(pw / cellSize));
		gRows = Math.max(1, Math.ceil(ph / cellSize));
		if (grid.length < gCols * gRows) grid = new Uint32Array(gCols * gRows);
		const n = bin(data, hid, v, gCols, gRows, grid);
		const markers = n <= markerThreshold * gCols * gRows;
		ctx.save();
		ctx.beginPath();
		ctx.rect(m.left, m.top, pw, ph);
		ctx.clip();
		if (markers) {
			const slots = resolveColors(Array.from({ length: MAX_SERIES }, (_, i) => seriesColor(i)), c).map((s, i) => s ?? PALETTE.s[i][0]);
			const { xs: dx, ys: dy, g, n: dn } = data;
			const half = markerSize / 2;
			const x0 = v.x0, x1 = v.x1, y0 = v.y0, y1 = v.y1;
			ctx.globalAlpha = 0.85;
			let last = -1;
			for (let i = 0; i < dn; i++) {
				const x = dx[i], y = dy[i];
				if (!(x >= x0 && x <= x1 && y >= y0 && y <= y1)) continue;
				const id = g === null ? 0 : g[i];
				if (g !== null && hid[id] === 1) continue;
				if (id !== last) { ctx.fillStyle = slots[id]; last = id; }
				ctx.fillRect(X(x) - half, Y(y) - half, markerSize, markerSize);
			}
		} else {
			const stops: [number, number, number][] = [];
			for (let i = 1; i <= 9; i++) {
				const c = col[`--trc-seq-${i}`];
				if (!c) break;
				stops.push(parseColor(c));
			}
			const colors = stops.length > 1 ? stops : DEFAULT_RAMP.map(parseColor);
			let max = 1;
			for (let i = 0; i < gCols * gRows; i++) if (grid[i] > max) max = grid[i];
			peak = max;
			const css = colors.map((c) => rampColor([c, c], 0));
			if (css.join() !== ramp.join()) ramp = css;
			if (maxCount !== max) maxCount = max;
			const lmax = Math.log1p(max), cw1 = pw / gCols, ch1 = ph / gRows;
			for (let r = 0; r < gRows; r++)
				for (let k = 0; k < gCols; k++) {
					const cnt = grid[r * gCols + k];
					if (!cnt) continue;
					ctx.fillStyle = rampColor(colors, Math.log1p(cnt) / lmax);
					ctx.fillRect(m.left + k * cw1, m.top + (gRows - 1 - r) * ch1, cw1 + 0.5, ch1 + 0.5);
				}
		}
		if (hl && !hlHidden) {
			const core = col['--tr-on-surface'] ?? '#111', halo = col['--tr-surface'] ?? '#fff';
			const r = highlightSize / 2;
			ctx.globalAlpha = 1;
			for (let i = 0; i < hl.n; i++) {
				const x = hl.xs[i], y = hl.ys[i];
				if (!(x >= v.x0 && x <= v.x1 && y >= v.y0 && y <= v.y1)) continue;
				const px = X(x), py = Y(y);
				ctx.fillStyle = halo;
				ctx.beginPath(); ctx.arc(px, py, r + 2, 0, Math.PI * 2); ctx.fill();
				ctx.fillStyle = core;
				ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
			}
		}
		ctx.restore();
		// the axis lines (left and bottom edge of the plot), over the data: only where a theme sets --tr-chart-axis-color
		const axis = col['--tr-chart-axis-color'];
		if (axis) {
			const aw = Number.parseFloat(cssVar(st, '--tr-chart-axis-width', '1'));
			const lw = Number.isFinite(aw) ? aw : 1, o = (lw % 2) / 2;
			const x = Math.round(m.left) - o, y = Math.round(m.top + ph) + o;
			ctx.globalAlpha = 1;
			ctx.strokeStyle = axis;
			ctx.lineWidth = lw;
			ctx.beginPath(); ctx.moveTo(x, m.top); ctx.lineTo(x, y); ctx.lineTo(m.left + pw, y); ctx.stroke();
		}
		if (markers && maxCount !== 0) maxCount = 0;
		inView = n;
		mode = markers ? 'markers' : 'heatmap';
	}

	// ── view changes
	const commit = (v: View) => (zoom = isHome(v, home) ? null : v);
	function zoomAt(px: number, py: number, k: number) {
		commit(zoomView(cur, home, Math.min(1, Math.max(0, (px - m.left) / pw)), Math.min(1, Math.max(0, (py - m.top) / ph)), k));
		hover = null;
	}
	const pan = (fx: number, fy: number) => { commit(panView(cur, home, fx, fy)); hover = null; };
	const reset = () => { zoom = null; hover = null; };

	$effect(() => {
		const el = box;
		if (!el) return;
		const onwheel = (e: WheelEvent) => {
			e.preventDefault();
			const r = el.getBoundingClientRect();
			zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.0015));
		};
		el.addEventListener('wheel', onwheel, { passive: false });
		return () => el.removeEventListener('wheel', onwheel);
	});

	// ── pointers: drag pans, two pointers pinch
	const ptrs = new Map<number, { x: number; y: number }>();
	const spread = () => { const [a, b] = [...ptrs.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
	const stops = new Map<number, () => void>(); // the running drags, abandoned if the chart unmounts mid-drag
	$effect(() => () => { for (const stop of stops.values()) stop(); stops.clear(); });
	function down(e: PointerEvent) {
		const id = e.pointerId;
		const stop = startDrag(e, {
			cursor: 'grabbing',
			move: (ev) => {
				const prev = ptrs.get(id)!;
				if (ptrs.size === 1) {
					pan(-(ev.clientX - prev.x) / pw, (ev.clientY - prev.y) / ph);
					ptrs.set(id, { x: ev.clientX, y: ev.clientY });
				} else {
					const before = spread();
					ptrs.set(id, { x: ev.clientX, y: ev.clientY });
					const [a, b] = [...ptrs.values()];
					const r = box!.getBoundingClientRect();
					zoomAt((a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top, spread() / (before || 1));
				}
			},
			end: () => { ptrs.delete(id); stops.delete(id); }
		});
		if (!stop) return;
		stops.set(id, stop);
		ptrs.set(id, { x: e.clientX, y: e.clientY });
		hover = null;
	}
	const move = (e: PointerEvent) => { if (!ptrs.has(e.pointerId)) hit(e); };

	// ── hit testing: nearest marker when zoomed in, bin count when zoomed out
	function hit(e: PointerEvent) {
		const r = box!.getBoundingClientRect();
		const px = e.clientX - r.left, py = e.clientY - r.top;
		if (px < m.left || px > m.left + pw || py < m.top || py > m.top + ph) { hover = null; return; }
		const v = cur;
		const qx = v.x0 + ((px - m.left) / pw) * (v.x1 - v.x0), qy = v.y1 - ((py - m.top) / ph) * (v.y1 - v.y0);
		const rx = (12 / pw) * (v.x1 - v.x0), ry = (12 / ph) * (v.y1 - v.y0);
		// highlights sit on top, so they win over markers and bins
		const hi = hl && !hlHidden ? nearest(hl, noHid, qx, qy, rx, ry) : -1;
		const i = hi >= 0 ? hi : mode === 'markers' ? nearest(data, hid, qx, qy, rx, ry) : -1;
		if (i >= 0) {
			const src = hi >= 0 ? hl! : data;
			const label = hi >= 0 ? highlight!.labels?.[i] : undefined;
			const x = m.left + ((src.xs[i] - v.x0) / (v.x1 - v.x0)) * pw, y = m.top + ph - ((src.ys[i] - v.y0) / (v.y1 - v.y0)) * ph;
			const group = hi >= 0 ? hlName : data.g ? data.names[data.g[i]] : undefined;
			hover = {
				x, y, head: label ?? group ?? L.point, rows: [[xFormat(src.xs[i]), xLabel ?? L.x], [yFormat(src.ys[i]), yLabel ?? L.y]], rx: x - 6, ry: y - 6, rw: 12, rh: 12,
				item: { kind: 'point', index: i, x: src.xs[i], y: src.ys[i], group, highlight: hi >= 0, label }
			};
			return;
		}
		if (mode === 'markers') { hover = null; return; }
		const cw1 = pw / gCols, ch1 = ph / gRows;
		const k = Math.min(gCols - 1, Math.floor((px - m.left) / cw1)), q = Math.min(gRows - 1, Math.floor((py - m.top) / ch1));
		const cnt = grid[(gRows - 1 - q) * gCols + k];
		if (!cnt) { hover = null; return; }
		const sx = (v.x1 - v.x0) / gCols, sy = (v.y1 - v.y0) / gRows;
		const bx = v.x0 + k * sx, by = v.y1 - (q + 1) * sy;
		hover = {
			x: px, y: py, head: L.bin,
			rows: [[fmtValue(cnt), L.pointsLower], [L.span(xFormat(bx), xFormat(bx + sx)), xLabel ?? L.x], [L.span(yFormat(by), yFormat(by + sy)), yLabel ?? L.y]],
			rx: m.left + k * cw1, ry: m.top + q * ch1, rw: cw1, rh: ch1,
			item: { kind: 'bin', count: cnt, x0: bx, x1: bx + sx, y0: by, y1: by + sy }
		};
	}

	function key(e: KeyboardEvent) {
		const cx = m.left + pw / 2, cy = m.top + ph / 2;
		if (e.key === '+' || e.key === '=') zoomAt(cx, cy, 1.5);
		else if (e.key === '-' || e.key === '_') zoomAt(cx, cy, 1 / 1.5);
		else if (e.key === '0') reset();
		else if (e.key === 'ArrowLeft') pan(-0.1, 0);
		else if (e.key === 'ArrowRight') pan(0.1, 0);
		else if (e.key === 'ArrowUp') pan(0, 0.1);
		else if (e.key === 'ArrowDown') pan(0, -0.1);
		else if (e.key === 'Escape') hover = null;
		else return;
		e.preventDefault();
	}

	// ── table: busiest regions of the current view, never the raw rows
	const TC = 8, TR = 6;
	const summary = $derived.by(() => {
		const out = new Uint32Array(TC * TR);
		const n = bin(data, hid, cur, TC, TR, out);
		const sx = (cur.x1 - cur.x0) / TC, sy = (cur.y1 - cur.y0) / TR;
		const rows: { x: string; y: string; count: number; share: string }[] = [];
		for (let i = 0; i < out.length; i++)
			if (out[i]) {
				const c = i % TC, r = (i - c) / TC;
				rows.push({ x: L.span(xFormat(cur.x0 + c * sx), xFormat(cur.x0 + (c + 1) * sx)), y: L.span(yFormat(cur.y0 + r * sy), yFormat(cur.y0 + (r + 1) * sy)), count: out[i], share: `${((out[i] / n) * 100).toFixed(1)}%` });
			}
		rows.sort((a, b) => b.count - a.count);
		return { n, regions: rows.length, rows: rows.slice(0, 12) };
	});
	const HL_ROWS = 50;
	const hlRows = $derived.by(() => {
		const rows: { label: string; x: string; y: string }[] = [];
		let inside = 0;
		if (hl && !hlHidden)
			for (let i = 0; i < hl.n; i++) {
				const x = hl.xs[i], y = hl.ys[i];
				if (!(x >= cur.x0 && x <= cur.x1 && y >= cur.y0 && y <= cur.y1)) continue;
				if (++inside <= HL_ROWS) rows.push({ label: highlight!.labels?.[i] ?? `${hlName} ${i + 1}`, x: xFormat(x), y: yFormat(y) });
			}
		return { inside, rows };
	});
</script>

{#snippet chart()}
<ChartFrame {title} {subtitle} {items} ontoggle={toggle} labels={{ chart: L.chart, table: L.table, legend: L.legend }}>
	{#snippet plot(w)}
		<SsrStyle {uid} rules={{ ' canvas': `height:${H}px` }} />
		<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
		<div
			class="dc" data-sv={uid} role="group" tabindex="0" bind:this={box} bind:clientWidth={cw}
			aria-label={L.keys(title ?? L.name, fmtValue(total))}
			onpointerdown={down} onpointermove={move}
			onpointerleave={() => (hover = null)} onblur={() => (hover = null)} onkeydown={key}
			ondblclick={(e) => { const r = box!.getBoundingClientRect(); zoomAt(e.clientX - r.left, e.clientY - r.top, 2); }}
		>
			<canvas data-plot bind:this={canvas} {@attach cssvars(() => ({ height: `${H}px` }))} aria-hidden="true" data-mode={mode || undefined}></canvas>
			{#if hover}<div class="ring" {@attach csstext(() => `left: ${hover!.rx}px; top: ${hover!.ry}px; width: ${hover!.rw}px; height: ${hover!.rh}px`)}></div>{/if}
		</div>
		<button type="button" class="reset" disabled={zoom === null} onclick={reset}>{L.resetView}</button>
		<div class="sr" role="status" aria-live="polite">{readout}</div>

		{#if hover}
			<Tooltip x={hover.x} y={hover.y} width={w}>
				{#if tooltip}
					{@render tooltip(hover.item)}
				{:else}
					<div class="head">{hover.head}</div>
					{#each hover.rows as [val, name]}
						<div class="row"><b>{val}</b><span class="name">{name}</span></div>
					{/each}
				{/if}
			</Tooltip>
		{/if}

		{#if colorKey && mode === 'heatmap'}
			<div class="key"><ColorScale caption={L.colorKey} low="1" mid={fmtValue(Math.max(1, Math.round(Math.sqrt(peak + 1) - 1)))} high={fmtValue(peak)} size={180} /></div>
		{/if}
	{/snippet}

	{#snippet table()}
		<table>
			<caption>{L.summary(fmtValue(summary.n), summary.regions)}{summary.regions > summary.rows.length ? ` ${L.busiest(summary.rows.length)}` : ''}</caption>
			<thead><tr><th>{xLabel ?? L.xHeader}</th><th>{yLabel ?? L.yHeader}</th><th>{L.points}</th><th>{L.share}</th></tr></thead>
			<tbody>
				{#each summary.rows as r}
					<tr><td>{r.x}</td><td>{r.y}</td><td>{fmtValue(r.count)}</td><td>{r.share}</td></tr>
				{:else}
					<tr><td colspan="4">{L.noPoints}</td></tr>
				{/each}
			</tbody>
		</table>
		{#if highlight}
			<table class="hl">
				<caption>{L.highlightCaption(hlName, hlHidden ? L.hidden : `${L.inView(fmtValue(hlRows.inside))}${hlRows.inside > hlRows.rows.length ? ` ${L.firstShown(hlRows.rows.length)}` : ''}`)}</caption>
				<thead><tr><th>{L.point}</th><th>{xLabel ?? L.xHeader}</th><th>{yLabel ?? L.yHeader}</th></tr></thead>
				<tbody>
					{#each hlRows.rows as r}
						<tr><td>{r.label}</td><td>{r.x}</td><td>{r.y}</td></tr>
					{:else}
						<tr><td colspan="3">{L.noHighlights}</td></tr>
					{/each}
				</tbody>
			</table>
		{/if}
	{/snippet}
</ChartFrame>
{/snippet}

{#if fill}
	<div class="fillwrap" bind:this={wrap}>{@render chart()}</div>
{:else}
	{@render chart()}
{/if}

<style>
	.dc { position: relative; touch-action: none; cursor: grab; outline: none; user-select: none; }
	.dc:active { cursor: grabbing; }
	.dc:focus-visible { border-radius: var(--tr-radius-sm); box-shadow: var(--tr-focus-ring); }
	canvas { display: block; width: 100%; }
	.ring { position: absolute; border: 2px solid var(--tr-on-surface); border-radius: 3px; pointer-events: none; box-sizing: border-box; }
	.reset { position: absolute; top: 0; right: 0; height: 24px; padding: 0 10px; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-sm); background: var(--tr-surface-container-low); color: var(--tr-on-surface-variant); font: 600 var(--tr-text-sm) var(--tr-font-sans); cursor: pointer; }
	.reset:hover:not(:disabled) { background: var(--tr-surface-container-high); }
	.reset:disabled { opacity: 0.45; cursor: default; }
	.reset:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	.key { margin-top: 6px; }
	.fillwrap { height: 100%; min-height: 0; overflow: hidden; }
	.hl { margin-top: 12px; }
	.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
	caption { caption-side: top; padding: 4px 8px; text-align: left; color: var(--tr-on-surface-variant); }
	.head { color: var(--tr-on-surface-variant); margin-bottom: 4px; }
	.row { display: flex; align-items: center; gap: 8px; line-height: 1.5; }
	.row b { color: var(--tr-on-surface); font-variant-numeric: tabular-nums; min-width: 44px; text-align: right; }
	.name { color: var(--tr-on-surface-variant); }
</style>
