// #251: the nonce of truss's generated <style> elements on the server: configureCsp (app-wide), setCspNonce (per request, through context),
// and the server-rendered markup carries no style attribute.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { startCoverage, stopCoverage } from './coverage.mjs';
import { createServer } from 'vite';

let vite, csp, render, Gen, Page, Ssr, Graph;
before(async () => {
	await startCoverage();
	vite = await createServer({ root: process.cwd(), cacheDir: `node_modules/.vite/ssr-${new URL(import.meta.url).pathname.split("/").pop()}`, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
	csp = await vite.ssrLoadModule('/src/lib/csp.ts');
	({ render } = await vite.ssrLoadModule('svelte/server'));
	Gen = (await vite.ssrLoadModule('/src/lib/components/GeneratedStyle.svelte')).default;
	Ssr = (await vite.ssrLoadModule('/src/lib/components/SsrStyle.svelte')).default;
	Graph = (await vite.ssrLoadModule('/packages/graph/src/lib/Graph.svelte')).default;
	Page = (await vite.ssrLoadModule('/src/routes/__csp/+page.svelte')).default;
});
after(async () => {
	await vite?.close();
	await stopCoverage();
});

describe('CSP nonce on the server', () => {
	test('the Monaco CSP wrappers do nothing on the server (#257)', async () => {
		const m = await vite.ssrLoadModule('/packages/code/src/lib/monaco-csp.ts');
		assert.equal(typeof m.installMonacoCsp('abc'), 'function');
		assert.equal(m.monacoCspInstalled(), false);
		m.uninstallMonacoCsp();
	});

	test('no nonce configured: a plain <style>', () => {
		csp.resetCsp();
		assert.match(render(Gen, { props: { css: 'a{b:c}' } }).body, /<style>a\{b:c\}<\/style>/);
	});

	test('configureCsp sets it app-wide; an empty value clears it', () => {
		csp.configureCsp({ nonce: 'abc123' });
		assert.match(render(Gen, { props: { css: 'a{b:c}' } }).body, /<style nonce="abc123">a\{b:c\}<\/style>/);
		csp.configureCsp({ nonce: '' });
		assert.doesNotMatch(render(Gen, { props: { css: 'a{b:c}' } }).body, /nonce/);
		csp.resetCsp();
	});

	test('GeneratedStyle writes css with & and < unescaped, and nothing in it can end the element (#394)', () => {
		csp.configureCsp({ nonce: 'a"b&c' });
		const css = '.x{&:hover{color:red}}@media (width < 600px){.x{color:blue}}';
		assert.ok(render(Gen, { props: { css } }).body.includes(`<style nonce="a&quot;b&amp;c">${css}</style>`));
		csp.resetCsp();
		assert.ok(render(Gen, { props: { css } }).body.includes(`<style>${css}</style>`));
		const evil = render(Gen, { props: { css: 'a{b:"</style><script>x()</script></STYLE >"}' } }).body;
		assert.equal(evil.match(/<\/style/gi).length, 1);
		assert.ok(evil.includes('a{b:"<\\/style><script>x()</script><\\/STYLE >"}</style>'));
	});

	test('the package index exports GeneratedStyle and cspNonce, which reads the per-request nonce (#394)', async () => {
		const index = await vite.ssrLoadModule('/src/lib/index.ts');
		assert.equal(index.GeneratedStyle, Gen);
		assert.equal(index.cspNonce, csp.cspNonce);
		const read = (nonce) => {
			let seen;
			const Child = (renderer) => renderer.component(() => { seen = index.cspNonce(); });
			// reading `body` is what runs the render
			void render((renderer) => renderer.component((r) => { if (nonce) index.setCspNonce(nonce); Child(r); })).body;
			return seen;
		};
		assert.equal(read('req-1'), 'req-1');
		assert.equal(read(), undefined);
	});

	test('SsrStyle emits one nonced rule per key and nothing when every value is empty', () => {
		csp.configureCsp({ nonce: 'n1' });
		const html = render(Ssr, { props: { uid: 'u1', rules: { '': { '--a': 1, '--b': null }, ' .x': 'width:2px', ' .y': { c: undefined } } } }).body;
		assert.match(html, /<style nonce="n1">\[data-sv="u1"\]\{--a:1\}\[data-sv="u1"\] \.x\{width:2px\}<\/style>/);
		assert.equal(render(Ssr, { props: { uid: 'u2', rules: { '': { a: null } } } }).body.includes('<style'), false);
		csp.resetCsp();
	});

	test('a companion package (truss-graph) takes the same app-wide nonce and lays its nodes out in nonced rules', () => {
		csp.configureCsp({ nonce: 'g1' });
		const html = render(Graph, { props: { interactive: false, nodes: [{ id: 'a', label: 'A', x: 0, y: 0, width: 100 }], edges: [] } }).body;
		assert.match(html, /<style nonce="g1">\[data-sv=/);
		assert.deepEqual(html.match(/<[a-z][^>]*\sstyle="/g) ?? [], []);
		csp.resetCsp();
	});

	test('truss-chart, truss-ol and truss-code take the app-wide nonce too', async () => {
		const comps = [
			[(await vite.ssrLoadModule('/packages/charts/src/lib/ColorScale.svelte')).default, { low: '0', high: '1' }],
			[(await vite.ssrLoadModule('/packages/map/src/lib/Map.svelte')).default, { height: 200 }],
			[(await vite.ssrLoadModule('/packages/code/src/lib/CodeBlock.svelte')).default, { code: 'a', lang: 'ts' }]
		];
		csp.configureCsp({ nonce: 'p1' });
		for (const [C, props] of comps) {
			const html = render(C, { props }).body;
			assert.match(html, /<style nonce="p1">\[data-sv=/);
			assert.deepEqual(html.match(/<[a-z][^>]*\sstyle="/g) ?? [], []);
		}
		csp.resetCsp();
	});

	test('truss-ol Map (#301): bare fills its container, controls and initialView render no style attribute and nothing view-dependent', async () => {
		const Map = (await vite.ssrLoadModule('/packages/map/src/lib/Map.svelte')).default;
		csp.configureCsp({ nonce: 'm1' });
		const bare = render(Map, { props: { variant: 'bare', initialView: { center: [10, 20], zoom: 6 }, controls: { fit: false } } }).body;
		assert.match(bare, /class="trm [^"]*\bbare\b[^"]*"/);
		assert.match(bare, /<style nonce="m1">\[data-sv="[^"]+"\]\{height:100%\}<\/style>/);
		assert.match(bare, /aria-label="Zoom in"/);
		assert.doesNotMatch(bare, /Fit to data/);
		const framed = render(Map, { props: { height: 'calc(100dvh - 56px)', controls: { zoom: false, fit: false } } }).body;
		assert.match(framed, /\{height:calc\(100dvh - 56px\)\}/);
		assert.doesNotMatch(framed, /class="trm [^"]*\bbare\b[^"]*"|class="controls/);
		for (const html of [bare, framed]) assert.deepEqual(html.match(/<[a-z][^>]*\sstyle="/g) ?? [], []);
		csp.resetCsp();
	});

	test('truss-ol Map (#303): the locate control, drawMode and oncontextmenu render on the server without a style attribute, a popup or a notice', async () => {
		const Map = (await vite.ssrLoadModule('/packages/map/src/lib/Map.svelte')).default;
		const html = render(Map, { props: { controls: { locate: { follow: true } }, drawMode: 'Polygon', editLayer: 'places', oncontextmenu: () => {}, onlocate: () => {} } }).body;
		assert.match(html, /aria-label="Show my location"[^>]*aria-pressed="false"|aria-pressed="false"[^>]*aria-label="Show my location"/);
		assert.match(html, /class="trm [^"]*\bdrawing\b[^"]*"/);
		assert.doesNotMatch(html, /class="card app|class="notice/);
		assert.deepEqual(html.match(/<[a-z][^>]*\sstyle="/g) ?? [], []);
		const locate = await vite.ssrLoadModule('/packages/map/src/lib/locate.ts');
		let code;
		locate.watchLocation(locate.locateOptions(true), () => {}, (c) => (code = c))();
		assert.equal(code, 'unsupported'); // no navigator on the server
		assert.equal(locate.locateOptions(false), undefined);
	});

	test('truss-ol Map (#430): every scaleUnits renders on the server like the default, with no style attribute and no OpenLayers control', async () => {
		const Map = (await vite.ssrLoadModule('/packages/map/src/lib/Map.svelte')).default;
		const base = render(Map, { props: { height: 200 } }).body;
		for (const scaleUnits of ['metric', 'imperial', 'us', 'nautical', false]) {
			const html = render(Map, { props: { height: 200, scaleUnits } }).body;
			assert.equal(html.replace(/data-sv="[^"]+"/g, ''), base.replace(/data-sv="[^"]+"/g, ''), String(scaleUnits));
			assert.doesNotMatch(html, /ol-scale-line/); // the control is built in the browser, once OpenLayers has loaded
			assert.deepEqual(html.match(/<[a-z][^>]*\sstyle="/g) ?? [], []);
		}
	});

	test('setCspNonce is per request: two renders do not leak into each other, and no style attribute is server-rendered', () => {
		const a = render(Page, { props: { data: { nonce: 'req-a' } } }).body;
		const b = render(Page, { props: { data: { nonce: 'req-b' } } }).body;
		assert.match(a, /<style nonce="req-a">/);
		assert.match(b, /<style nonce="req-b">/);
		assert.doesNotMatch(a, /req-b/);
		assert.doesNotMatch(b, /req-a/);
		for (const html of [a, b]) {
			assert.deepEqual(html.match(/<[a-z][^>]*\sstyle="/g) ?? [], []);
			assert.doesNotMatch(html.replace(/<style nonce="[^"]+">[\s\S]*?<\/style>/g, ''), /<style/);
		}
	});
});
