// Lazy pdf.js (pdfjs-dist) loading with hardened defaults. Browser-only: nothing here runs until a viewer opens a document, and pdf.js,
// its worker and its data files are dynamic imports, so they stay out of the server render and out of the main bundle.
//
// Why `external=.marko`: a consuming app's `vite dev` pre-bundles this package with Vite's dependency optimizer, which runs without the plugins
// behind `?url` and `import.meta.glob`. It leaves an import alone when the specifier ends like a file that needs a plugin, and the dev
// server then serves that module through every plugin. Nothing else reads the parameter: `.marko` is on the optimizer's list but, unlike
// `.txt`, `.wasm` or `.vue`, means nothing to a build or to the scanner. See #391.
//
// Relies on `externalTypes` in Vite's optimizer plugin (`vite:dep-pre-bundle`), which matches `.marko` at the end of the id, query included.
// Tested with Vite 8.4.0 (dev and build). If a Vite upgrade drops it, `tests-ssr/optimize-deps-391.test.mjs` fails.
import type { PDFDocumentLoadingTask } from 'pdfjs-dist';
import type { PdfSource } from './types.js';

export type PdfJs = typeof import('pdfjs-dist');

/** Where pdf.js finds its worker and data files. Every field is optional; see `configurePdf`. */
export interface PdfConfig {
	/** URL of `pdf.worker.min.mjs`. Default: the file from `pdfjs-dist`, emitted by Vite (`?url`). */
	workerSrc?: string;
	/** Base URL (trailing slash) of the CMap files (`pdfjs-dist/cmaps/`), for non-embedded CJK fonts. */
	cMapUrl?: string;
	/** Base URL (trailing slash) of the standard font files (`pdfjs-dist/standard_fonts/`), for non-embedded base-14 fonts. */
	standardFontDataUrl?: string;
	/** Base URL (trailing slash) of the wasm decoders (`pdfjs-dist/wasm/`). */
	wasmUrl?: string;
	/** pdf.js console logging (`VerbosityLevel`): default 0, errors only (a malformed file would otherwise log a warning per broken object). */
	verbosity?: number;
	/** Load pdf.js yourself (another build, e.g. `pdfjs-dist/legacy/build/pdf.mjs`, or a wrapped module). Default: `import('pdfjs-dist')`. */
	loader?: () => Promise<PdfJs>;
}

let config: PdfConfig = {};
let loading: Promise<PdfJs> | null = null;

/**
 * Sets where pdf.js and its files come from, for every viewer (call it once at startup; it applies to documents opened afterwards).
 * Fields you pass replace the current ones and `undefined` clears one. With no data URLs set, the CMaps, standard fonts and wasm decoders
 * are bundled by Vite (`import.meta.glob` over `/node_modules/pdfjs-dist/`) and fetched on demand; outside Vite, or to serve them yourself,
 * copy those folders and pass their URLs here.
 */
export function configurePdf(next: PdfConfig): void {
	config = { ...config, ...next };
	loading = null;
}

/** Loads pdf.js once (a failed load is retried on the next call) and points it at its worker. */
export function loadPdfJs(): Promise<PdfJs> {
	loading ??= (async () => {
		const pdfjs = await (config.loader ?? (() => import('pdfjs-dist')))();
		const opts = pdfjs.GlobalWorkerOptions;
		if (config.workerSrc) opts.workerSrc = config.workerSrc;
		else if (!opts.workerSrc && !opts.workerPort) opts.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url&external=.marko')).default;
		return pdfjs;
	})().catch((e: unknown) => {
		loading = null;
		throw e;
	});
	return loading;
}

/**
 * The hardened options every document is opened with, after anything else, so nothing overrides them:
 * - `isEvalSupported: false`: no `eval`-compiled font or function code (pdf.js 6 dropped that path; kept so a downgrade stays safe);
 * - `enableXfa: false`: XFA forms are not rendered.
 * Document JavaScript never runs: it needs a scripting manager, which this package never creates, and the PDF's own annotation layer
 * (form fields, link actions) is not rendered either; links are drawn by the viewer itself (see `PdfViewer`'s `onlink`).
 */
export const SAFE_PDF_OPTIONS = { isEvalSupported: false, enableXfa: false } as const;

/** The data-file options: the configured URLs, else the files bundled by Vite (none when the glob found nothing). */
async function dataOptions(): Promise<Record<string, unknown>> {
	const { cMapUrl, standardFontDataUrl, wasmUrl } = config;
	if (cMapUrl || standardFontDataUrl || wasmUrl) return { cMapUrl, standardFontDataUrl, wasmUrl };
	return (await import('./assets.js?external=.marko')).bundledDataOptions();
}

/** Starts loading a document (await `.promise`; `.destroy()` releases it). Bytes are copied, since pdf.js transfers them to its worker. */
export async function openPdf(src: PdfSource): Promise<PDFDocumentLoadingTask> {
	const pdfjs = await loadPdfJs();
	const source = src instanceof ArrayBuffer ? { data: new Uint8Array(src.slice(0)) } : src instanceof Uint8Array ? { data: src.slice() } : { url: String(src) };
	return pdfjs.getDocument({ ...source, verbosity: config.verbosity ?? 0, ...(await dataOptions()), ...SAFE_PDF_OPTIONS } as Parameters<PdfJs['getDocument']>[0]);
}
