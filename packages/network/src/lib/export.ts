import { endId, labelPlace, LINE_H } from './geometry.js';
import type { Scene } from './scene.js';
import { ColorCache, readPalette, type Palette } from './theme.js';
import type { ExportOptions, Id, NetworkEntity, NetworkLink, Rect } from './types.js';

/** Room around the content of an `all` or `selection` export, in chart units. */
export const EXPORT_MARGIN = 24;

/** What an export draws: the viewBox, and the entities and links in paint order. */
export type ExportSet = { rect: Rect; entities: NetworkEntity[]; links: NetworkLink[] };

/**
 * The content of an export. `all`: every entity that is not hidden, and the drawable links between them. `selection`: the selected entities
 * and the links between them. `viewport`: what is on screen (the view rectangle is the picture). The first two fit the picture to the content
 * (labels, rows, loops, arrowheads and link labels included) plus a margin, in whole chart units.
 */
export function exportSet(scene: Scene, scope: ExportOptions['scope'], o: { hidden: (id: Id) => boolean; selection: ReadonlySet<Id>; view: Rect; labelWidth: (text: string) => number }): ExportSet {
	if (scope === 'viewport') {
		const entities = [...scene.visibleEntities(o.view, o.hidden)];
		const shown = new Set(entities.map((e) => e.id));
		const links = [...scene.visibleLinks(o.view, (l) => o.hidden(l.id) || !shown.has(endId(l.from)) || !shown.has(endId(l.to)))];
		return { rect: o.view, entities, links };
	}
	const pick = scope === 'selection' ? (id: Id) => o.selection.has(id) && !o.hidden(id) : (id: Id) => !o.hidden(id);
	const entities = scene.order.filter((e) => pick(e.id));
	const ids = new Set(entities.map((e) => e.id));
	const links = scene.linkOrder.filter((l) => scene.lg.has(l.id) && !o.hidden(l.id) && ids.has(endId(l.from)) && ids.has(endId(l.to)));
	let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
	const add = (r: Rect) => {
		x0 = Math.min(x0, r.x);
		y0 = Math.min(y0, r.y);
		x1 = Math.max(x1, r.x + r.width);
		y1 = Math.max(y1, r.y + r.height);
	};
	let lineLabel = 0;
	const lines: Rect[] = [];
	for (const e of entities) {
		const g = scene.eg.get(e.id)!;
		if (!g.line) add(g.bounds);
		else {
			// a theme line counts by its y, and its label (at the left edge) by its width
			lines.push({ x: 0, y: g.line.y - g.line.width / 2 - 4 - LINE_H, width: 0, height: LINE_H + 4 + g.line.width });
			lineLabel = Math.max(lineLabel, (g.label?.width ?? 0) + ((e as NetworkEntity & { kind: 'themeline' }).icon ? 18 : 0));
		}
	}
	for (const l of links) {
		const g = scene.lg.get(l.id)!;
		const head = l.direction && l.direction !== 'none' ? 7 + Math.max(0.5, l.width ?? 1.5) * 2 : Math.max(0.5, l.width ?? 1.5);
		add({ x: g.bbox.x - head, y: g.bbox.y - head, width: g.bbox.width + 2 * head, height: g.bbox.height + 2 * head });
		if (l.label) add(labelPlace(g, o.labelWidth(l.label)));
	}
	if (x0 === Infinity) [x0, x1] = [0, 0];
	for (const r of lines) add({ ...r, x: x0 });
	if (y0 === Infinity) [y0, y1] = [0, 0];
	x1 = Math.max(x1, x0 + lineLabel);
	const m = EXPORT_MARGIN;
	const rx = Math.floor(x0 - m);
	const ry = Math.floor(y0 - m);
	return { rect: { x: rx, y: ry, width: Math.ceil(x1 + m) - rx, height: Math.ceil(y1 + m) - ry }, entities, links };
}

/* ───────────── theme ───────────── */

const DARK = /^:root\[data-theme=["']?dark["']?\]$/;
const LIGHT = /^:root(\[data-theme=["']?light["']?\])?$/;

/**
 * The custom properties a theme's own `:root` rules declare (classic truss tokens declare the light palette on `:root` and the dark one on
 * `:root[data-theme='dark']`), read from the page's style sheets, later rules winning. Rules inside `@media` are left out (the OS-scheme
 * copies); cascade layers and `@supports` are read through. Style sheets the page may not read (another origin) are skipped.
 */
export function schemeTokens(scheme: 'light' | 'dark', sheets: Iterable<CSSStyleSheet> = document.styleSheets): Map<string, string> {
	const want = scheme === 'dark' ? DARK : LIGHT;
	const out = new Map<string, string>();
	const walk = (rules: CSSRuleList) => {
		for (const r of rules) {
			if (r instanceof CSSStyleRule) {
				if (!want.test(r.selectorText.replace(/\s+/g, ''))) continue;
				for (const name of r.style) if (name.startsWith('--')) out.set(name, r.style.getPropertyValue(name).trim());
			} else if (!(r instanceof CSSMediaRule) && 'cssRules' in r) walk((r as CSSGroupingRule).cssRules);
		}
	};
	for (const sheet of sheets) {
		let rules: CSSRuleList;
		try {
			rules = sheet.cssRules;
		} catch {
			continue;
		}
		walk(rules);
	}
	return out;
}

/** The palette and colour resolution of an export, and what to undo once it is drawn. */
export type Themed = { palette: Palette; colors: ColorCache; dispose: () => void };

/**
 * Colours for an export in `theme`: `current` is the chart's own. `light` and `dark` are read from a hidden probe inside the chart, whatever
 * the page shows: it takes that `color-scheme` (so `light-dark()` tokens, as the named truss themes write them, pick that side) and the
 * scheme's own token values (classic tokens) for every token that is not written with `light-dark()` where the chart sits. Data colours
 * (`var(--token)`, `light-dark()`) resolve at the probe too. Everything is set through the CSSOM (CSP-safe); `dispose` removes the probe, so
 * resolve every colour before calling it.
 */
export function themed(root: HTMLElement, theme: ExportOptions['theme'], current: { palette: Palette; colors: ColorCache }): Themed {
	if (theme !== 'light' && theme !== 'dark') return { ...current, dispose: () => {} };
	const probe = document.createElement('div');
	probe.setAttribute('aria-hidden', 'true');
	probe.style.setProperty('display', 'none');
	probe.style.setProperty('color-scheme', theme);
	const here = getComputedStyle(root);
	for (const [name, value] of schemeTokens(theme)) if (!here.getPropertyValue(name).includes('light-dark(')) probe.style.setProperty(name, value);
	root.appendChild(probe);
	return { palette: readPalette(probe), colors: new ColorCache(probe), dispose: () => probe.remove() };
}

/* ───────────── PNG ───────────── */

/** Largest canvas side, and area, an export draws (what browsers allow, with room: Safari caps the area lower than Chromium). */
export const MAX_SIDE = 16384;
export const MAX_AREA = 64 * 1024 * 1024;

/** The scale a picture of `width` × `height` chart units can be drawn at: `scale`, lowered to fit the canvas limits (`capped` then). */
export function pngScale(width: number, height: number, scale: number): { scale: number; capped: boolean } {
	const w = Math.max(1, width);
	const h = Math.max(1, height);
	const fit = Math.min(MAX_SIDE / w, MAX_SIDE / h, Math.sqrt(MAX_AREA / (w * h)));
	return scale > fit ? { scale: fit, capped: true } : { scale, capped: false };
}

/** A canvas as a PNG blob (rejects when the canvas cannot be read, e.g. tainted by a picture from another origin). */
export function toPng(canvas: HTMLCanvasElement): Promise<Blob> {
	return new Promise((resolve, reject) => {
		try {
			canvas.toBlob((b) => (b ? resolve(b) : reject(new DOMException('truss-network: the PNG could not be encoded', 'EncodingError'))), 'image/png');
		} catch (err) {
			reject(err);
		}
	});
}

/* ───────────── pictures ───────────── */

const RASTER = /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/]+=*$/;
const PICTURE_MAX = 1024;

/**
 * A picture as a `data:` URL an SVG can embed: a raster `data:` URL as it is; anything else (a URL, an SVG) as a PNG drawn from the loaded
 * image, at most 1024 px a side. Null while it loads, when it failed, or when the image cannot be read back (another origin): the icon is
 * drawn instead, as on the canvas.
 */
export function pictureData(url: string, loaded: (url: string) => HTMLImageElement | null): string | null {
	if (RASTER.test(url)) return url;
	const img = loaded(url);
	if (!img || !img.naturalWidth || !img.naturalHeight) return null;
	const k = Math.min(1, PICTURE_MAX / Math.max(img.naturalWidth, img.naturalHeight));
	const c = document.createElement('canvas');
	c.width = Math.max(1, Math.round(img.naturalWidth * k));
	c.height = Math.max(1, Math.round(img.naturalHeight * k));
	try {
		c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
		const out = c.toDataURL('image/png');
		return RASTER.test(out) ? out : null;
	} catch {
		return null;
	}
}

/* ───────────── print ───────────── */

export type PageSize = 'a4' | 'letter' | 'a3';
export type Orientation = 'portrait' | 'landscape';
/** Paper sizes in millimetres, portrait. */
const PAPER: Record<PageSize, [number, number]> = { a4: [210, 297], letter: [215.9, 279.4], a3: [297, 420] };
/** The page margin (the print style sheet's `@page` rules use the same). */
export const PAGE_MARGIN_MM = 10;
const MM_PER_UNIT = 25.4 / 96;

export type PrintPlan = {
	pageSize: PageSize;
	orientation: Orientation;
	cols: number;
	rows: number;
	/** The part of the chart on one page, in chart units, and its size on paper in millimetres. */
	tile: { width: number; height: number };
	paper: { width: number; height: number };
	/** The chart rectangle of each page, row by row. */
	pages: Rect[];
};

/**
 * How a chart rectangle prints: at its own size (a chart unit is a CSS pixel, 1/96 in), cut into as many pages as it takes. Without an
 * orientation, the one that needs fewer pages (on a tie, landscape for a wide chart and portrait for a tall one).
 */
export function printPlan(rect: Rect, pageSize: PageSize = 'a4', orientation?: Orientation): PrintPlan {
	const size = PAPER[pageSize] ?? PAPER.a4;
	const plan = (o: Orientation) => {
		const [pw, ph] = o === 'portrait' ? size : [size[1], size[0]];
		// a millimetre short of the printable area, so rounding never spills a page onto the next
		const paper = { width: pw - 2 * PAGE_MARGIN_MM - 1, height: ph - 2 * PAGE_MARGIN_MM - 1 };
		const tile = { width: paper.width / MM_PER_UNIT, height: paper.height / MM_PER_UNIT };
		const cols = Math.max(1, Math.ceil(rect.width / tile.width - 1e-6));
		const rows = Math.max(1, Math.ceil(rect.height / tile.height - 1e-6));
		return { orientation: o, cols, rows, tile, paper };
	};
	let best = orientation === 'portrait' || orientation === 'landscape' ? plan(orientation) : null;
	if (!best) {
		const p = plan('portrait');
		const l = plan('landscape');
		const np = p.cols * p.rows;
		const nl = l.cols * l.rows;
		best = np < nl ? p : nl < np ? l : rect.width > rect.height ? l : p;
	}
	const pages: Rect[] = [];
	for (let r = 0; r < best.rows; r++) for (let c = 0; c < best.cols; c++) pages.push({ x: rect.x + c * best.tile.width, y: rect.y + r * best.tile.height, width: best.tile.width, height: best.tile.height });
	return { pageSize: PAPER[pageSize] ? pageSize : 'a4', ...best, pages };
}

/**
 * Puts the pages of a print into the document: a print-only container (the component's print style sheet shows it, and hides the rest of
 * the page, while `<html>` has `trn-printing`), one SVG per page, each a copy of the chart's SVG with that page's viewBox and its own ids.
 * Attributes and classes only: no inline style or script (CSP). Returns the function that removes it all again.
 */
export function mountPrint(svg: string, plan: PrintPlan, doc: Document = document): () => void {
	const parsed = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
	const box = doc.createElement('div');
	box.className = 'trn-print';
	box.setAttribute('aria-hidden', 'true');
	plan.pages.forEach((r, i) => {
		const page = doc.createElement('div');
		page.className = `trn-print-page trn-${plan.pageSize}-${plan.orientation}`;
		const s = doc.importNode(parsed, true) as unknown as SVGSVGElement;
		s.setAttribute('viewBox', `${r.x} ${r.y} ${r.width} ${r.height}`);
		s.setAttribute('width', `${plan.paper.width}mm`);
		s.setAttribute('height', `${plan.paper.height}mm`);
		// each page its own ids (clip paths), and its references to them
		for (const el of s.querySelectorAll('[id]')) el.id = `${el.id}-p${i}`;
		for (const el of s.querySelectorAll('[clip-path]')) el.setAttribute('clip-path', el.getAttribute('clip-path')!.replace(/url\(#([^)]+)\)/, `url(#$1-p${i})`));
		page.appendChild(s);
		box.appendChild(page);
	});
	doc.body.appendChild(box);
	doc.documentElement.classList.add('trn-printing');
	return () => {
		box.remove();
		doc.documentElement.classList.remove('trn-printing');
	};
}
