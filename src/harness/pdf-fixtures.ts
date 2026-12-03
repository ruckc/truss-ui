// Tiny PDFs for the @ruckc/truss-pdf harness, written by hand (no PDF library): known text in the standard Helvetica font, a rotated page,
// a page with a crop box away from the origin, named destinations, an outline item and link annotations. Built in memory, so the server
// render and the browser use the same bytes and nothing is served from disk.
import type { PdfAnnotation, ReviewAction, ReviewFilter, ReviewItem, ReviewStatuses } from '@ruckc/truss-pdf';

type Text = [x: number, y: number, size: number, text: string];
type Dest = [page: number, kind: string, ...args: (number | null)[]];
type PageSpec = { texts: Text[]; media?: number[]; crop?: number[]; rotate?: number; links?: { rect: number[]; uri?: string; dest?: string }[]; notes?: { rect: number[]; text: string }[] };

const esc = (s: string) => s.replace(/[\\()]/g, (c) => `\\${c}`);

function build(pages: PageSpec[], dests: Record<string, Dest> = {}, outline: { title: string; dest: Dest | string }[] = []): Uint8Array {
	const pageRef = (i: number) => `${4 + 2 * i} 0 R`;
	const destArr = ([i, kind, ...args]: Dest) => `[${pageRef(i)} /${kind}${args.map((a) => ` ${a ?? 'null'}`).join('')}]`;
	const firstOutline = 4 + 2 * pages.length;
	const objs: string[] = [];
	const destDict = Object.entries(dests).map(([k, d]) => `/${k} ${destArr(d)}`).join(' ');
	objs[1] = `<< /Type /Catalog /Pages 2 0 R /Dests << ${destDict} >>${outline.length ? ` /Outlines ${firstOutline} 0 R /PageMode /UseOutlines` : ''} >>`;
	objs[2] = `<< /Type /Pages /Kids [${pages.map((_, i) => pageRef(i)).join(' ')}] /Count ${pages.length} >>`;
	objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
	pages.forEach((p, i) => {
		const content = p.texts.map(([x, y, size, t]) => `BT /F1 ${size} Tf ${x} ${y} Td (${esc(t)}) Tj ET`).join('\n');
		const annots = (p.links ?? []).map((l) => `<< /Type /Annot /Subtype /Link /Rect [${l.rect.join(' ')}] /Border [0 0 0] ${l.uri ? `/A << /S /URI /URI (${esc(l.uri)}) >>` : `/Dest /${l.dest}`} >>`);
		for (const n of p.notes ?? []) annots.push(`<< /Type /Annot /Subtype /Text /Rect [${n.rect.join(' ')}] /Contents (${esc(n.text)}) >>`);
		objs[4 + 2 * i] = `<< /Type /Page /Parent 2 0 R /MediaBox [${(p.media ?? [0, 0, 612, 792]).join(' ')}]${p.crop ? ` /CropBox [${p.crop.join(' ')}]` : ''}${p.rotate ? ` /Rotate ${p.rotate}` : ''} /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + 2 * i} 0 R${annots.length ? ` /Annots [${annots.join(' ')}]` : ''} >>`;
		objs[5 + 2 * i] = `<< /Length ${content.length} >>\nstream\n${content}\nendstream`;
	});
	if (outline.length) {
		const item = (k: number) => firstOutline + 1 + k;
		objs[firstOutline] = `<< /Type /Outlines /First ${item(0)} 0 R /Last ${item(outline.length - 1)} 0 R /Count ${outline.length} >>`;
		outline.forEach((o, k) => {
			objs[item(k)] = `<< /Title (${esc(o.title)}) /Parent ${firstOutline} 0 R /Dest ${typeof o.dest === 'string' ? `(${o.dest})` : destArr(o.dest)}${k ? ` /Prev ${item(k - 1)} 0 R` : ''}${k < outline.length - 1 ? ` /Next ${item(k + 1)} 0 R` : ''} >>`;
		});
	}
	let out = '%PDF-1.7\n';
	const offsets: number[] = [];
	for (let n = 1; n < objs.length; n++) {
		offsets[n] = out.length;
		out += `${n} 0 obj\n${objs[n]}\nendobj\n`;
	}
	const xref = out.length;
	out += `xref\n0 ${objs.length}\n0000000000 65535 f \n${offsets.slice(1).map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
	out += `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
	return Uint8Array.from(out, (c) => c.charCodeAt(0));
}

/**
 * Four pages:
 * 1. headings, a hyphenated line break, a link to https://example.com/, a link to the `chapter-3` destination, a `javascript:` link (never
 *    clickable), a link to a destination that does not exist, a sticky note and a footer near the bottom;
 * 2. the termination clause, "the final clause" (for ligature-tolerant matching) and a line written as two runs far apart;
 * 3. rotated 90 degrees;
 * 4. a crop box [100 100 500 700] (its origin is not 0,0).
 * Named destinations: `chapter-3` (page 3, XYZ) and `cropped` (page 4, FitR). Outline: "Appendix" (page 2, Fit) and "Chapter Three" (by name).
 */
export function samplePdf(): Uint8Array {
	return build(
		[
			{
				texts: [
					[72, 720, 18, 'Page one heading'],
					[72, 680, 12, 'The quick brown fox jumps over the lazy dog.'],
					[72, 650, 12, 'This sentence ends with a hyphen-'],
					[72, 636, 12, 'ated word and continues.'],
					[72, 600, 12, 'Visit the example site.'],
					[72, 570, 12, 'Jump to chapter three.'],
					[300, 600, 12, 'Unsafe script link.'],
					[72, 60, 12, 'Footer near the bottom of page one.']
				],
				links: [
					{ rect: [72, 596, 210, 612], uri: 'https://example.com/' },
					{ rect: [72, 566, 200, 582], dest: 'chapter-3' },
					{ rect: [300, 596, 420, 612], uri: 'javascript:alert(1)' },
					{ rect: [300, 566, 420, 582], dest: 'no-such-destination' }
				],
				notes: [{ rect: [500, 700, 520, 720], text: 'A sticky note (not a link: never drawn)' }]
			},
			{
				texts: [
					[72, 720, 18, 'Page two heading'],
					[72, 680, 12, 'The termination clause applies after thirty days.'],
					[72, 650, 12, 'This is the final clause of the agreement.'],
					[72, 600, 12, 'Split run'],
					[300, 600, 12, 'continues here.'],
					[72, 300, 12, 'Second half of page two.']
				]
			},
			{ texts: [[72, 720, 12, 'Rotated page three text.']], rotate: 90 },
			{ texts: [[150, 600, 12, 'Cropped page four text.']], crop: [100, 100, 500, 700] }
		],
		{ 'chapter-3': [2, 'XYZ', 72, 740, null], cropped: [3, 'FitR', 140, 580, 400, 620] },
		[{ title: 'Appendix', dest: [1, 'Fit'] }, { title: 'Chapter Three', dest: 'chapter-3' }]
	);
}

/** Not a PDF: pdf.js rejects it. */
export function badPdf(): Uint8Array {
	return Uint8Array.from('this is not a pdf', (c) => c.charCodeAt(0));
}

/** One page, no destinations and no outline. */
export function onePagePdf(): Uint8Array {
	return build([{ texts: [[72, 700, 12, 'The only page.']] }]);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Calls a method of the real object (pdf.js proxies use private fields, so `this` must be the target). */
const own = (t: any, k: PropertyKey) => (typeof t[k] === 'function' ? t[k].bind(t) : t[k]);

/**
 * pdf.js wrapped for tests (pass it to `configurePdf({ loader })`): documents open `open` ms late, pages load `page` ms and render `render` ms late, and with
 * `failRender` a render fails. Everything else is the real pdf.js.
 */
export function slowPdfJs(real: any, o: { open?: number; page?: number; render?: number; failRender?: boolean } = {}) {
	const page = (pg: any) => new Proxy(pg, {
		get: (t, k) => k !== 'render' ? own(t, k) : (params: unknown) => {
			const task = t.render(params);
			const promise = sleep(o.render ?? 0).then(() => (o.failRender ? Promise.reject(new Error('render broke')) : task.promise));
			promise.catch(() => undefined);
			return { promise, cancel: () => task.cancel() };
		}
	});
	const doc = (d: any) => new Proxy(d, { get: (t, k) => (k === 'getPage' ? async (n: number) => (await sleep(o.page ?? 0), page(await t.getPage(n))) : own(t, k)) });
	return {
		...real,
		getDocument: (opts: unknown) => {
			const task = real.getDocument(opts);
			const promise = sleep(o.open ?? 0).then(() => task.promise).then(doc);
			// like pdf.js's own task: once destroyed, a rejected promise nobody awaits is not an error
			return { promise, destroy: () => (promise.catch(() => undefined), task.destroy()) };
		}
	};
}

/** Annotations on the sample PDF: boxes in user space (one with two boxes, two on one line), quotes (one not in the page), a muted one, one off the page. */
export const pdfAnnotations: PdfAnnotation[] = [
	{ id: 'fox', page: 1, target: { quote: 'quick brown fox' }, tone: 'info', label: 'A \u202Eslf\u202C fox' },
	{ id: 'heading', page: 1, target: { boxes: [{ x: 70, y: 714, width: 150, height: 22 }] }, tone: 'danger', label: 'Heading' },
	{ id: 'right', page: 1, target: { boxes: [{ x: 400, y: 714, width: 100, height: 22 }] }, tone: 'primary', label: 'Beside the heading' },
	{ id: 'split', page: 1, target: { boxes: [{ x: 70, y: 646, width: 200, height: 16 }, { x: 70, y: 632, width: 120, height: 16 }] }, tone: 'success' },
	{ id: 'footer', page: 1, target: { boxes: [{ x: 70, y: 56, width: 200, height: 16 }] }, tone: 'neutral', muted: true, label: 'Footer' },
	{ id: 'off', page: 1, target: { boxes: [{ x: 900, y: 900, width: 10, height: 10 }] } },
	{ id: 'clause', page: 2, target: { quote: 'termination clause' }, tone: 'warning', label: 'Clause' },
	{ id: 'gone', page: 2, target: { quote: 'no such words anywhere in it' } }
];

/** A finding of the review fixtures: a review item with fields of the host's own (kept and handed back by the panel). */
export type Finding = ReviewItem & { kind: string; excerpt?: string };

/**
 * Integrity findings on the sample PDF (EvalBot-style): a document-level one, two on page 1 (annotations `heading` and `fox`, the second
 * titled with a right-to-left override), an accepted one on page 2 (annotation `clause`), one on page 2 found by a quote (no annotation)
 * and a dismissed one on page 4 (page only). Open, in list order: js, f-heading, f-fox, f-half. f-clause has no tone (the default).
 */
export function reviewItems(): Finding[] {
	return [
		{ id: 'f-heading', page: 1, annotation: 'heading', title: 'Hidden text', description: 'White on white', status: 'open', tone: 'danger', kind: 'hidden', excerpt: 'Page one heading' },
		{ id: 'f-fox', page: 1, annotation: 'fox', title: 'Prompt ‮edirrevo‬ injection', status: 'open', tone: 'warning', kind: 'injection', excerpt: 'The quick ‮kcab‬ brown fox' },
		{ id: 'f-clause', page: 2, annotation: 'clause', title: 'Clause', status: 'accepted', kind: 'injection' },
		{ id: 'f-half', page: 2, target: { page: 2, quote: 'Second half of page two' }, title: 'Tiny text', status: 'open', tone: 'primary', kind: 'hidden' },
		{ id: 'f-crop', page: 4, title: 'Text outside the crop box', status: 'dismissed', tone: 'neutral', kind: 'hidden' },
		{ id: 'js', title: 'Active content: JavaScript action', description: 'Runs when the file opens', status: 'open', tone: 'danger', kind: 'active' }
	];
}

export const reviewFilters: ReviewFilter<Finding>[] = [
	{ id: 'open', label: 'Open', match: (f) => f.status === 'open' },
	{ id: 'accepted', label: 'Accepted', match: (f) => f.status === 'accepted' },
	{ id: 'dismissed', label: 'Dismissed', match: (f) => f.status === 'dismissed' },
	{ id: 'all', label: 'All', match: () => true }
];

export const reviewStatuses: ReviewStatuses = { open: { label: 'Open', tone: 'warning' }, accepted: { label: 'Accepted', tone: 'success' }, dismissed: { label: 'Dismissed' } };

/**
 * Accept (a confirmation with the excerpt and an optional note), Dismiss (no confirmation), Reopen (a required note, prefilled), Comment (no shortcut
 * or tone, an optional note; the status stays); all but Reopen also in bulk.
 */
export const reviewActions: ReviewAction<Finding>[] = [
	{
		id: 'accept', label: 'Accept', shortcut: 'a', tone: 'success', bulk: true, applies: (f) => f.status === 'open',
		confirm: (f) => ({ title: 'Send this text to the judges?', message: 'Accepted text is graded like the rest of the submission.', excerpt: f.excerpt, confirmLabel: 'Send to judges', note: true }),
		confirmBulk: (fs) => ({ title: `Accept ${fs.length} findings?`, tone: 'warning' })
	},
	{ id: 'dismiss', label: 'Dismiss', shortcut: 'd', tone: 'neutral', bulk: true, applies: (f) => f.status === 'open' },
	{ id: 'reopen', label: 'Reopen', shortcut: 'shift+r', tone: 'danger', applies: (f) => f.status !== 'open', confirm: () => ({ title: 'Reopen this finding?', note: { label: 'Reason', placeholder: 'Why reopen it?', required: true, value: 'Needs another look' } }) },
	{ id: 'comment', label: 'Comment', bulk: true, confirm: () => ({ title: 'Comment on this finding', note: { label: 'Comment' } }) }
];

/** The status an action leaves a finding in. */
export const reviewResult: Record<string, string | undefined> = { accept: 'accepted', dismiss: 'dismissed', reopen: 'open' };
