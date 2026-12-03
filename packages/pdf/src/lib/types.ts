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

/** Tone of a review item's marker in the list and of an action button (the Truss intent tokens). */
export type ReviewTone = 'primary' | 'neutral' | 'success' | 'warning' | 'danger';

/**
 * One thing to review: a finding, a redaction, a comment, a checklist entry. Extra fields of your own are kept and handed back to
 * `filters`, `actions`, `onaction` and the `detail` snippet (the panel is generic over the item type).
 */
export interface ReviewItem {
	/** Stable id: the selection follows it across `items` updates. */
	id: string;
	/** 1-based page. Items without one are listed in the "Document" group, before the pages. */
	page?: number | null;
	/** The id of the viewer annotation this item is about: navigating scrolls it into view and selects it (`goTo({ annotation })`). */
	annotation?: string;
	/** Where to go when there is no `annotation` (a region, a quote); with neither, the item's `page`. */
	target?: PdfTarget;
	/** Shown in the list and announced. Untrusted text is fine: it is bidi-isolated and never parsed as HTML. */
	title: string;
	/** A second, quieter line in the list (an excerpt, a category). Bidi-isolated too. */
	description?: string;
	/** Colour of the item's marker. Default `warning`. */
	tone?: ReviewTone;
	/** The item's state (`open`, `accepted`...): filters and `actions[].applies` usually read it; `statuses` gives it a label and a tone. */
	status: string;
}

/** A filter segment: its count is the number of items it matches. */
export interface ReviewFilter<T extends ReviewItem = ReviewItem> {
	id: string;
	label: string;
	match: (item: T) => boolean;
}

/** What a confirmation asks before an action runs (return it from `ReviewAction.confirm`). */
export interface ReviewConfirm {
	title: string;
	message?: string;
	/** The text concerned, quoted under the message (bidi-isolated, never parsed as HTML). */
	excerpt?: string;
	/** Label of the confirming button. Default: the action's label. */
	confirmLabel?: string;
	/** Default: `danger` and `warning` actions keep their tone, the others are `primary`. */
	tone?: 'primary' | 'warning' | 'danger';
	/** Ask for a note, handed to `onaction` as `{ note }`. `true` is an optional note with the default label. */
	note?: boolean | { label?: string; placeholder?: string; required?: boolean; value?: string };
}

/** An action the host offers on the selected item (Accept, Dismiss, Reopen...). */
export interface ReviewAction<T extends ReviewItem = ReviewItem> {
	id: string;
	label: string;
	/** A single key or combination (`a`, `shift+d`): pressed inside the review, outside text fields, it runs the action on the selected item. */
	shortcut?: string;
	tone?: ReviewTone;
	/** Return a confirmation to show before the action runs, or nothing to run it at once. */
	confirm?: (item: T) => ReviewConfirm | null | undefined | false;
	/** Whether the action is offered for this item (default: always). */
	applies?: (item: T) => boolean;
	/** Offer it in the bulk bar too (with `bulk`), for the checked items it applies to. */
	bulk?: boolean;
	/** The confirmation for a bulk run on these items. */
	confirmBulk?: (items: T[]) => ReviewConfirm | null | undefined | false;
}

/** What an action is called with besides the item: the note typed in its confirmation. */
export interface ReviewActionDetail {
	note?: string;
}

/** How each status is shown: its label and tone (a status without an entry shows as is). */
export type ReviewStatuses = Record<string, { label: string; tone?: ReviewTone }>;

/** The part of a viewer the panel drives: a `PdfViewer`, a `PdfDialog`, or anything with the same `goTo`. */
export interface ReviewViewer {
	goTo(target: PdfTarget): Promise<PdfGoToResult>;
}
