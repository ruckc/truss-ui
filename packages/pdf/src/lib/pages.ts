// Page cache for one open document (page proxies, sizes, text content and rendered canvases in a small LRU, so the pages next to the
// current one are rendered ahead and flip instantly), plus the geometry between PDF user space and the page box. Adapted from EvalBot.
import type { PDFDocumentLoadingTask, PDFDocumentProxy, PDFPageProxy, PageViewport } from 'pdfjs-dist';
import type { TextContent, TextItem } from 'pdfjs-dist/types/src/display/api';
import type { PdfBox } from './types.js';

/** Largest canvas rendered (pixels); a bigger render is scaled down (browsers cap the canvas area). */
const MAX_CANVAS_PIXELS = 16_000_000;
const MAX_CANVASES = 8;

/** Page size in CSS px at scale 1, rotation applied. */
export interface PageSize {
	w: number;
	h: number;
}

/** A rectangle as fractions of the page box (0..1 from the top-left of the rendered page), so it scales with the page. */
export interface Frac {
	l: number;
	t: number;
	w: number;
	h: number;
}

/** A link of the page: an external URL or an internal destination, at a place on the page. */
export interface PageLink {
	rect: Frac;
	url?: string;
	dest?: string | unknown[];
}

/** An explicit destination resolved to a page and, when it names one, a point or region (page fractions). */
export interface ResolvedDest {
	page: number;
	rect?: Frac;
}

/** A user-space box as page fractions; `convertToViewportPoint` applies the view box origin (crop box) and the rotation. */
export function boxToFrac(vp: PageViewport, b: PdfBox): Frac {
	const [x1, y1] = vp.convertToViewportPoint(b.x, b.y) as [number, number];
	const [x2, y2] = vp.convertToViewportPoint(b.x + b.width, b.y + b.height) as [number, number];
	return { l: Math.min(x1, x2) / vp.width, t: Math.min(y1, y2) / vp.height, w: Math.abs(x2 - x1) / vp.width, h: Math.abs(y2 - y1) / vp.height };
}

/** The inverse of `boxToFrac`: page fractions back to a user-space box (rounded to 0.01 pt). */
export function fracToBox(vp: PageViewport, f: Frac): PdfBox {
	const [x1, y1] = vp.convertToPdfPoint(f.l * vp.width, f.t * vp.height) as [number, number];
	const [x2, y2] = vp.convertToPdfPoint((f.l + f.w) * vp.width, (f.t + f.h) * vp.height) as [number, number];
	const r = (n: number) => Math.round(n * 100) / 100;
	return { x: r(Math.min(x1, x2)), y: r(Math.min(y1, y2)), width: r(Math.abs(x2 - x1)), height: r(Math.abs(y2 - y1)) };
}

/** How much of a rectangle lies on the page: `in` (all of it), `part` or `out`. */
export function onPage(f: Frac): 'in' | 'part' | 'out' {
	const e = 1e-6;
	if (f.l + f.w <= 0 || f.t + f.h <= 0 || f.l >= 1 || f.t >= 1) return 'out';
	return f.l >= -e && f.t >= -e && f.l + f.w <= 1 + e && f.t + f.h <= 1 + e ? 'in' : 'part';
}

/** Only these links are followed by a plain click; anything else (javascript:, file:, data:, relative) is never made clickable. */
export function safeUrl(url: unknown): string | undefined {
	if (typeof url !== 'string') return undefined;
	try {
		return /^(https?|mailto):$/.test(new URL(url).protocol) ? url : undefined;
	} catch {
		return undefined;
	}
}

export class PdfPages {
	readonly pdf: PDFDocumentProxy;
	readonly #task: PDFDocumentLoadingTask;
	#pages = new Map<number, Promise<PDFPageProxy>>();
	#texts = new Map<number, Promise<TextContent>>();
	#canvases = new Map<string, Promise<HTMLCanvasElement>>();
	#destroyed = false;

	constructor(task: PDFDocumentLoadingTask, pdf: PDFDocumentProxy) {
		this.#task = task;
		this.pdf = pdf;
	}

	get numPages(): number {
		return this.pdf.numPages;
	}

	page(n: number): Promise<PDFPageProxy> {
		let p = this.#pages.get(n);
		if (!p) {
			p = this.pdf.getPage(n);
			this.#pages.set(n, p);
		}
		return p;
	}

	/** The viewport at scale 1 (CSS px, rotation applied). */
	async viewport(n: number): Promise<PageViewport> {
		return (await this.page(n)).getViewport({ scale: 1 });
	}

	async size(n: number): Promise<PageSize> {
		const vp = await this.viewport(n);
		return { w: vp.width, h: vp.height };
	}

	text(n: number): Promise<TextContent> {
		let t = this.#texts.get(n);
		if (!t) {
			t = this.page(n).then((p) => p.getTextContent());
			this.#texts.set(n, t);
		}
		return t;
	}

	/** The strings of a page's text items, in the order the text layer lays out its spans. */
	async strings(n: number): Promise<string[]> {
		return (await this.text(n)).items.map((i) => (i as TextItem).str); // no marked content: getTextContent() leaves it out
	}

	/** The page's link annotations, as page fractions (the PDF's own annotation layer is never rendered). */
	async links(n: number): Promise<PageLink[]> {
		const page = await this.page(n);
		const vp = page.getViewport({ scale: 1 });
		const out: PageLink[] = [];
		for (const a of await page.getAnnotations({ intent: 'display' })) {
			if (a.subtype !== 'Link') continue;
			const [x1, y1, x2, y2] = a.rect as number[];
			const rect = boxToFrac(vp, { x: x1, y: y1, width: x2 - x1, height: y2 - y1 });
			const url = safeUrl(a.url);
			if (url) out.push({ rect, url });
			else if (a.dest) out.push({ rect, dest: a.dest });
		}
		return out;
	}

	/** A named destination (else an outline item with that title, else an explicit destination array) resolved to its page and place. */
	async resolveDest(dest: string | unknown[]): Promise<ResolvedDest | null> {
		const none = () => null;
		let explicit = typeof dest === 'string' ? await this.pdf.getDestination(dest).catch(none) : dest;
		if (!explicit && typeof dest === 'string') {
			type Item = { title: string; dest: string | unknown[] | null; items: Item[] };
			const flat = (items: Item[]): Item[] => items.flatMap((i) => [i, ...flat(i.items)]);
			const want = dest.trim().toLowerCase();
			const hit = flat(((await this.pdf.getOutline()) ?? []) as Item[]).find((i) => i.title.trim().toLowerCase() === want)?.dest;
			explicit = typeof hit === 'string' ? await this.pdf.getDestination(hit).catch(none) : (hit as unknown[] | null | undefined) ?? null;
		}
		if (!Array.isArray(explicit) || !explicit.length) return null;
		const [ref, kind, ...args] = explicit as [unknown, { name?: string } | undefined, ...(number | null)[]];
		const index = typeof ref === 'number' ? ref : await this.pdf.getPageIndex(ref as never).catch(none);
		if (index === null) return null;
		const page = index + 1;
		if (page < 1 || page > this.numPages) return null;
		const vp = await this.viewport(page);
		const num = (v: number | null | undefined, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
		const [x0, y0, x1, y1] = vp.viewBox as number[]; // the crop box: [left, bottom, right, top]
		switch (kind?.name) {
			case 'XYZ': // left top zoom: a point, shown as a thin strip at that height
			case 'FitH':
			case 'FitBH': {
				const top = num(kind.name === 'XYZ' ? args[1] : args[0], y1);
				const left = kind.name === 'XYZ' ? num(args[0], x0) : x0;
				return { page, rect: boxToFrac(vp, { x: left, y: top, width: 1, height: 0 }) };
			}
			case 'FitR': {
				const [l, b, r, t] = args.map((v, i) => num(v, [x0, y0, x1, y1][i]));
				return { page, rect: boxToFrac(vp, { x: l, y: b, width: r - l, height: t - b }) };
			}
			default:
				return { page };
		}
	}

	/** The page rendered at `scale` device pixels per CSS px at scale 1 (cached). */
	canvas(n: number, scale: number): Promise<HTMLCanvasElement> {
		const key = `${n}@${scale.toFixed(3)}`;
		const hit = this.#canvases.get(key);
		if (hit) {
			// refresh its LRU position
			this.#canvases.delete(key);
			this.#canvases.set(key, hit);
			return hit;
		}
		const p = this.#render(n, scale);
		this.#canvases.set(key, p);
		p.catch(() => this.#canvases.delete(key));
		while (this.#canvases.size > MAX_CANVASES) this.#canvases.delete(this.#canvases.keys().next().value as string);
		return p;
	}

	async #render(n: number, scale: number): Promise<HTMLCanvasElement> {
		const page = await this.page(n);
		let vp = page.getViewport({ scale });
		const area = vp.width * vp.height;
		if (area > MAX_CANVAS_PIXELS) vp = page.getViewport({ scale: scale * Math.sqrt(MAX_CANVAS_PIXELS / area) });
		const canvas = document.createElement('canvas');
		canvas.width = Math.max(1, Math.floor(vp.width));
		canvas.height = Math.max(1, Math.floor(vp.height));
		if (this.#destroyed) throw new Error('Document closed');
		await page.render({ canvas, viewport: vp }).promise;
		return canvas;
	}

	destroy(): void {
		this.#destroyed = true;
		this.#canvases.clear();
		this.#texts.clear();
		this.#pages.clear();
		this.#task.destroy().catch(() => undefined); // "Loading aborted" when destroyed while it starts
	}
}
