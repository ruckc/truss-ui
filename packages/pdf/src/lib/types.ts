/** What the viewer shows: a URL, or the bytes of a PDF (copied before pdf.js transfers them to its worker, so yours stay usable). */
export type PdfSource = string | URL | ArrayBuffer | Uint8Array;

/** A rectangle in PDF user space: points, origin at the bottom-left of the page's media box, before the page's /Rotate. */
export interface PdfBox {
	x: number;
	y: number;
	width: number;
	height: number;
}

/**
 * Where to go. Pass it as the `target` prop (re-applied when `targetKey` changes) or to `goTo(target)`.
 * - `{ page }`: a 1-based page.
 * - `{ page, x, y, width, height }`: a region in PDF user space, outlined and scrolled into view (centred when it fits).
 * - `{ page?, quote }`: a quote found fuzzily in the text layer (whitespace, hyphenation, ligature and punctuation tolerant) and highlighted.
 *   With `page` that page is searched first and the nearest page with an exact match wins; `strict` searches that page only.
 * - `{ dest }`: a named destination, else an outline (bookmark) item with that title.
 * - `{ annotation }`: an annotation of the `annotations` prop by id (its page, scrolled into view; `focus` also focuses it).
 */
export type PdfTarget =
	| { page: number; x?: undefined; quote?: undefined }
	| ({ page: number; quote?: undefined } & PdfBox)
	| { page?: number; quote: string; strict?: boolean }
	| { dest: string }
	| { annotation: string; focus?: boolean };

/** `found`: shown exactly; `partial`: only part of the quote matched, or the region lies partly off the page; `missing`: not found. */
export type PdfGoToResult = 'found' | 'partial' | 'missing';

/** Visual tone of an annotation, mapped to the Truss intent tokens (`info` uses the primary colour). */
export type PdfAnnotationTone = 'danger' | 'warning' | 'info' | 'neutral' | 'success' | 'primary';

/** A host-supplied overlay. It is drawn over the page and never written into the PDF. */
export interface PdfAnnotation {
	id: string;
	/** 1-based page. */
	page: number;
	/** One or more regions in PDF user space, or a quote to locate in the page's text layer. */
	target: { boxes: PdfBox[] } | { quote: string };
	/** Default `warning`. */
	tone?: PdfAnnotationTone;
	/** Shown in a tooltip on hover and focus, and used as the accessible name. Untrusted text is fine: it is bidi-isolated and never parsed as HTML. */
	label?: string;
	/** Quieter styling, e.g. an item already reviewed. */
	muted?: boolean;
}

/** What the user drew or selected when creating an annotation (`oncreate`). Storing it is up to the host. */
export interface PdfCreateDetail {
	page: number;
	/** In PDF user space: one box for a drawn region, one per line for a text selection. */
	boxes: PdfBox[];
	/** The selected text, or the text inside the drawn box. */
	text: string;
}
