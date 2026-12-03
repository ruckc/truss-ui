// #345: @ruckc/truss-pdf on the server. The viewer renders its frame (toolbar, page area) without crashing, and pdf.js, its worker and its
// data files are never loaded: they are dynamic imports reached only from effects, which do not run on the server.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { startCoverage, stopCoverage } from './coverage.mjs';
import { createServer } from 'vite';

let vite, render, PdfViewer, PdfDialog, fixtures, FR;
before(async () => {
	await startCoverage();
	vite = await createServer({ root: process.cwd(), server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
	({ render } = await vite.ssrLoadModule('svelte/server'));
	({ PdfViewer, PdfDialog } = await vite.ssrLoadModule('/packages/pdf/src/lib/index.ts'));
	fixtures = await vite.ssrLoadModule('/src/harness/pdf-fixtures.ts');
	({ FR } = await vite.ssrLoadModule('/src/harness/french.ts'));
});
after(async () => {
	await vite?.close();
	await stopCoverage();
});

// a dynamic import's target is resolved into the module graph when its importer is transformed; it is loaded only if it was transformed (and run)
const loadedPdfJs = () => [...vite.moduleGraph.idToModuleMap].filter(([id, m]) => (id.includes('pdfjs-dist') || /packages\/pdf\/src\/lib\/assets\.ts/.test(id)) && (m.ssrModule || m.ssrTransformResult)).map(([id]) => id);

describe('PdfViewer on the server', () => {
	test('renders the toolbar and an empty, named page area for bytes, a URL or nothing, with no style attribute', () => {
		for (const src of [fixtures.samplePdf(), '/files/report.pdf', new URL('https://example.com/a.pdf'), undefined]) {
			const html = render(PdfViewer, { props: { src, title: 'report‮gnp.pdf', annotations: [{ id: 'a', page: 1, target: { quote: 'x' } }], oncreate: () => {} } }).body;
			assert.match(html, /role="group" aria-label="Document controls"/);
			assert.match(html, /disabled="" aria-label="Previous page"/);
			assert.match(html, /role="region" aria-label="⁨report‮gnp\.pdf⁩"/);
			assert.match(html, /aria-label="Draw a box to annotate"/);
			assert.doesNotMatch(html, /\sstyle=/);
			assert.doesNotMatch(html, /<canvas|textLayer/);
		}
		assert.deepEqual(loadedPdfJs(), [], 'no pdf.js module was loaded on the server');
	});

	test('without the toolbar, with labels, a height and actions', () => {
		const html = render(PdfViewer, { props: { src: fixtures.samplePdf(), toolbar: false, height: 300, labels: FR.PdfViewer } }).body;
		assert.doesNotMatch(html, /Document controls|Commandes du document/);
		assert.match(html, /aria-label="⁨Document⁩"/);
		assert.doesNotMatch(html, /\sstyle=/);
	});

	test('the dialog renders closed and open', () => {
		assert.doesNotThrow(() => render(PdfDialog, { props: { title: 'a.pdf', src: fixtures.samplePdf() } }));
		const open = render(PdfDialog, { props: { title: 'a.pdf', src: fixtures.samplePdf(), open: true } }).body;
		assert.match(open, /⁨a\.pdf⁩/);
		assert.deepEqual(loadedPdfJs(), []);
	});

	test('the pure helpers work without a DOM', async () => {
		const q = await vite.ssrLoadModule('/packages/pdf/src/lib/quote-match.ts');
		assert.equal(q.findQuote(['Hello wörld'], 'hello world').exact, true);
		const p = await vite.ssrLoadModule('/packages/pdf/src/lib/pages.ts');
		assert.equal(p.onPage({ l: 0.1, t: 0.1, w: 0.2, h: 0.2 }), 'in');
		assert.deepEqual(loadedPdfJs(), []);
		// the check above does see a module that was loaded
		const pages = [...vite.moduleGraph.idToModuleMap].find(([id]) => id.endsWith('packages/pdf/src/lib/pages.ts'))[1];
		assert.ok(pages.ssrModule || pages.ssrTransformResult);
	});
});
