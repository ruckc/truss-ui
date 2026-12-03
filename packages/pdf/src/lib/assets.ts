// The pdf.js data files (CMaps, standard fonts, wasm decoders) as Vite assets, and a pdf.js BinaryDataFactory that serves them by file
// name. Only imported together with pdf.js, when no data URLs were configured. Each file is its own hashed asset (never inlined as a
// data: URL, so `connect-src` needs nothing beyond 'self'), fetched only when a document needs it.

// Left out: the licences (not data); QuickJS, pdf.js's document-scripting sandbox, which this package never runs; and the JavaScript fallbacks
// of the wasm decoders, which pdf.js loads with import() from the worker by URL, so they only work with a real `wasmUrl` (configurePdf).
const files: Record<string, string> = import.meta.glob<string>(['/node_modules/pdfjs-dist/cmaps/*.bcmap', '/node_modules/pdfjs-dist/standard_fonts/*', '/node_modules/pdfjs-dist/wasm/*', '!**/LICENSE*', '!**/quickjs*', '!**/*_nowasm_fallback.js'], {
	query: '?url&no-inline',
	import: 'default',
	eager: true
});

const DIRS: Record<string, string> = { cMapUrl: 'cmaps', standardFontDataUrl: 'standard_fonts', wasmUrl: 'wasm' };

/** pdf.js asks the factory (main thread) for a file by kind and name; it answers with the bundled asset. */
export class BundledDataFactory {
	async fetch({ kind, filename }: { kind: string; filename: string }): Promise<Uint8Array> {
		const url = files[`/node_modules/pdfjs-dist/${DIRS[kind]}/${filename}`];
		if (!url) throw new Error(`truss-pdf: no bundled ${kind} file ${filename}`);
		const res = await fetch(url);
		if (!res.ok) throw new Error(`truss-pdf: ${kind} file ${filename} failed (${res.status})`);
		return new Uint8Array(await res.arrayBuffer());
	}
}

/** getDocument options that route the data files through the factory: the base URLs are placeholders that only name the kind. */
export function bundledDataOptions(found = Object.keys(files).length > 0): Record<string, unknown> {
	if (!found) return {};
	return { cMapUrl: 'truss-pdf/cmaps/', standardFontDataUrl: 'truss-pdf/standard_fonts/', wasmUrl: 'truss-pdf/wasm/', BinaryDataFactory: BundledDataFactory, useWorkerFetch: false };
}
