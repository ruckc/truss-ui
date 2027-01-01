// #391: in a consuming app `vite dev` pre-bundles these packages with Vite's dependency optimizer, which runs without the plugins behind
// `?url`, `?worker` and `import.meta.glob` (inside this repository they are linked, so it never happens here). The loaders of truss-pdf and
// truss-code (and truss-network's layout worker, #447) must survive that and still reach their workers, and must keep working in a build.
// Stub peers keep it fast.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
// TS 7 ships no classic compiler API; this is the TS team's compatibility package
import ts from '@typescript/typescript6';
import { build, createServer, optimizeDeps, resolveConfig } from 'vite';

let root;
const put = (file, content) => {
	mkdirSync(dirname(join(root, file)), { recursive: true });
	writeFileSync(join(root, file), content);
};
const compiled = (file) => ts.transpileModule(readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext } }).outputText;
const config = () => ({ root, configFile: false, logLevel: 'silent', optimizeDeps: { include: ['lib-pdf', 'lib-code', 'lib-network'], noDiscovery: true } });

before(() => {
	root = realpathSync(mkdtempSync(join(tmpdir(), 'truss-391-')));
	put('package.json', '{"name":"app","type":"module"}');
	put('index.html', '<script type="module" src="/main.js"></script>');
	put('main.js', "import { loadPdfJs, openPdf } from 'lib-pdf'; import { monacoLoader } from 'lib-code'; import { LayoutRunner } from 'lib-network'; window.go = [loadPdfJs, openPdf, monacoLoader, LayoutRunner];");
	const pkg = (name, main, files) => {
		put(`node_modules/${name}/package.json`, JSON.stringify({ name, version: '1.0.0', type: 'module', main }));
		for (const [f, c] of Object.entries(files)) put(`node_modules/${name}/${f}`, c);
	};
	pkg('lib-pdf', 'pdfjs.js', { 'pdfjs.js': compiled('packages/pdf/src/lib/pdfjs.ts'), 'assets.js': readFileSync('packages/pdf/src/lib/assets.js', 'utf8') });
	pkg('lib-code', 'monaco-default.js', Object.fromEntries(['monaco-default', 'monaco', 'lang'].map((f) => [`${f}.js`, compiled(`packages/code/src/lib/${f}.ts`)])));
	// the network package as svelte-package ships it: compiled modules, the worker a plain script next to them
	pkg('lib-network', 'layout-client.js', { ...Object.fromEntries(['layout-client', 'layout', 'geometry', 'time'].map((f) => [`${f}.js`, compiled(`packages/network/src/lib/${f}.ts`)])), 'layout-worker.js': readFileSync('packages/network/src/lib/layout-worker.js', 'utf8') });
	for (const f of ['csp', 'monaco-csp', 'theme']) put(`node_modules/lib-code/${f}.js`, 'export const ambientNonce = 0, installMonacoCsp = 0, readTheme = 0, monacoTheme = 0;');
	pkg('pdfjs-dist', 'pdf.js', { 'pdf.js': 'export const GlobalWorkerOptions = {}, getDocument = () => 0;', 'build/pdf.worker.min.mjs': 'self.pdfWorker = 1;', 'cmaps/a.bcmap': 'a', 'standard_fonts/b.pfb': 'b', 'wasm/c.wasm': 'c' });
	const workers = ['language/json/json', 'language/css/css', 'language/html/html', 'language/typescript/ts', 'editor/editor'];
	pkg('monaco-editor', 'main.js', { 'main.js': 'export const editor = {};', 'languages/definitions/sql/sql.js': 'export const conf = {}, language = { keywords: [] };', ...Object.fromEntries(workers.map((w) => [`${w}.worker.js`, `self.monacoWorker = '${w}';`])) });
});
after(() => rmSync(root, { recursive: true, force: true }));

describe('truss-pdf and truss-code in a consuming app (#391)', () => {
	test('vite dev pre-bundles them and serves the workers and data files', async () => {
		const resolved = await resolveConfig(config(), 'serve');
		const meta = await optimizeDeps(resolved, true);
		const out = ['lib-pdf', 'lib-code', 'lib-network'].map((d) => readFileSync(meta.optimized[d].file, 'utf8')).join('\n');
		assert.ok(!out.includes('import.meta.glob('), 'the glob would reach the browser untransformed');
		const imports = [...out.matchAll(/import\("([^"]+external=[^"]+)"\)/g)].map((m) => m[1]);
		assert.equal(imports.length, 8, imports.join('\n')); // the pdf.js worker, the data files, five Monaco workers, the layout worker
		const server = await createServer({ ...config(), server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom' });
		try {
			for (const id of imports) {
				const { code } = await server.transformRequest(id);
				if (id.includes('assets.js')) assert.match(code, /a\.bcmap[^]*b\.pfb[^]*c\.wasm/);
				else if (id.includes('pdf.worker')) assert.match(code, /export default "[^"]*pdf\.worker\.min\.mjs/);
				else assert.match(code, /new Worker\(/);
			}
		} finally {
			await server.close();
		}
	});

	test('vite build still emits the workers and data files', async () => {
		await build({ ...config(), build: { outDir: 'out', assetsInlineLimit: 0 } });
		const files = readdirSync(join(root, 'out/assets'));
		for (const f of [/^pdf\.worker\.min-.*\.mjs$/, /\.bcmap$/, /\.pfb$/, /\.wasm$/, /^json\.worker-/, /^ts\.worker-/, /^editor\.worker-/, /^layout-worker-/]) assert.ok(files.some((n) => f.test(n)), `${f} in ${files.join(', ')}`);
		const js = files.filter((n) => n.endsWith('.js')).map((n) => readFileSync(join(root, 'out/assets', n), 'utf8')).join('\n');
		assert.ok(!js.includes('import.meta.glob('));
		assert.match(js, /new Worker\(/);
		// the layout worker is its own script with the layout code bundled in: no blob: URL, no eval (CSP: worker-src 'self')
		const worker = readFileSync(join(root, 'out/assets', files.find((n) => /^layout-worker-/.test(n))), 'utf8');
		assert.match(worker, /onmessage/);
		assert.match(worker, /themeline/);
		assert.doesNotMatch(js + worker, /blob:|\beval\(|new Function\(/);
	});
});
