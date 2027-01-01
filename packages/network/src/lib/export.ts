import { endId, labelPlace, LINE_H, type LinkGeom } from './geometry.js';
import { segRect } from './layout.js';
import type { Scene } from './scene.js';
import { ColorCache, readPalette, type Palette } from './theme.js';
import { RULER_H } from './time.js';
import type { ExportOptions, Id, NetworkEntity, NetworkLink, Rect } from './types.js';

/** Room around the content of an `all` or `selection` export, in chart units. */
export const EXPORT_MARGIN = 24;

/** What an export draws: the viewBox, the entities and links in paint order, and the time ruler's band along its top (null for none). */
export type ExportSet = { rect: Rect; entities: NetworkEntity[]; links: NetworkLink[]; ruler?: Rect | null };

/**
 * The content of an export. `all`: every entity that is not hidden, and the drawable links between them. `selection`: the selected entities
 * and the links between them. `viewport`: what is on screen (the view rectangle is the picture). The first two fit the picture to the content
 * (labels, rows, loops, arrowheads and link labels included) plus a margin, in whole chart units.
 */
export function exportSet(scene: Scene, scope: ExportOptions['scope'], o: { hidden: (id: Id) => boolean; selection: ReadonlySet<Id>; view: Rect; labelWidth: (text: string) => number; ruler?: boolean }): ExportSet {
	if (scope === 'viewport') {
		const entities = [...scene.visibleEntities(o.view, o.hidden)];
		// a link whose path (or label) crosses the view is on screen, even with both ends off it
		const links = scene.visibleLinks(o.view, (l) => o.hidden(l.id) || o.hidden(endId(l.from)) || o.hidden(endId(l.to))).filter((l) => crosses(scene.lg.get(l.id)!, o.view));
		// the ruler lies over the top of the view, as on screen
		return { rect: o.view, entities, links, ruler: o.ruler ? { ...o.view, height: RULER_H } : null };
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
			// a theme line counts by its y, and its label (at the left edge) by its width; a bounded one (time axis) by its ends too
			lines.push({ x: 0, y: g.line.y - g.line.width / 2 - 4 - LINE_H, width: 0, height: LINE_H + 4 + g.line.width });
			const label = (g.label?.width ?? 0) + ((e as NetworkEntity & { kind: 'themeline' }).icon ? 18 : 0);
			lineLabel = Math.max(lineLabel, label);
			for (const v of [g.line.x0, g.line.x1]) if (v !== undefined) add({ x: v, y: g.line.y, width: 0, height: 0 });
			// a bounded line's label starts 8 units into the line, wherever that is
			if (g.line.x0 !== undefined) add({ x: g.line.x0, y: g.line.y, width: 8 + label, height: 0 });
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
	// the ruler takes a band above the content
	const ry = Math.floor(y0 - m - (o.ruler ? RULER_H : 0));
	const rect = { x: rx, y: ry, width: Math.ceil(x1 + m) - rx, height: Math.ceil(y1 + m) - ry };
	return { rect, entities, links, ruler: o.ruler ? { x: rx, y: ry, width: rect.width, height: RULER_H } : null };
}

const overlaps = (a: Rect, b: Rect) => a.x <= b.x + b.width && b.x <= a.x + a.width && a.y <= b.y + b.height && b.y <= a.y + a.height;

/** Whether a link's drawn path, or its label, crosses a rectangle (with a little room for the stroke and arrowheads). */
export function crosses(g: LinkGeom, r: Rect, pad = 12): boolean {
	if (g.label && overlaps(g.label, r)) return true;
	const [x0, y0, x1, y1] = [r.x - pad, r.y - pad, r.x + r.width + pad, r.y + r.height + pad];
	for (let i = 1; i < g.path.length; i++) if (segRect(g.path[i - 1].x, g.path[i - 1].y, g.path[i].x, g.path[i].y, x0, y0, x1, y1)) return true;
	return false;
}

/** The part of an export on one page: the entities whose box, and the links whose path or label, meet its rectangle (theme lines always). */
export function cull(scene: Scene, set: ExportSet, r: Rect): ExportSet {
	return {
		rect: r,
		ruler: set.ruler && overlaps(set.ruler, r) ? set.ruler : null,
		entities: set.entities.filter((e) => e.kind === 'themeline' || overlaps(scene.eg.get(e.id)!.bounds, { x: r.x - 12, y: r.y - 12, width: r.width + 24, height: r.height + 24 })),
		links: set.links.filter((l) => crosses(scene.lg.get(l.id)!, r, 24))
	};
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

/** Largest canvas side, and area, an export draws: what every browser allows (iOS Safari caps a canvas at 16,777,216 pixels). */
export const MAX_SIDE = 16384;
export const MAX_AREA = 16_777_216;

/** The scale a picture of `width` × `height` chart units can be drawn at: `scale`, lowered to fit the canvas limits (`capped` then). */
export function pngScale(width: number, height: number, scale: number): { scale: number; capped: boolean } {
	const w = Math.max(1, width);
	const h = Math.max(1, height);
	const fit = Math.min(MAX_SIDE / w, MAX_SIDE / h, Math.sqrt(MAX_AREA / (w * h)));
	return scale > fit ? { scale: fit, capped: true } : { scale, capped: false };
}

/** A canvas as a PNG blob, or null when the browser could not encode it (too large for it); rejects when the canvas cannot be read. */
export function toPng(canvas: HTMLCanvasElement): Promise<Blob | null> {
	return new Promise((resolve, reject) => {
		try {
			canvas.toBlob(resolve, 'image/png');
		} catch (err) {
			reject(err);
		}
	});
}

/** Whether a canvas can be read back (a picture from another origin without CORS taints it for good). */
export function readable(ctx: CanvasRenderingContext2D): boolean {
	try {
		ctx.getImageData(0, 0, 1, 1);
		return true;
	} catch {
		return false;
	}
}

/* ───────────── pictures ───────────── */

const RASTER = /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/]+=*$/;
const PICTURE_MAX = 1024;
/** The most picture data (characters of data: URLs) one export embeds; past it, pictures are drawn as their icons. */
export const PICTURE_BUDGET = 8 * 1024 * 1024;

/**
 * The pictures of one export: each URL turned into its data: URL once (`pictureData`), within a total budget (`over` once a picture was
 * left out for it).
 */
export function pictureSource(loaded: (url: string) => HTMLImageElement | null, budget = PICTURE_BUDGET) {
	const memo = new Map<string, string | null>();
	let used = 0;
	const src = {
		over: false,
		get(url: string): string | null {
			let out = memo.get(url);
			if (out !== undefined) return out;
			out = pictureData(url, loaded);
			if (out && used + out.length > budget) {
				out = null;
				src.over = true;
			}
			used += out?.length ?? 0;
			memo.set(url, out);
			return out;
		}
	};
	return src;
}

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
/** `actual`: the chart at its own size; `page`: shrunk to one page; a number: shrunk to at most that many pages across. */
export type PrintFit = 'actual' | 'page' | number;
/** Paper sizes in millimetres, portrait. */
const PAPER: Record<PageSize, [number, number]> = { a4: [210, 297], letter: [215.9, 279.4], a3: [297, 420] };
/** The page margin (the print style sheet's `@page` rules use the same). */
export const PAGE_MARGIN_MM = 10;
/** The most pages a print makes: a larger chart is printed smaller, with a warning. */
export const MAX_PAGES = 100;
const MM_PER_UNIT = 25.4 / 96;

export type PrintPlan = {
	pageSize: PageSize;
	orientation: Orientation;
	cols: number;
	rows: number;
	/** Paper millimetres per CSS millimetre of the chart (1: its own size). */
	scale: number;
	/** Whether the page cap made it smaller than `fit` asked. */
	capped: boolean;
	/** The part of the chart on one page, in chart units, and its size on paper in millimetres. */
	tile: { width: number; height: number };
	paper: { width: number; height: number };
	/** The chart rectangle of each page, row by row. */
	pages: Rect[];
};

/**
 * How a chart rectangle prints: at `fit` (default its own size, a chart unit being a CSS pixel, 1/96 in), cut into as many pages as it takes,
 * at most MAX_PAGES (a larger chart prints smaller: \`capped\`). Without an orientation, the one that needs fewer pages, then the one that
 * prints larger; on a tie, landscape for a wide chart and portrait for a tall one.
 */
export function printPlan(rect: Rect, pageSize: PageSize = 'a4', orientation?: Orientation, fit: PrintFit = 'actual'): PrintPlan {
	const size = PAPER[pageSize] ?? PAPER.a4;
	const w = Math.max(1, rect.width);
	const h = Math.max(1, rect.height);
	const plan = (o: Orientation) => {
		const [pw, ph] = o === 'portrait' ? size : [size[1], size[0]];
		// a millimetre short of the printable area, so rounding never spills a page onto the next
		const paper = { width: pw - 2 * PAGE_MARGIN_MM - 1, height: ph - 2 * PAGE_MARGIN_MM - 1 };
		const [tw, th] = [paper.width / MM_PER_UNIT, paper.height / MM_PER_UNIT];
		let scale = fit === 'page' ? Math.min(1, tw / w, th / h) : typeof fit === 'number' && fit >= 1 ? Math.min(1, (Math.floor(fit) * tw) / w) : 1;
		const count = (k: number) => [Math.max(1, Math.ceil((w * k) / tw - 1e-6)), Math.max(1, Math.ceil((h * k) / th - 1e-6))];
		let [cols, rows] = count(scale);
		let capped = false;
		while (cols * rows > MAX_PAGES) {
			scale *= Math.sqrt(MAX_PAGES / (cols * rows)) * 0.999;
			[cols, rows] = count(scale);
			capped = true;
		}
		return { orientation: o, cols, rows, scale, capped, tile: { width: tw / scale, height: th / scale }, paper };
	};
	let best = orientation === 'portrait' || orientation === 'landscape' ? plan(orientation) : null;
	if (!best) {
		const p = plan('portrait');
		const l = plan('landscape');
		const d = p.cols * p.rows - l.cols * l.rows || l.scale - p.scale;
		best = d < 0 ? p : d > 0 ? l : w > h ? l : p;
	}
	const pages: Rect[] = [];
	for (let r = 0; r < best.rows; r++) for (let c = 0; c < best.cols; c++) pages.push({ x: rect.x + c * best.tile.width, y: rect.y + r * best.tile.height, width: best.tile.width, height: best.tile.height });
	return { pageSize: PAPER[pageSize] ? pageSize : 'a4', ...best, pages };
}

/** How long a print waits for the dialog to be reported closed once `window.print()` has returned, before it cleans up anyway. */
export const PRINT_SETTLE_MS = 60_000;
/** Prints in progress, any chart: their settle functions. */
const jobs = new Set<() => void>();
/** How many prints have their pages in the document (`<html>` has `trn-printing` while any does). */
let printing = 0;
/** The fallback page margin (for browsers without named pages), adopted by the document only while a chart print is pending. */
let pageSheet: CSSStyleSheet | null = null;

/**
 * Adds or removes the fallback `@page { margin }` rule: a constructed style sheet on `document.adoptedStyleSheets` (no <style> element,
 * no inline style: CSP allows it), so the host app's own printing is never affected. Skipped where constructed sheets are not supported.
 */
function pageMargin(doc: Document, on: boolean) {
	const Sheet = doc.defaultView?.CSSStyleSheet;
	if (!Sheet || !Array.isArray(doc.adoptedStyleSheets) || typeof Sheet.prototype.replaceSync !== 'function') return;
	if (on) {
		if (!pageSheet) {
			pageSheet = new Sheet();
			pageSheet.replaceSync(`@page { margin: ${PAGE_MARGIN_MM}mm; }`);
		}
		if (!doc.adoptedStyleSheets.includes(pageSheet)) doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, pageSheet];
	} else if (pageSheet) {
		const sheet = pageSheet;
		doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter((x) => x !== sheet);
	}
}

/**
 * Prints pages: puts them in a print-only container (the component's print style sheet shows it, and hides the rest of the page, while
 * \`<html>\` has \`trn-printing\`), one SVG document per page, opens the dialog and removes it all once the dialog is closed. Attributes and
 * classes only: no inline style or script (CSP).
 *
 * The dialog counts as closed on \`afterprint\`, but only once \`window.print()\` has returned (Safari can fire it early). Where it never comes
 * (a sandboxed frame without allow-modals, some WebViews), the first of a \`print\` media query turning false, focus, a pointer move or a key
 * after \`print()\` has returned, or PRINT_SETTLE_MS, settles it. A new print, from any chart, settles the ones still pending first, so no
 * stale pages are ever printed with it. \`done\` resolves when settled, and rejects when the dialog could not open.
 */
export function printPages(pages: readonly string[], plan: PrintPlan, win: Window = window): { done: Promise<void>; cancel: () => void } {
	for (const other of [...jobs]) other();
	const doc = win.document;
	const box = doc.createElement('div');
	box.className = 'trn-print';
	box.setAttribute('aria-hidden', 'true');
	for (const svg of pages) {
		const page = doc.createElement('div');
		page.className = `trn-print-page trn-${plan.pageSize}-${plan.orientation}`;
		page.appendChild(doc.importNode(new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement, true));
		box.appendChild(page);
	}
	doc.body.appendChild(box);
	if (printing++ === 0) {
		doc.documentElement.classList.add('trn-printing');
		pageMargin(doc, true);
	}
	let resolve!: () => void;
	let reject!: (e: unknown) => void;
	const done = new Promise<void>((res, rej) => ([resolve, reject] = [res, rej]));
	const media = win.matchMedia('print');
	let returned = false;
	let after = false;
	let settled = false;
	let timer: ReturnType<typeof setTimeout> | undefined;
	const BACK = ['focus', 'pointermove', 'keydown'] as const;
	const cleanup = () => {
		if (settled) return false;
		settled = true;
		jobs.delete(settle);
		box.remove();
		if (--printing === 0) {
			doc.documentElement.classList.remove('trn-printing');
			pageMargin(doc, false);
		}
		win.removeEventListener('afterprint', onAfter);
		media.removeEventListener('change', onMedia);
		for (const t of BACK) win.removeEventListener(t, onBack);
		clearTimeout(timer);
		return true;
	};
	const settle = () => {
		if (cleanup()) resolve();
	};
	const onAfter = () => {
		after = true;
		if (returned) settle();
	};
	const onMedia = (e: MediaQueryListEvent) => {
		if (!e.matches) onAfter();
	};
	const onBack = () => settle();
	jobs.add(settle);
	win.addEventListener('afterprint', onAfter);
	media.addEventListener('change', onMedia);
	try {
		win.print();
	} catch (err) {
		cleanup();
		reject(err);
		return { done, cancel: settle };
	}
	returned = true;
	if (after) settle();
	else {
		for (const t of BACK) win.addEventListener(t, onBack);
		timer = setTimeout(settle, PRINT_SETTLE_MS);
	}
	return { done, cancel: settle };
}
