import { ATTR_FONT, LINE_H, endId, finite, type EntityGeom, type LinkGeom, type TextBlock } from './geometry.js';
import type { GlyphCache } from './icons.js';
import type { Scene } from './scene.js';
import { alpha, intentColor, type ColorCache, type Palette } from './theme.js';
import { breakX, RULER_FONT, RULER_H, ruler as rulerOf, type Ruler, type TimeScale, type Zone } from './time.js';
import type { Id, LineStyle, NetworkEntity, NetworkLink, Peer, Point, Rect, Viewport } from './types.js';

/** Zoom below which labels are not drawn. */
export const LOD_LABEL = 0.45;
/** Zoom below which attribute rows are not drawn. */
export const LOD_ATTR = 0.7;
/** Zoom below which link labels are not drawn. */
export const LOD_LINK_LABEL = 0.6;
/** Zoom below which arrowheads are not drawn. */
export const LOD_ARROW = 0.25;
/** On-screen size (px) below which an icon is drawn as a plain disc. */
export const LOD_ICON_PX = 12;
/** Zoom below which entities are drawn as plain shapes batched by colour, and links as solid lines batched by colour. */
export const LOD_DOT = 0.25;
/** Zoom below which labels lose their halo. */
export const LOD_HALO = 0.8;

/** Pictures by URL: loaded once, drawn when ready, the icon meanwhile (and for good if the URL fails or the CSP blocks it). */
export class Pictures {
	private map = new Map<string, { img: HTMLImageElement; ok: boolean }>();
	constructor(private onload: () => void) {}
	get(url: string): HTMLImageElement | null {
		let p = this.map.get(url);
		if (!p) {
			const img = new Image();
			const entry = { img, ok: false };
			img.decoding = 'async';
			img.onload = () => {
				entry.ok = true;
				this.onload();
			};
			img.src = url;
			this.map.set(url, (p = entry));
		}
		return p.ok ? p.img : null;
	}
}

export type DrawState = {
	/** Changes whenever the colours, emphasis or icons change (the overview layer is redrawn then). */
	styleKey: number;
	/** The overview layer cache, and a way to ask for a frame later (the crisp redraw after a zoom). */
	layer: Layer;
	again: (ms: number) => void;
	palette: Palette;
	colors: ColorCache;
	glyphs: GlyphCache;
	pictures: Pictures;
	view: Viewport;
	/** CSS pixels. */
	width: number;
	height: number;
	dpr: number;
	selection: ReadonlySet<Id>;
	/** The keyboard focus ring (only while the chart has visible focus). */
	focus: Id | null;
	hidden: ReadonlySet<Id>;
	dimmed: ReadonlySet<Id>;
	highlighted: ReadonlySet<Id>;
	peers: readonly Peer[];
	/** An item whose label is being edited inline: its label is not painted under the input. */
	editing: Id | null;
	marquee: Rect | null;
	draft: { from: Point; to: Point } | null;
	grid: { size: number; visible: boolean };
	/** Entity showing resize handles, link showing bend handles. */
	handles: Id | null;
	/** Also handles at a link's theme-line ends (time editing: drag one along its line to set its time). */
	endHandles?: boolean;
	/** The time axis: its mapping and zone, whether the ruler shows, and the text measure its labels use. */
	axis?: TimeAxisState | null;
};

export type TimeAxisState = { time: TimeScale; zone: Zone; ruler: boolean; measure: (text: string) => number };

/** The chart rectangle a view shows. */
export const viewRect = (v: Viewport, width: number, height: number): Rect => ({ x: v.x, y: v.y, width: width / v.zoom, height: height / v.zoom });

/** Dash patterns per line style, by stroke width (the SVG export uses the same). */
export const DASH: Record<LineStyle, (w: number) => number[]> = { solid: () => [], dashed: (w) => [6 + 2 * w, 4 + w], dotted: (w) => [0.1, 2.5 + w * 1.5] };

/** Contrasting text (near black or white) on a resolved colour. */
export function onColor(color: string): string {
	const m = /^#(..)(..)(..)$/.exec(color) ?? /^rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(color);
	const [r, g, b] = m ? (m[0].startsWith('#') ? [1, 2, 3].map((i) => parseInt(m[i], 16)) : [1, 2, 3].map((i) => Number(m[i]))) : [0, 0, 0];
	return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#111111' : '#ffffff';
}

/**
 * Paints a frame: grid, theme lines, links, entities, then the overlays (selection, peers, focus, handles, marquee, the link being drawn) and
 * peer cursors on top, culled to the view and simplified by zoom. Returns the number of entities and links painted directly (0 when the
 * overview layer was copied).
 */
export function draw(ctx: CanvasRenderingContext2D, scene: Scene, s: DrawState): number {
	const { view, dpr } = s;
	const z = view.zoom;
	ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
	ctx.clearRect(0, 0, s.width, s.height);
	if (s.grid.visible && s.grid.size * z >= 8) drawGrid(ctx, s);
	ctx.setTransform(dpr * z, 0, 0, dpr * z, -view.x * z * dpr, -view.y * z * dpr);
	const vr = viewRect(view, s.width, s.height);
	const pad = 40 / z;
	const cull = { x: vr.x - pad, y: vr.y - pad, width: vr.width + 2 * pad, height: vr.height + 2 * pad };
	let count = 0;
	if (s.axis?.time.breaks.length) drawBreakLines(ctx, s.axis.time, s, vr);
	for (const id of scene.themelines) if (!s.hidden.has(id)) drawThemeLine(ctx, scene.entities.get(id) as NetworkEntity & { kind: 'themeline' }, scene.eg.get(id)!, s, vr);
	if (z >= LOD_DOT || !overview(ctx, scene, s)) {
		// links first: the next visible* call reuses its array, so draw each before asking for the other. With nothing hidden every indexed
		// link is shown (the index holds drawable links only): no test per link
		const hiding = s.hidden.size > 0;
		const links = scene.visibleLinks(cull, hiding ? (l) => !scene.isShown(l.id, s.hidden) : undefined);
		count = links.length;
		drawLinks(ctx, scene, links, s);
		const entities = scene.visibleEntities(cull, hiding ? (id) => s.hidden.has(id) : undefined);
		count += entities.length;
		if (z < LOD_DOT) drawDots(ctx, scene, entities, s);
		else for (const e of entities) if (e.kind !== 'themeline') drawEntity(ctx, e, scene.eg.get(e.id)!, s);
	}
	drawOverlays(ctx, scene, s, vr);
	if (s.axis?.ruler) drawRuler(ctx, s, s.axis);
	return count;
}

/** The ruler of a view (what the canvas and the PNG draw, and the screen-reader text describes). */
export const viewRuler = (a: TimeAxisState, view: Viewport, width: number): Ruler => rulerOf(a.time, a.zone, { x: view.x, zoom: view.zoom, width }, a.measure);

/** Ordered axis: a faint dashed line down the chart where a gap between times was collapsed. */
function drawBreakLines(ctx: CanvasRenderingContext2D, time: TimeScale, s: DrawState, vr: Rect) {
	const z = s.view.zoom;
	ctx.save();
	ctx.strokeStyle = alpha(s.palette.outline, 0.35);
	ctx.lineWidth = 1 / z;
	ctx.setLineDash([4 / z, 4 / z]);
	ctx.beginPath();
	for (const i of time.breaks) {
		const x = breakX(time, i);
		if (x < vr.x || x > vr.x + vr.width) continue;
		ctx.moveTo(x, vr.y);
		ctx.lineTo(x, vr.y + vr.height);
	}
	ctx.stroke();
	ctx.restore();
}

/**
 * The ruler: a band along the top of the view (screen space: it stays while the view pans vertically, and follows horizontal pans and
 * zooms), with a tick and a label at each calendar boundary the zoom allows, and break markers (ordered) where gaps were collapsed.
 */
function drawRuler(ctx: CanvasRenderingContext2D, s: DrawState, a: TimeAxisState) {
	const p = s.palette;
	const r = viewRuler(a, s.view, s.width);
	ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
	ctx.globalAlpha = 1;
	ctx.setLineDash([]);
	ctx.fillStyle = p.surface;
	ctx.fillRect(0, 0, s.width, RULER_H);
	ctx.fillStyle = p.outlineVariant;
	ctx.fillRect(0, RULER_H - 1, s.width, 1);
	ctx.strokeStyle = p.outline;
	ctx.lineWidth = 1;
	ctx.beginPath();
	for (const t of r.ticks) {
		const x = Math.round(t.x) + 0.5;
		ctx.moveTo(x, RULER_H - 9);
		ctx.lineTo(x, RULER_H - 1);
	}
	// a break: two slanted strokes across the band's lower edge
	for (const x of r.breaks)
		for (const d of [-2, 2]) {
			ctx.moveTo(x + d - 3, RULER_H + 1);
			ctx.lineTo(x + d + 3, RULER_H - 11);
		}
	ctx.stroke();
	ctx.font = `${RULER_FONT}px ${p.font}`;
	ctx.fillStyle = p.onSurfaceVariant;
	ctx.textAlign = 'left';
	ctx.textBaseline = 'middle';
	for (const t of r.ticks) ctx.fillText(t.label, t.x + 4, RULER_H / 2 - 2);
}

/** Whether a gesture shows a link somewhere else than the document: it, or one of its ends, has an override. */
const isLive = (scene: Scene, l: NetworkLink) => scene.overrides.has(l.id) || scene.overrides.has(typeof l.from === 'string' ? l.from : l.from.id) || scene.overrides.has(typeof l.to === 'string' ? l.to : l.to.id);

function drawGrid(ctx: CanvasRenderingContext2D, s: DrawState) {
	const { view, grid } = s;
	const step = grid.size * view.zoom;
	const ox = -((view.x * view.zoom) % step);
	const oy = -((view.y * view.zoom) % step);
	ctx.fillStyle = s.palette.outlineVariant;
	ctx.beginPath();
	for (let x = ox; x <= s.width; x += step) for (let y = oy; y <= s.height; y += step) ctx.rect(x - 0.75, y - 0.75, 1.5, 1.5);
	ctx.fill();
}

/** An item's own colour (checked and resolved), else its intent's; undefined leaves the caller's default. */
export const accent = (s: Pick<DrawState, 'colors' | 'palette'>, item: { color?: string; intent?: NetworkEntity['intent'] }) => s.colors.get(item.color) ?? intentColor(s.palette, item.intent);

/* ───────────── links ───────────── */

/** A link's stroke: colour, width and style. */
export function linkStroke(s: Pick<DrawState, 'colors' | 'palette'>, l: NetworkLink) {
	return { color: accent(s, l) ?? s.palette.outline, width: Math.max(0.5, l.width ?? 1.5), style: (l.style ?? 'solid') as LineStyle };
}

type StrokeMemo = { palette: Palette | null; colors: ColorCache | null; map: WeakMap<NetworkLink, { st: ReturnType<typeof linkStroke>; key: string }> };
const strokeMemos = new WeakMap<Layer, StrokeMemo>();

/**
 * Each link object's stroke and batch key, worked out once while the colours stay the same (a new palette or colour cache starts afresh; a
 * changed link is a new object). Kept per chart, by its overview layer.
 */
function strokeMemo(s: Pick<DrawState, 'layer' | 'palette' | 'colors'>): StrokeMemo['map'] {
	let m = strokeMemos.get(s.layer);
	if (!m || m.palette !== s.palette || m.colors !== s.colors) strokeMemos.set(s.layer, (m = { palette: s.palette, colors: s.colors, map: new WeakMap() }));
	return m.map;
}

function tracePath(ctx: CanvasRenderingContext2D | Path2D, g: LinkGeom) {
	ctx.moveTo(g.a.x, g.a.y);
	if (g.ctrl) ctx.quadraticCurveTo(g.ctrl.x, g.ctrl.y, g.b.x, g.b.y);
	else for (let i = 1; i < g.path.length; i++) ctx.lineTo(g.path[i].x, g.path[i].y);
}

/** An arrowhead, for a fill (which closes it: an explicit closePath costs more than the triangle on a path holding many heads). */
function arrow(ctx: CanvasRenderingContext2D, tip: Point, ang: number, size: number) {
	ctx.moveTo(tip.x, tip.y);
	ctx.lineTo(tip.x - size * Math.cos(ang - 0.42), tip.y - size * Math.sin(ang - 0.42));
	ctx.lineTo(tip.x - size * Math.cos(ang + 0.42), tip.y - size * Math.sin(ang + 0.42));
}

/** Links batched by stroke (colour, width, dash, dimming) into one path each, then arrowheads and labels. */
function drawLinks(ctx: CanvasRenderingContext2D, scene: Scene, links: NetworkLink[], s: DrawState) {
	const z = s.view.zoom;
	const batches = new Map<string, { st: ReturnType<typeof linkStroke>; dim: boolean; items: LinkGeom[] }>();
	// far out, dashes and widths are invisible: one solid batch per colour
	const far = z < LOD_DOT;
	const strokes = strokeMemo(s);
	for (const l of links) {
		const g = scene.lg.get(l.id)!;
		if (s.highlighted.has(l.id)) {
			ctx.strokeStyle = alpha(s.palette.warning, 0.35);
			ctx.lineWidth = (l.width ?? 1.5) + 8 / z;
			ctx.setLineDash([]);
			ctx.beginPath();
			tracePath(ctx, g);
			ctx.stroke();
		}
		let m = strokes.get(l);
		if (!m) {
			const st = linkStroke(s, l);
			strokes.set(l, (m = { st, key: `${st.color}|${st.width}|${st.style}` }));
		}
		const dim = s.dimmed.has(l.id);
		const base = far ? m.st.color : m.key;
		const k = dim ? `${base}|dim` : base;
		let b = batches.get(k);
		if (!b) batches.set(k, (b = { st: far ? { color: m.st.color, width: 1 / z, style: 'solid' } : m.st, dim, items: [] }));
		b.items.push(g);
	}
	ctx.lineCap = 'round';
	ctx.lineJoin = 'round';
	for (const { st, dim, items } of batches.values()) {
		ctx.globalAlpha = dim ? 0.25 : 1;
		ctx.strokeStyle = st.color;
		ctx.lineWidth = st.width;
		ctx.setLineDash(DASH[st.style](st.width));
		ctx.beginPath();
		for (const g of items) tracePath(ctx, g);
		ctx.stroke();
	}
	ctx.setLineDash([]);
	if (z >= LOD_ARROW) {
		// consecutive arrowheads of one colour, not dimmed, share one path and one fill (the paint order stays as it is); a dimmed one is
		// filled on its own, so overlapping translucent heads still add up
		let run: string | null = null;
		for (const l of links) {
			const dir = l.direction ?? 'none';
			if (dir === 'none') continue;
			const g = scene.lg.get(l.id)!;
			const st = strokes.get(l)!.st;
			const dim = s.dimmed.has(l.id);
			if (run !== null && (dim || st.color !== run)) {
				ctx.fill();
				run = null;
			}
			if (run === null) {
				ctx.globalAlpha = dim ? 0.25 : 1;
				ctx.fillStyle = st.color;
				ctx.beginPath();
			}
			const size = 7 + st.width * 2;
			if (dir === 'forward' || dir === 'both') arrow(ctx, g.b, g.angB, size);
			if (dir === 'back' || dir === 'both') arrow(ctx, g.a, g.angA, size);
			if (dim) ctx.fill();
			else run = st.color;
		}
		if (run !== null) ctx.fill();
	}
	if (z >= LOD_LINK_LABEL) {
		ctx.font = `${ATTR_FONT}px ${s.palette.font}`;
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		for (const l of links) {
			const b = scene.lg.get(l.id)!.label;
			if (!l.label || !b || s.editing === l.id) continue;
			ctx.globalAlpha = s.dimmed.has(l.id) ? 0.25 : 1;
			// centred over a gap in the line, or beside a line too short to leave one (the scene's labelPlace)
			ctx.fillStyle = s.palette.surface;
			ctx.beginPath();
			ctx.roundRect(b.x, b.y, b.width, b.height, 4);
			ctx.fill();
			ctx.fillStyle = s.palette.onSurfaceVariant;
			ctx.fillText(l.label, b.x + b.width / 2, b.y + b.height / 2 + 0.5);
		}
	}
	ctx.globalAlpha = 1;
}

/* ───────────── entities ───────────── */

function text(ctx: CanvasRenderingContext2D, t: TextBlock, color: string, font: string, halo: string | null, lh = LINE_H) {
	ctx.font = `${t.bold ? '600 ' : ''}${t.size}px ${font}`;
	ctx.textAlign = t.align === 'center' ? 'center' : t.align === 'end' ? 'right' : 'left';
	ctx.textBaseline = 'top';
	t.lines.forEach((line, i) => {
		const y = t.y + i * lh + (lh - t.size) / 2;
		if (halo) {
			ctx.strokeStyle = halo;
			ctx.lineWidth = 3;
			ctx.strokeText(line, t.x, y);
		}
		ctx.fillStyle = color;
		ctx.fillText(line, t.x, y);
	});
}

function glyph(ctx: CanvasRenderingContext2D, s: DrawState, name: string, x: number, y: number, size: number, color: string, minPx = LOD_ICON_PX) {
	if (size * s.view.zoom < minPx) {
		ctx.fillStyle = color;
		ctx.beginPath();
		ctx.arc(x + size / 2, y + size / 2, size / 3, 0, Math.PI * 2);
		ctx.fill();
		return;
	}
	const g = s.glyphs.get(name);
	const k = size / g.box;
	ctx.save();
	ctx.translate(x, y);
	ctx.scale(k, k);
	ctx.fillStyle = color;
	ctx.strokeStyle = color;
	ctx.lineWidth = g.strokeWidth;
	ctx.lineCap = 'square';
	ctx.lineJoin = 'miter';
	if (g.fill) ctx.fill(g.fill);
	if (g.stroke) ctx.stroke(g.stroke);
	ctx.restore();
}

function shapePath(ctx: CanvasRenderingContext2D, r: Rect, kind: 'circle' | 'square' | 'rounded', radius = 6) {
	ctx.beginPath();
	if (kind === 'circle') ctx.arc(r.x + r.width / 2, r.y + r.height / 2, Math.min(r.width, r.height) / 2, 0, Math.PI * 2);
	else ctx.roundRect(r.x, r.y, r.width, r.height, kind === 'rounded' ? radius : 0);
}

/** The picture over a media box, clipped to its shape; false while it loads (or when it failed): draw the icon instead. */
function picture(ctx: CanvasRenderingContext2D, s: DrawState, url: string | undefined, r: Rect, kind: 'circle' | 'square' | 'rounded'): boolean {
	const img = url ? s.pictures.get(url) : null;
	if (!img) return false;
	const k = Math.max(r.width / img.naturalWidth, r.height / img.naturalHeight);
	const w = img.naturalWidth * k;
	const h = img.naturalHeight * k;
	ctx.save();
	shapePath(ctx, r, kind, 4);
	ctx.clip();
	ctx.drawImage(img, r.x + (r.width - w) / 2, r.y + (r.height - h) / 2, w, h);
	ctx.restore();
	return true;
}

function labelAndRows(ctx: CanvasRenderingContext2D, e: NetworkEntity, g: EntityGeom, s: DrawState, halo: boolean) {
	const z = s.view.zoom;
	const h = halo && z >= LOD_HALO ? s.palette.surface : null;
	if (g.label && z >= LOD_LABEL && s.editing !== e.id) text(ctx, g.label, s.palette.onSurface, s.palette.font, h);
	if (z < LOD_ATTR) return;
	ctx.font = `${ATTR_FONT}px ${s.palette.font}`;
	for (const a of g.attrs) {
		const color = s.colors.get(a.row.color) ?? s.palette.onSurfaceVariant;
		let x = a.x;
		if (a.row.symbol) {
			glyph(ctx, s, a.row.symbol, x, a.y + 1.5, 12, color, 7);
			x += 16;
		}
		text(ctx, { lines: [a.row.value], x, y: a.y, align: 'start', size: ATTR_FONT, bold: false, width: a.width }, color, s.palette.font, h);
	}
}

function drawEntity(ctx: CanvasRenderingContext2D, e: NetworkEntity, g: EntityGeom, s: DrawState) {
	const p = s.palette;
	const z = s.view.zoom;
	const col = accent(s, e);
	ctx.globalAlpha = s.dimmed.has(e.id) ? 0.25 : 1;
	if (s.highlighted.has(e.id)) {
		ctx.fillStyle = alpha(p.warning, 0.3);
		const pad = 6 / z;
		shapePath(ctx, { x: g.shape.x - pad, y: g.shape.y - pad, width: g.shape.width + 2 * pad, height: g.shape.height + 2 * pad }, g.round ? 'circle' : 'rounded', 10 / z);
		ctx.fill();
	}
	switch (e.kind) {
		case 'icon': {
			const m = g.media!;
			const f = e.frame;
			const fk = f?.shape ?? 'circle';
			if (f) {
				shapePath(ctx, g.shape, fk);
				const fill = s.colors.get(f.fill);
				if (fill) {
					ctx.fillStyle = fill;
					ctx.fill();
				}
				ctx.strokeStyle = s.colors.get(f.color) ?? col ?? p.outline;
				ctx.lineWidth = Math.max(0.5, f.width ?? 2);
				ctx.stroke();
			}
			const inset = m.size * (f ? 0.2 : 0.04);
			const box = { x: m.x + inset, y: m.y + inset, width: m.size - 2 * inset, height: m.size - 2 * inset };
			if (!picture(ctx, s, e.picture, f ? box : g.shape, fk)) glyph(ctx, s, e.icon, box.x, box.y, box.width, col ?? p.onSurface);
			labelAndRows(ctx, e, g, s, true);
			break;
		}
		case 'circle': {
			shapePath(ctx, g.shape, 'circle');
			ctx.fillStyle = s.colors.get(e.fill) ?? p.containerHigh;
			ctx.fill();
			ctx.strokeStyle = col ?? p.outline;
			ctx.lineWidth = 1.5;
			ctx.stroke();
			const m = g.media!;
			const r = { x: m.x, y: m.y, width: m.size, height: m.size };
			if (!picture(ctx, s, e.picture, r, 'circle') && e.icon) glyph(ctx, s, e.icon, m.x, m.y, m.size, col ?? p.onSurface);
			labelAndRows(ctx, e, g, s, true);
			break;
		}
		case 'box':
		case 'event': {
			ctx.beginPath();
			// a negative radius (bad data) is square: roundRect throws on one
			ctx.roundRect(g.shape.x, g.shape.y, g.shape.width, g.shape.height, e.kind === 'box' ? Math.max(0, finite(e.radius, 4)) : 4);
			ctx.fillStyle = s.colors.get(e.fill) ?? p.container;
			ctx.fill();
			ctx.strokeStyle = e.kind === 'box' ? (col ?? p.outlineVariant) : p.outlineVariant;
			ctx.lineWidth = 1.5;
			ctx.stroke();
			if (e.kind === 'event') {
				ctx.fillStyle = col ?? p.primary;
				ctx.beginPath();
				ctx.roundRect(g.shape.x, g.shape.y, 4, g.shape.height, [4, 0, 0, 4]);
				ctx.fill();
				if (z >= LOD_LABEL) text(ctx, g.date!, p.onSurfaceVariant, p.font, null);
			}
			const m = g.media;
			if (m) {
				const r = { x: m.x, y: m.y, width: m.size, height: m.size };
				const url = e.kind === 'box' ? e.picture : undefined;
				if (!picture(ctx, s, url, r, 'rounded') && e.icon) glyph(ctx, s, e.icon, m.x, m.y, m.size, col ?? p.onSurfaceVariant);
			}
			labelAndRows(ctx, e, g, s, false);
			break;
		}
		case 'text': {
			const fill = s.colors.get(e.fill);
			const border = s.colors.get(e.border);
			if (fill || border) {
				ctx.beginPath();
				ctx.roundRect(g.shape.x, g.shape.y, g.shape.width, g.shape.height, 4);
				if (fill) {
					ctx.fillStyle = fill;
					ctx.fill();
				}
				if (border) {
					ctx.strokeStyle = border;
					ctx.lineWidth = 1;
					ctx.stroke();
				}
			}
			const t = g.label!;
			if (t.size * z < 4) {
				// too small to read: grey bars where the lines are
				ctx.fillStyle = alpha(col ?? p.onSurface, 0.35);
				t.lines.forEach((_, i) => ctx.fillRect(g.shape.x, t.y + i * t.size * 1.3 + t.size * 0.3, g.shape.width * 0.8, t.size * 0.6));
			} else if (s.editing !== e.id) text(ctx, t, col ?? p.onSurface, p.font, null, t.size * 1.3);
			break;
		}
	}
	ctx.globalAlpha = 1;
}

/** The overview layer: links and entity shapes of the whole chart at one zoom, drawn once and copied while the view pans. */
export class Layer {
	canvas: HTMLCanvasElement | null = null;
	key = '';
	zoom = 1;
	x = 0;
	y = 0;
	/** When the layer was last shown scaled (a zoom in progress). */
	last = 0;
	/**
	 * When a zooming gesture (the wheel, a pinch) last changed the view: its first frame scales the layer too, instead of drawing the whole
	 * chart again just as the gesture starts.
	 */
	zoomedAt = 0;
	/** The chart's extent, and the key it was worked out for. */
	ext: Rect | null = null;
	extKey = '';
}

/** The largest overview layer, in device pixels (about 16 MB). */
const LAYER_MAX = 4_000_000;

/**
 * Paints the overview from its layer: copied as is while panning; scaled while a zoom goes on (frames less than 150 ms apart, within a factor
 * of four), with a crisp redraw once it stops; drawn again when the document, styles or pixel ratio change. False when the chart is too large
 * for a layer at this zoom (the caller draws directly).
 */
function overview(ctx: CanvasRenderingContext2D, scene: Scene, s: DrawState): boolean {
	const { view, dpr, layer } = s;
	const z = view.zoom;
	// the document's geometry, not a gesture's values: the layer stays as it is while an item is dragged (it leaves the dragged items out,
	// and they are drawn on top), and is drawn again once when the gesture starts and ends
	const key = `${scene.docVersion}|${scene.liveKey}|${s.styleKey}|${dpr}`;
	const now = performance.now();
	const ratio = z / layer.zoom;
	const scaled = layer.key === key && ratio > 0.25 && ratio < 4 && (now - layer.last < 150 || now - layer.zoomedAt < 150);
	if (ratio !== 1 && layer.key === key) layer.last = now;
	if (layer.key !== key || (ratio !== 1 && !scaled)) {
		// the extent, once per document and styles: not again on every frame that finds the layer would be too large (zoomed in too far)
		if (layer.extKey !== key) [layer.ext, layer.extKey] = [scene.extent(null, (id) => s.hidden.has(id)), key];
		const ext = layer.ext;
		if (!ext) return true;
		const pad = 20 / z;
		const w = Math.ceil((ext.width + 2 * pad) * z * dpr);
		const h = Math.ceil((ext.height + 2 * pad) * z * dpr);
		if (w * h > LAYER_MAX) return false;
		const c = (layer.canvas ??= document.createElement('canvas'));
		c.width = w;
		c.height = h;
		const lc = c.getContext('2d')!;
		Object.assign(layer, { key, zoom: z, x: ext.x - pad, y: ext.y - pad });
		lc.setTransform(dpr * z, 0, 0, dpr * z, -layer.x * z * dpr, -layer.y * z * dpr);
		const all = { x: layer.x, y: layer.y, width: w / z / dpr, height: h / z / dpr };
		drawLinks(lc, scene, scene.visibleLinks(all, (l) => !scene.isShown(l.id, s.hidden) || isLive(scene, l)), s);
		drawDots(lc, scene, scene.visibleEntities(all, (id) => s.hidden.has(id) || scene.overrides.has(id)), s);
	} else if (ratio !== 1) s.again(160);
	const k = z / layer.zoom;
	ctx.save();
	ctx.setTransform(1, 0, 0, 1, 0, 0);
	ctx.drawImage(layer.canvas!, (layer.x - view.x) * z * dpr, (layer.y - view.y) * z * dpr, layer.canvas!.width * k, layer.canvas!.height * k);
	ctx.restore();
	// the items a gesture moves, and their links, on top of the layer: found from the overrides, not by sifting every item in view
	if (scene.overrides.size) {
		const live = scene.liveItems();
		drawLinks(ctx, scene, live.links.filter((l) => scene.isShown(l.id, s.hidden)), s);
		drawDots(ctx, scene, live.entities.filter((e) => !s.hidden.has(e.id)), s);
	}
	return true;
}

/**
 * The overview: every entity as its plain shape (a disc for icons and circles, a rectangle for the rest), one path per colour and dimming,
 * highlighted ones with a halo. No text, icons or outlines: at this zoom they are a few pixels wide.
 */
function drawDots(ctx: CanvasRenderingContext2D, scene: Scene, entities: NetworkEntity[], s: DrawState) {
	const p = s.palette;
	// one path per colour and opacity, in the order each first appears
	const batches = new Map<string, { color: string; alpha: number; path: Path2D }>();
	const batch = (color: string, alpha: number) => {
		const key = alpha === 1 ? color : `${color}|${alpha}`;
		let b = batches.get(key);
		if (!b) batches.set(key, (b = { color, alpha, path: new Path2D() }));
		return b.path;
	};
	for (const e of entities) {
		if (e.kind === 'themeline') continue;
		const r = scene.eg.get(e.id)!.shape;
		const disc = e.kind === 'icon' || e.kind === 'circle';
		const round = disc && r.width * s.view.zoom >= 4;
		const color = accent(s, e) ?? (disc ? p.onSurfaceVariant : p.outline);
		if (s.highlighted.has(e.id)) batch(alpha(p.warning, 0.5), 1).rect(r.x - 0.5 * r.width, r.y - 0.5 * r.height, r.width * 2, r.height * 2);
		const path = batch(color, s.dimmed.has(e.id) ? 0.25 : 1);
		if (round) {
			path.moveTo(r.x + r.width, r.y + r.height / 2);
			path.arc(r.x + r.width / 2, r.y + r.height / 2, r.width / 2, 0, Math.PI * 2);
		} else path.rect(r.x, r.y, r.width, r.height);
	}
	for (const b of batches.values()) {
		ctx.globalAlpha = b.alpha;
		ctx.fillStyle = b.color;
		ctx.fill(b.path);
	}
	ctx.globalAlpha = 1;
}

function drawThemeLine(ctx: CanvasRenderingContext2D, e: NetworkEntity & { kind: 'themeline' }, g: EntityGeom, s: DrawState, view: Rect) {
	const z = s.view.zoom;
	const line = g.line!;
	// a bounded line (its start and end on a time axis) is drawn only where it is
	const a = Math.max(view.x, line.x0 ?? -Infinity);
	const b = Math.min(view.x + view.width, line.x1 ?? Infinity);
	if (b < a) return;
	const vr = { ...view, x: a, width: b - a };
	const col = accent(s, e) ?? s.palette.onSurfaceVariant;
	ctx.globalAlpha = s.dimmed.has(e.id) ? 0.25 : 1;
	if (s.highlighted.has(e.id)) {
		ctx.strokeStyle = alpha(s.palette.warning, 0.35);
		ctx.lineWidth = line.width + 10 / z;
		ctx.beginPath();
		ctx.moveTo(vr.x, line.y);
		ctx.lineTo(vr.x + vr.width, line.y);
		ctx.stroke();
	}
	ctx.strokeStyle = col;
	ctx.lineWidth = line.width;
	ctx.lineCap = 'butt';
	ctx.setLineDash(DASH[e.style ?? 'solid'](line.width));
	ctx.beginPath();
	ctx.moveTo(vr.x, line.y);
	ctx.lineTo(vr.x + vr.width, line.y);
	ctx.stroke();
	ctx.setLineDash([]);
	// the label sits at the line's start: the left edge of the view (the line spans the whole chart)
	if (z >= LOD_LABEL && (g.label || e.icon)) {
		let x = vr.x + 8 / z;
		const y = line.y - line.width / 2 - 4 / z;
		const size = 14;
		const k = 1 / Math.max(z, 1);
		if (e.icon) {
			glyph(ctx, s, e.icon, x, y - size * k, size * k, col);
			x += (size + 4) * k;
		}
		if (g.label && s.editing !== e.id) {
			ctx.save();
			ctx.translate(x, y);
			ctx.scale(k, k);
			text(ctx, { ...g.label, x: 0, y: -LINE_H }, s.palette.onSurface, s.palette.font, s.palette.surface);
			ctx.restore();
		}
	}
	ctx.globalAlpha = 1;
}

/* ───────────── overlays ───────────── */

/** The gap a link's label leaves in its line, or null when no label is painted or it sits beside the line (labelPlace). */
function labelGap(scene: Scene, s: DrawState, id: Id): Rect | null {
	const b = scene.lg.get(id)?.label;
	return b?.gap && s.view.zoom >= LOD_LINK_LABEL && s.editing !== id ? b : null;
}

function outline(ctx: CanvasRenderingContext2D, scene: Scene, id: Id, color: string, width: number, pad: number, vr: Rect, s: DrawState): Point | null {
	const eg = scene.eg.get(id);
	if (eg) {
		ctx.strokeStyle = color;
		ctx.lineWidth = width;
		if (eg.line) {
			const a = Math.max(vr.x - 10, (eg.line.x0 ?? -Infinity) - pad);
			const b = Math.min(vr.x + vr.width + 10, (eg.line.x1 ?? Infinity) + pad);
			ctx.strokeRect(a, eg.shape.y - pad, Math.max(0, b - a), eg.shape.height + 2 * pad);
			return { x: a + 4 * width, y: eg.shape.y - pad };
		}
		const r = eg.shape;
		shapePath(ctx, { x: r.x - pad, y: r.y - pad, width: r.width + 2 * pad, height: r.height + 2 * pad }, eg.round && !eg.label?.lines.length ? 'circle' : 'rounded', pad * 1.5);
		ctx.stroke();
		return { x: r.x - pad, y: r.y - pad };
	}
	const lg = scene.lg.get(id);
	if (!lg) return null;
	ctx.strokeStyle = color;
	ctx.lineWidth = width * 2;
	// the outline leaves the same gap at the label as the line itself: it is clipped out of the label's box
	const gap = labelGap(scene, s, id);
	if (gap) {
		ctx.save();
		ctx.beginPath();
		ctx.rect(vr.x - 100, vr.y - 100, vr.width + 200, vr.height + 200);
		ctx.rect(gap.x, gap.y, gap.width, gap.height);
		ctx.clip('evenodd');
	}
	ctx.beginPath();
	tracePath(ctx, lg);
	ctx.stroke();
	if (gap) ctx.restore();
	return lg.mid;
}

function tag(ctx: CanvasRenderingContext2D, s: DrawState, at: Point, name: string, color: string) {
	const k = 1 / s.view.zoom;
	ctx.font = `${10 * k}px ${s.palette.font}`;
	const w = ctx.measureText(name).width + 8 * k;
	ctx.fillStyle = color;
	ctx.beginPath();
	ctx.roundRect(at.x, at.y - 16 * k, w, 14 * k, 3 * k);
	ctx.fill();
	ctx.fillStyle = onColor(color);
	ctx.textAlign = 'left';
	ctx.textBaseline = 'middle';
	ctx.fillText(name, at.x + 4 * k, at.y - 9 * k);
}

function drawOverlays(ctx: CanvasRenderingContext2D, scene: Scene, s: DrawState, vr: Rect) {
	const p = s.palette;
	const k = 1 / s.view.zoom;
	ctx.setLineDash([]);
	for (const peer of s.peers) {
		const color = s.colors.get(peer.color) ?? p.onSurfaceVariant;
		let first: Point | null = null;
		const dragging = new Set(peer.dragging ?? []);
		for (const id of peer.selection ?? []) {
			// an item out of the picture (hidden, or a link with a hidden end) has no outline, and no name tag (#447)
			if (!scene.isShown(id, s.hidden)) continue;
			ctx.globalAlpha = dragging.has(id) ? 0.5 : 1;
			const at = outline(ctx, scene, id, color, 2 * k, 7 * k, vr, s);
			first ??= at;
		}
		ctx.globalAlpha = 1;
		if (first) tag(ctx, s, first, peer.name, color);
	}
	for (const id of s.selection) if (scene.isShown(id, s.hidden)) outline(ctx, scene, id, p.primary, 2 * k, 4 * k, vr, s);
	if (s.focus && scene.isShown(s.focus, s.hidden)) {
		ctx.setLineDash([4 * k, 3 * k]);
		outline(ctx, scene, s.focus, p.focus, 1.5 * k, 9 * k, vr, s);
		ctx.setLineDash([]);
	}
	if (s.handles) {
		for (const h of handlePoints(scene, s.handles, !!s.endHandles)) {
			ctx.fillStyle = h.kind === 'mid' ? p.surface : p.primary;
			ctx.strokeStyle = h.kind === 'mid' ? p.primary : p.surface;
			ctx.lineWidth = 1.5 * k;
			ctx.beginPath();
			if (h.kind === 'resize') ctx.rect(h.x - 4 * k, h.y - 4 * k, 8 * k, 8 * k);
			else if (h.kind === 'end') {
				// a diamond: it slides along its line
				ctx.moveTo(h.x, h.y - 5.5 * k);
				ctx.lineTo(h.x + 5.5 * k, h.y);
				ctx.lineTo(h.x, h.y + 5.5 * k);
				ctx.lineTo(h.x - 5.5 * k, h.y);
				ctx.closePath();
			} else ctx.arc(h.x, h.y, (h.kind === 'mid' ? 3.5 : 4.5) * k, 0, Math.PI * 2);
			ctx.fill();
			ctx.stroke();
		}
	}
	if (s.marquee) {
		ctx.fillStyle = alpha(p.primary, 0.08);
		ctx.strokeStyle = p.primary;
		ctx.lineWidth = k;
		ctx.setLineDash([4 * k, 3 * k]);
		ctx.fillRect(s.marquee.x, s.marquee.y, s.marquee.width, s.marquee.height);
		ctx.strokeRect(s.marquee.x, s.marquee.y, s.marquee.width, s.marquee.height);
		ctx.setLineDash([]);
	}
	if (s.draft) {
		const { from, to } = s.draft;
		ctx.strokeStyle = p.primary;
		ctx.fillStyle = p.primary;
		ctx.lineWidth = 1.5 * k;
		ctx.setLineDash([5 * k, 4 * k]);
		ctx.beginPath();
		ctx.moveTo(from.x, from.y);
		ctx.lineTo(to.x, to.y);
		ctx.stroke();
		ctx.setLineDash([]);
		ctx.beginPath();
		arrow(ctx, to, Math.atan2(to.y - from.y, to.x - from.x), 10 * k);
		ctx.fill();
	}
	// peer cursors in screen space: an original pointer mark (a notched triangle) and the peer's name
	ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
	for (const peer of s.peers) {
		const c = peer.cursor;
		if (!c || !Number.isFinite(c.x) || !Number.isFinite(c.y)) continue;
		const color = s.colors.get(peer.color) ?? p.onSurfaceVariant;
		const x = (c.x - s.view.x) * s.view.zoom;
		const y = (c.y - s.view.y) * s.view.zoom;
		ctx.fillStyle = color;
		ctx.strokeStyle = p.surface;
		ctx.lineWidth = 1.5;
		ctx.beginPath();
		ctx.moveTo(x, y);
		ctx.lineTo(x + 4, y + 13);
		ctx.lineTo(x + 6.5, y + 8);
		ctx.lineTo(x + 12, y + 6);
		ctx.closePath();
		ctx.stroke();
		ctx.fill();
		ctx.font = `11px ${p.font}`;
		const w = ctx.measureText(peer.name).width + 10;
		ctx.beginPath();
		ctx.roundRect(x + 10, y + 12, w, 16, 4);
		ctx.fill();
		ctx.fillStyle = onColor(color);
		ctx.textAlign = 'left';
		ctx.textBaseline = 'middle';
		ctx.fillText(peer.name, x + 15, y + 20.5);
	}
}

export type Handle = { kind: 'resize' | 'bend' | 'mid' | 'end'; x: number; y: number; index: number; corner?: 'nw' | 'ne' | 'sw' | 'se' | 'e' };

/**
 * The handles of the item showing them: corners of a box or event, the bottom-right corner of an icon or circle (they stay square), the right
 * edge of a text block; the bends of a link and a "+" at the middle of each segment (drag it to add a bend there); with `ends`, a link's
 * ends on theme lines (index 0 `from`, 1 `to`: drag one along its line to set its time).
 */
export function handlePoints(scene: Scene, id: Id, ends = false): Handle[] {
	const e = scene.entities.get(id);
	if (e) {
		const r = scene.eg.get(id)!.shape;
		const se = { kind: 'resize' as const, x: r.x + r.width, y: r.y + r.height, index: 0 };
		if (e.kind === 'box' || e.kind === 'event')
			return [{ ...se, corner: 'se' }, { kind: 'resize', x: r.x, y: r.y, index: 1, corner: 'nw' }, { kind: 'resize', x: r.x + r.width, y: r.y, index: 2, corner: 'ne' }, { kind: 'resize', x: r.x, y: r.y + r.height, index: 3, corner: 'sw' }];
		if (e.kind === 'icon' || e.kind === 'circle') return [{ ...se, corner: 'se' }];
		if (e.kind === 'text') return [{ kind: 'resize', x: r.x + r.width, y: r.y + r.height / 2, index: 0, corner: 'e' }];
		return [];
	}
	const g = scene.lg.get(id);
	if (!g) return [];
	const l = scene.links.get(id)!;
	const tips: Handle[] = ends ? [l.from, l.to].flatMap((end, i): Handle[] => (scene.eg.get(endId(end))?.line ? [{ kind: 'end', ...(i ? g.b : g.a), index: i }] : [])) : [];
	if (g.ctrl) return tips;
	const pts = [g.a, ...g.bends, g.b];
	const out: Handle[] = [...tips, ...g.bends.map((b, i): Handle => ({ kind: 'bend', x: b.x, y: b.y, index: i }))];
	for (let i = 1; i < pts.length; i++) out.push({ kind: 'mid', x: (pts[i - 1].x + pts[i].x) / 2, y: (pts[i - 1].y + pts[i].y) / 2, index: i - 1 });
	return out;
}
