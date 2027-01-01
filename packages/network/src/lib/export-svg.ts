import { ATTR_FONT, LINE_H, finite, type EntityGeom, type LinkGeom, type Measure, type TextBlock } from './geometry.js';
import { glyphData, type GlyphData } from './icons.js';
import { DASH, LOD_ICON_PX, accent, linkStroke, onColor } from './render.js';
import type { Scene } from './scene.js';
import { alpha, type ColorCache, type Palette } from './theme.js';
import { breakX, RULER_FONT, ruler as rulerOf, type TimeScale, type Zone } from './time.js';
import type { Id, NetworkEntity, NetworkLink, Peer, Point, Rect } from './types.js';

/**
 * A standalone SVG document of the chart, built from the scene model (the same geometry, labels and colours the canvas renderer paints at
 * zoom 1), not from a screenshot. Everything in it is escaped: labels, names and colours are the app's data.
 */
export type SvgInput = {
	scene: Scene;
	palette: Palette;
	colors: ColorCache;
	icons: Record<string, string | string[]> | undefined;
	measure: Measure;
	/** The viewBox, in chart units. */
	rect: Rect;
	/** What to draw, in paint order (theme lines among them). */
	entities: readonly NetworkEntity[];
	links: readonly NetworkLink[];
	dimmed: ReadonlySet<Id>;
	highlighted: ReadonlySet<Id>;
	/** Selection outlines and presence (cursors, peers' selections), or null for none. */
	overlays: { selection: ReadonlySet<Id>; peers: readonly Peer[] } | null;
	/** The background fill, or null for a transparent one. */
	background: string | null;
	/** A picture URL as an embeddable `data:` URL, or null to draw the icon instead. */
	picture: (url: string) => string | null;
	title: string;
	/** Prefix of the document's own ids (clip paths, pictures): unique per export, so two inlined exports never collide. */
	idPrefix?: string;
	/** The document's size on paper (e.g. `190mm`), instead of the viewBox's size in pixels. */
	size?: { width: string; height: string };
	/** The time axis: its mapping (break lines on an ordered axis), its zone, the ruler's band (null for no ruler) and accessible name. */
	time?: { scale: TimeScale; zone: Zone; ruler: Rect | null; label?: string } | null;
};

/** Distance from the top of a line's em box to its alphabetic baseline, as a share of the font size (the canvas draws with `top`). */
const ASCENT = 0.8;
/** The same from the middle of the em box (the canvas draws link labels and name tags with `middle`). */
const MIDDLE = ASCENT - 0.5;

/** Characters XML 1.0 does not allow, and unpaired surrogates: dropped, so the document stays well-formed whatever a label holds. */
const XML_BAD = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
const ENTITY: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** Text and attribute values, escaped for XML. */
export const esc = (s: string) => s.replace(XML_BAD, '').replace(/[&<>"']/g, (c) => ENTITY[c]);
/** Path data as the app may give it (icons): only path commands and numbers, anything else drops the path. */
const PATH_OK = /^[MmZzLlHhVvCcSsQqTtAaEe\d.,+\-\s]*$/;

/** A number for an attribute: rounded, and 0 for anything not finite. */
const num = (v: number, places = 2) => {
	const k = 10 ** places;
	return Number.isFinite(v) ? Math.round(v * k) / k : 0;
};
type Attrs = Record<string, string | number | null | undefined>;
const attrs = (a: Attrs) => {
	let out = '';
	for (const k in a) {
		const v = a[k];
		if (v != null) out += ` ${k}="${typeof v === 'number' ? num(v) : esc(v)}"`;
	}
	return out;
};
const tag = (name: string, a: Attrs, children?: string) => (children === undefined ? `<${name}${attrs(a)}/>` : `<${name}${attrs(a)}>${children}</${name}>`);

/** A rounded rectangle as path data, radii clockwise from the top-left, scaled down together when they do not fit (as a canvas does). */
export function roundRect(x: number, y: number, w: number, h: number, radii: number | [number, number, number, number]): string {
	const r = (typeof radii === 'number' ? [radii, radii, radii, radii] : radii).map((v) => Math.max(0, num(v)));
	const k = Math.min(1, w / Math.max(1e-9, r[0] + r[1]), w / Math.max(1e-9, r[3] + r[2]), h / Math.max(1e-9, r[0] + r[3]), h / Math.max(1e-9, r[1] + r[2]));
	const [a, b, c, d] = r.map((v) => num(v * k));
	const [x0, y0, x1, y1] = [num(x), num(y), num(x + w), num(y + h)];
	return `M${num(x0 + a)} ${y0}H${num(x1 - b)}A${b} ${b} 0 0 1 ${x1} ${num(y0 + b)}V${num(y1 - c)}A${c} ${c} 0 0 1 ${num(x1 - c)} ${y1}H${num(x0 + d)}A${d} ${d} 0 0 1 ${x0} ${num(y1 - d)}V${num(y0 + a)}A${a} ${a} 0 0 1 ${num(x0 + a)} ${y0}Z`;
}

/** A circle (two arcs) or a square / rounded rectangle, as path data: what a shape fills, strokes or clips to. */
function shape(r: Rect, kind: 'circle' | 'square' | 'rounded', radius = 6): string {
	if (kind !== 'circle') return roundRect(r.x, r.y, r.width, r.height, kind === 'rounded' ? radius : 0);
	const rad = Math.min(r.width, r.height) / 2;
	const cx = r.x + r.width / 2;
	const cy = r.y + r.height / 2;
	return `M${num(cx - rad)} ${num(cy)}A${num(rad)} ${num(rad)} 0 1 0 ${num(cx + rad)} ${num(cy)}A${num(rad)} ${num(rad)} 0 1 0 ${num(cx - rad)} ${num(cy)}Z`;
}

/** A link's path, as the canvas traces it (a quadratic curve for a fanned lane or a loop, else a polyline through the bends). */
const linkPath = (g: LinkGeom) =>
	`M${num(g.a.x)} ${num(g.a.y)}` + (g.ctrl ? `Q${num(g.ctrl.x)} ${num(g.ctrl.y)} ${num(g.b.x)} ${num(g.b.y)}` : g.path.slice(1).map((p) => `L${num(p.x)} ${num(p.y)}`).join(''));

const arrow = (tip: Point, ang: number, size: number) =>
	`M${num(tip.x)} ${num(tip.y)}L${num(tip.x - size * Math.cos(ang - 0.42))} ${num(tip.y - size * Math.sin(ang - 0.42))}L${num(tip.x - size * Math.cos(ang + 0.42))} ${num(tip.y - size * Math.sin(ang + 0.42))}Z`;

const dash = (d: number[]) => (d.length ? d.map((v) => num(v)).join(' ') : undefined);

export function buildSvg(s: SvgInput): string {
	const p = s.palette;
	const prefix = s.idPrefix ?? 'trn';
	let defs = '';
	let ids = 0;
	const glyphs = new Map<string, GlyphData>();

	/** A text block, line by line, as the canvas lays it out (`top` baseline, `lh` apart), with an optional halo behind. */
	function text(t: TextBlock, color: string, halo: string | null, lh = LINE_H): string {
		const anchor = t.align === 'center' ? 'middle' : t.align === 'end' ? 'end' : 'start';
		let lines = '';
		t.lines.forEach((line, i) => {
			if (line) lines += tag('text', { x: t.x, y: t.y + i * lh + (lh - t.size) / 2 + t.size * ASCENT }, esc(line));
		});
		if (!lines) return '';
		const ring = halo ? { stroke: halo, 'stroke-width': 3, 'stroke-linejoin': 'round', 'paint-order': 'stroke' } : {};
		return tag('g', { 'font-size': t.size, 'font-weight': t.bold ? 600 : null, 'text-anchor': anchor, fill: color, ...ring }, lines);
	}

	/** An icon as inline paths (its filled and its stroked parts), or a plain disc when it is too small to read, as on the canvas. */
	function glyph(name: string, x: number, y: number, size: number, color: string, minPx = LOD_ICON_PX): string {
		if (size < minPx) return tag('circle', { cx: x + size / 2, cy: y + size / 2, r: size / 3, fill: color });
		let g = glyphs.get(name);
		if (!g) glyphs.set(name, (g = glyphData(name, s.icons)));
		let out = '';
		if (g.fill && PATH_OK.test(g.fill)) out += tag('path', { d: g.fill, fill: color });
		if (g.stroke && PATH_OK.test(g.stroke)) out += tag('path', { d: g.stroke, fill: 'none', stroke: color, 'stroke-width': g.strokeWidth, 'stroke-linecap': 'square', 'stroke-linejoin': 'miter' });
		return out ? tag('g', { transform: `translate(${num(x)} ${num(y)}) scale(${num(size / g.box, 5)})` }, out) : '';
	}

	/** A clip path in the document's defs; returns its id. */
	function clip(d: string, evenodd = false): string {
		const id = `${prefix}-clip${ids++}`;
		defs += tag('clipPath', { id }, tag('path', { d, 'clip-rule': evenodd ? 'evenodd' : null }));
		return id;
	}

	/**
	 * The picture over a media box, clipped to its shape (cover-fitted); null when there is none to embed (the icon is drawn instead). Each
	 * picture is embedded once, as a symbol in the defs, and every entity that shows it refers to it.
	 */
	const pictures = new Map<string, string | null>();
	function picture(url: string | undefined, r: Rect, kind: 'circle' | 'square' | 'rounded'): string | null {
		if (!url) return null;
		let id = pictures.get(url);
		if (id === undefined) {
			const href = s.picture(url);
			id = href ? `${prefix}-pic${pictures.size}` : null;
			if (href) defs += tag('symbol', { id }, tag('image', { href, 'xlink:href': href, width: '100%', height: '100%', preserveAspectRatio: 'xMidYMid slice' }));
			pictures.set(url, id);
		}
		if (!id) return null;
		return tag('g', { 'clip-path': `url(#${clip(shape(r, kind, 4))})` }, tag('use', { href: `#${id}`, 'xlink:href': `#${id}`, x: r.x, y: r.y, width: r.width, height: r.height }));
	}

	function labelAndRows(e: NetworkEntity, g: EntityGeom, halo: boolean): string {
		const h = halo ? p.surface : null;
		let out = g.label ? text(g.label, p.onSurface, h) : '';
		for (const a of g.attrs) {
			const color = s.colors.get(a.row.color) ?? p.onSurfaceVariant;
			let x = a.x;
			if (a.row.symbol) {
				out += glyph(a.row.symbol, x, a.y + 1.5, 12, color, 7);
				x += 16;
			}
			out += text({ lines: [a.row.value], x, y: a.y, align: 'start', size: ATTR_FONT, bold: false, width: a.width }, color, h);
		}
		return out;
	}

	function entity(e: NetworkEntity, g: EntityGeom): string {
		const col = accent(s, e);
		let out = '';
		if (s.highlighted.has(e.id)) {
			const r = g.shape;
			out += tag('path', { d: shape({ x: r.x - 6, y: r.y - 6, width: r.width + 12, height: r.height + 12 }, g.round ? 'circle' : 'rounded', 10), fill: alpha(p.warning, 0.3) });
		}
		switch (e.kind) {
			case 'icon': {
				const m = g.media!;
				const f = e.frame;
				const fk = f?.shape ?? 'circle';
				if (f) out += tag('path', { d: shape(g.shape, fk), fill: s.colors.get(f.fill) ?? 'none', stroke: s.colors.get(f.color) ?? col ?? p.outline, 'stroke-width': Math.max(0.5, f.width ?? 2) });
				const inset = m.size * (f ? 0.2 : 0.04);
				const box = { x: m.x + inset, y: m.y + inset, width: m.size - 2 * inset, height: m.size - 2 * inset };
				out += picture(e.picture, f ? box : g.shape, fk) ?? glyph(e.icon, box.x, box.y, box.width, col ?? p.onSurface);
				out += labelAndRows(e, g, true);
				break;
			}
			case 'circle': {
				out += tag('path', { d: shape(g.shape, 'circle'), fill: s.colors.get(e.fill) ?? p.containerHigh, stroke: col ?? p.outline, 'stroke-width': 1.5 });
				const m = g.media!;
				const r = { x: m.x, y: m.y, width: m.size, height: m.size };
				out += picture(e.picture, r, 'circle') ?? (e.icon ? glyph(e.icon, m.x, m.y, m.size, col ?? p.onSurface) : '');
				out += labelAndRows(e, g, true);
				break;
			}
			case 'box':
			case 'event': {
				const r = g.shape;
				out += tag('path', { d: roundRect(r.x, r.y, r.width, r.height, e.kind === 'box' ? Math.max(0, finite(e.radius, 4)) : 4), fill: s.colors.get(e.fill) ?? p.container, stroke: e.kind === 'box' ? (col ?? p.outlineVariant) : p.outlineVariant, 'stroke-width': 1.5 });
				if (e.kind === 'event') {
					out += tag('path', { d: roundRect(r.x, r.y, 4, r.height, [4, 0, 0, 4]), fill: col ?? p.primary });
					out += text(g.date!, p.onSurfaceVariant, null);
				}
				const m = g.media;
				if (m) {
					const mr = { x: m.x, y: m.y, width: m.size, height: m.size };
					out += picture(e.kind === 'box' ? e.picture : undefined, mr, 'rounded') ?? (e.icon ? glyph(e.icon, m.x, m.y, m.size, col ?? p.onSurfaceVariant) : '');
				}
				out += labelAndRows(e, g, false);
				break;
			}
			case 'text': {
				const fill = s.colors.get(e.fill);
				const border = s.colors.get(e.border);
				const r = g.shape;
				if (fill || border) out += tag('path', { d: roundRect(r.x, r.y, r.width, r.height, 4), fill: fill ?? 'none', stroke: border, 'stroke-width': border ? 1 : null });
				const t = g.label!;
				if (t.size < 4) {
					// too small to read, as on the canvas: bars where the lines are
					const bar = alpha(col ?? p.onSurface, 0.35);
					t.lines.forEach((_, i) => (out += tag('rect', { x: r.x, y: t.y + i * t.size * 1.3 + t.size * 0.3, width: r.width * 0.8, height: t.size * 0.6, fill: bar })));
				} else out += text(t, col ?? p.onSurface, null, t.size * 1.3);
				break;
			}
		}
		return tag('g', { 'data-id': e.id, 'data-kind': e.kind, opacity: s.dimmed.has(e.id) ? 0.25 : null }, out);
	}

	/** A theme line across the whole picture (or, bounded on a time axis, where it is), its icon and label at its start. */
	function themeline(e: NetworkEntity & { kind: 'themeline' }, g: EntityGeom): string {
		const line = g.line!;
		const col = accent(s, e) ?? p.onSurfaceVariant;
		const x0 = Math.max(s.rect.x, line.x0 ?? -Infinity);
		const x1 = Math.min(s.rect.x + s.rect.width, line.x1 ?? Infinity);
		if (x1 < x0) return '';
		let out = '';
		if (s.highlighted.has(e.id)) out += tag('path', { d: `M${num(x0)} ${num(line.y)}H${num(x1)}`, stroke: alpha(p.warning, 0.35), 'stroke-width': line.width + 10 });
		out += tag('path', { d: `M${num(x0)} ${num(line.y)}H${num(x1)}`, stroke: col, 'stroke-width': line.width, 'stroke-linecap': 'butt', 'stroke-dasharray': dash(DASH[e.style ?? 'solid'](line.width)) });
		let x = x0 + 8;
		const y = line.y - line.width / 2 - 4;
		if (e.icon) {
			out += glyph(e.icon, x, y - 14, 14, col);
			x += 18;
		}
		if (g.label) out += text({ ...g.label, x, y: y - LINE_H }, p.onSurface, p.surface);
		return tag('g', { 'data-id': e.id, 'data-kind': e.kind, opacity: s.dimmed.has(e.id) ? 0.25 : null }, out);
	}


	function links(): string {
		let lines = '';
		let heads = '';
		let labels = '';
		for (const l of s.links) {
			const g = s.scene.lg.get(l.id)!;
			const op = s.dimmed.has(l.id) ? 0.25 : null;
			const st = linkStroke(s, l);
			let line = '';
			if (s.highlighted.has(l.id)) line += tag('path', { d: linkPath(g), stroke: alpha(p.warning, 0.35), 'stroke-width': (l.width ?? 1.5) + 8 });
			line += tag('path', { d: linkPath(g), stroke: st.color, 'stroke-width': st.width, 'stroke-dasharray': dash(DASH[st.style](st.width)) });
			lines += tag('g', { 'data-id': l.id, opacity: op }, line);
			const dir = l.direction ?? 'none';
			if (dir !== 'none') {
				const size = 7 + st.width * 2;
				let d = '';
				if (dir === 'forward' || dir === 'both') d += arrow(g.b, g.angB, size);
				if (dir === 'back' || dir === 'both') d += arrow(g.a, g.angA, size);
				heads += tag('path', { 'data-arrow': l.id, d, fill: st.color, opacity: op });
			}
			const b = g.label;
			if (l.label && b) {
				labels += tag(
					'g',
					{ 'data-label': l.id, 'data-gap': b.gap ? 'true' : 'false', opacity: op },
					tag('path', { d: roundRect(b.x, b.y, b.width, b.height, 4), fill: p.surface }) +
						tag('text', { x: b.x + b.width / 2, y: b.y + b.height / 2 + 0.5 + ATTR_FONT * MIDDLE, 'text-anchor': 'middle', 'font-size': ATTR_FONT, fill: p.onSurfaceVariant }, esc(l.label))
				);
			}
		}
		return tag('g', { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, lines) + heads + labels;
	}

	/* ───────────── overlays ───────────── */

	/** An item's outline (selection or a peer's), and where a name tag goes; null for an item not in the picture. */
	function outline(id: Id, color: string, width: number, pad: number): { svg: string; at: Point } | null {
		const e = s.scene.entities.get(id);
		const eg = s.scene.eg.get(id);
		if (e && eg && drawn.has(id)) {
			const r = eg.shape;
			if (eg.line) {
				const a = Math.max(s.rect.x - 10, (eg.line.x0 ?? -Infinity) - pad);
				const b = Math.min(s.rect.x + s.rect.width + 10, (eg.line.x1 ?? Infinity) + pad);
				const d = roundRect(a, r.y - pad, Math.max(0, b - a), r.height + 2 * pad, 0);
				return { svg: tag('path', { d, fill: 'none', stroke: color, 'stroke-width': width }), at: { x: a + 4 * width, y: r.y - pad } };
			}
			const d = shape({ x: r.x - pad, y: r.y - pad, width: r.width + 2 * pad, height: r.height + 2 * pad }, eg.round && !eg.label?.lines.length ? 'circle' : 'rounded', pad * 1.5);
			return { svg: tag('path', { d, fill: 'none', stroke: color, 'stroke-width': width }), at: { x: r.x - pad, y: r.y - pad } };
		}
		const l = s.scene.links.get(id);
		const lg = s.scene.lg.get(id);
		if (!l || !lg || !drawn.has(id)) return null;
		// the outline leaves the same gap at the label as the line itself
		let cp: string | null = null;
		const b = lg.label;
		if (b?.gap) {
			const big = roundRect(s.rect.x - 100, s.rect.y - 100, s.rect.width + 200, s.rect.height + 200, 0);
			cp = `url(#${clip(big + roundRect(b.x, b.y, b.width, b.height, 0), true)})`;
		}
		return { svg: tag('path', { d: linkPath(lg), fill: 'none', stroke: color, 'stroke-width': width * 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'clip-path': cp }), at: lg.mid };
	}

	function nameTag(at: Point, name: string, color: string): string {
		const w = s.measure(name, 10) + 8;
		return tag('path', { d: roundRect(at.x, at.y - 16, w, 14, 3), fill: color }) + tag('text', { x: at.x + 4, y: at.y - 9 + 10 * MIDDLE, 'font-size': 10, fill: onColor(color) }, esc(name));
	}

	function overlays(o: NonNullable<SvgInput['overlays']>): string {
		let out = '';
		for (const peer of o.peers) {
			const color = s.colors.get(peer.color) ?? p.onSurfaceVariant;
			const dragging = new Set(peer.dragging ?? []);
			let first: Point | null = null;
			for (const id of peer.selection ?? []) {
				const got = outline(id, color, 2, 7);
				if (!got) continue;
				out += tag('g', { opacity: dragging.has(id) ? 0.5 : null }, got.svg);
				first ??= got.at;
			}
			if (first) out += nameTag(first, peer.name, color);
		}
		for (const id of o.selection) out += outline(id, p.primary, 2, 4)?.svg ?? '';
		// presence cursors: the same notched triangle and name the canvas draws (at zoom 1, a pixel is a chart unit)
		for (const peer of o.peers) {
			const c = peer.cursor;
			if (!c || !Number.isFinite(c.x) || !Number.isFinite(c.y)) continue;
			const color = s.colors.get(peer.color) ?? p.onSurfaceVariant;
			const { x, y } = c;
			const w = s.measure(peer.name, 11) + 10;
			out += tag('path', { d: `M${num(x)} ${num(y)}L${num(x + 4)} ${num(y + 13)}L${num(x + 6.5)} ${num(y + 8)}L${num(x + 12)} ${num(y + 6)}Z`, fill: color, stroke: p.surface, 'stroke-width': 1.5, 'paint-order': 'stroke' });
			out += tag('path', { d: roundRect(x + 10, y + 12, w, 16, 4), fill: color });
			out += tag('text', { x: x + 15, y: y + 20.5 + 11 * MIDDLE, 'font-size': 11, fill: onColor(color) }, esc(peer.name));
		}
		return out;
	}

	/* ───────────── time axis ───────────── */

	/** Ordered axis: faint dashed lines down the picture where gaps between times were collapsed. */
	function breakLines(time: TimeScale): string {
		let d = '';
		for (const i of time.breaks) {
			const x = breakX(time, i);
			if (x >= s.rect.x && x <= s.rect.x + s.rect.width) d += `M${num(x)} ${num(s.rect.y)}V${num(s.rect.y + s.rect.height)}`;
		}
		return d ? tag('path', { 'data-breaks': 'true', d, stroke: alpha(p.outline, 0.35), 'stroke-width': 1, 'stroke-dasharray': '4 4', fill: 'none' }) : '';
	}

	/** The ruler's band (the part of it in this picture): ticks and labels at zoom 1, break markers, as the canvas draws it. */
	function rulerBand(t: NonNullable<SvgInput['time']>, band: Rect): string {
		const x0 = Math.max(band.x, s.rect.x);
		const x1 = Math.min(band.x + band.width, s.rect.x + s.rect.width);
		const r = rulerOf(t.scale, t.zone, { x: x0, zoom: 1, width: x1 - x0 }, (text) => s.measure(text, RULER_FONT));
		const h = band.height;
		const y = band.y;
		let ticks = '';
		let labels = '';
		for (const k of r.ticks) {
			const x = x0 + k.x;
			ticks += `M${num(x)} ${num(y + h - 9)}V${num(y + h - 1)}`;
			labels += tag('text', { x: x + 4, y: y + h / 2 - 2 + RULER_FONT * MIDDLE, 'data-t': String(Math.round(k.t)) }, esc(k.label));
		}
		let breaks = '';
		for (const bx of r.breaks) for (const dd of [-2, 2]) breaks += `M${num(x0 + bx + dd - 3)} ${num(y + h + 1)}L${num(x0 + bx + dd + 3)} ${num(y + h - 11)}`;
		return tag(
			'g',
			{ 'data-ruler': 'true', 'aria-label': t.label },
			tag('rect', { x: x0, y, width: x1 - x0, height: h, fill: p.surface }) +
				tag('rect', { x: x0, y: y + h - 1, width: x1 - x0, height: 1, fill: p.outlineVariant }) +
				(ticks || breaks ? tag('path', { d: ticks + breaks, stroke: p.outline, 'stroke-width': 1, fill: 'none' }) : '') +
				(labels ? tag('g', { 'font-size': RULER_FONT, fill: p.onSurfaceVariant }, labels) : '')
		);
	}

	/* ───────────── the document ───────────── */
	const drawn = new Set<Id>([...s.entities.map((e) => e.id), ...s.links.map((l) => l.id)]);
	const { x, y, width, height } = s.rect;
	let body = s.background ? tag('rect', { x, y, width, height, fill: s.background }) : '';
	if (s.time?.scale.breaks.length) body += breakLines(s.time.scale);
	for (const e of s.entities) if (e.kind === 'themeline') body += themeline(e, s.scene.eg.get(e.id)!);
	body += links();
	for (const e of s.entities) if (e.kind !== 'themeline') body += entity(e, s.scene.eg.get(e.id)!);
	if (s.overlays) body += overlays(s.overlays);
	if (s.time?.ruler) body += rulerBand(s.time, s.time.ruler);
	const root = {
		xmlns: 'http://www.w3.org/2000/svg',
		'xmlns:xlink': 'http://www.w3.org/1999/xlink',
		width: s.size?.width ?? width,
		height: s.size?.height ?? height,
		viewBox: `${num(x)} ${num(y)} ${num(width)} ${num(height)}`,
		'font-family': p.font,
		'xml:space': 'preserve'
	};
	return `<?xml version="1.0" encoding="UTF-8"?>\n${tag('svg', root, tag('title', {}, esc(s.title)) + (defs ? tag('defs', {}, defs) : '') + body)}`;
}
