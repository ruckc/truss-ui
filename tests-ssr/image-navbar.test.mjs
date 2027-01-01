// Prerendered markup of Image and Navbar: nothing hidden before hydration, and the collapsing Navbar ships both of its forms.
//   node --test tests-ssr/image-navbar.test.mjs
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { startCoverage, stopCoverage } from './coverage.mjs';

let vite, render, K, createRawSnippet;
const snip = (s) => createRawSnippet(() => ({ render: () => s }));

before(async () => {
	await startCoverage();
	vite = await createServer({ root: process.cwd(), cacheDir: `node_modules/.vite/ssr-${new URL(import.meta.url).pathname.split("/").pop()}`, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
	({ render } = await vite.ssrLoadModule('svelte/server'));
	({ createRawSnippet } = await vite.ssrLoadModule('svelte'));
	K = await vite.ssrLoadModule('/src/lib/index.ts');
});
after(async () => {
	await vite?.close();
	await stopCoverage();
});

const body = (C, props) => render(C, { props }).body;

describe('Image on the server', () => {
	test('the built-in img is visible: no placeholder, no hidden state', () => {
		const html = body(K.Image, { src: '/a.png', alt: 'A', placeholder: snip('<i class="mine">wait</i>') });
		assert.match(html, /<img[^>]*src="\/a\.png"/);
		assert.match(html, /data-state="idle"/);
		assert.doesNotMatch(html, /data-state="(loading|error)"/);
		assert.doesNotMatch(html, /class="ph"|mine|skeleton/i);
		assert.doesNotMatch(html, /opacity|hidden/i);
	});

	test('a custom picture child is rendered as given, visible, with fit and position', () => {
		const html = body(K.Image, { fit: 'contain', position: 'top', children: snip('<picture><source srcset="/a.avif" type="image/avif"><img src="/a.png" alt="A"></picture>') });
		assert.match(html, /<picture><source srcset="\/a\.avif" type="image\/avif"><img src="\/a\.png" alt="A"><\/picture>/);
		assert.match(html, /data-fit="contain"/);
		assert.match(html, /--im-pos:\s*top/);
		assert.doesNotMatch(html, /class="ph"|data-state="(loading|error)"|opacity/);
	});
});

describe('Navbar on the server', () => {
	const mk = () => snip('<nav aria-label="Site"><a href="/a">Alpha</a></nav>');

	test('with collapseBelow both the menu button and the links are rendered, with the media rule', () => {
		const html = body(K.Navbar, { menu: mk(), collapseBelow: 700 });
		assert.match(html, /aria-label="Menu"/);
		assert.match(html, /<div class="tr-nb-xm[^"]*"><nav aria-label="Site">/);
		assert.match(html, /<style>[^<]*@media \(max-width:700px\)\{[^}]*\.tr-nb-mb\{display:inline-flex\}[^}]*\.tr-nb-xm\{display:none\}\}<\/style>/);
		assert.match(html, /\.tr-nb-mb\{display:none\}/);
		assert.match(html, /<header[^>]* data-nb="/);
		assert.doesNotMatch(html, /<dialog/);
	});

	test('a CSS length is used as given and cannot break out of the rule', () => {
		const html = body(K.Navbar, { menu: mk(), collapseBelow: '48rem}body{display:none' });
		assert.match(html, /@media \(max-width:48rembodydisplaynone\)/);
		assert.match(body(K.Navbar, { menu: mk(), collapseBelow: '48rem' }), /@media \(max-width:48rem\)/);
	});

	test('the rule is keyed to the instance and the links follow menuAlign', () => {
		const html = body(K.Navbar, { menu: mk(), collapseBelow: 700, menuAlign: 'end' });
		const id = /<header[^>]* data-nb="([^"]+)"/.exec(html)[1];
		assert.ok(html.includes(`header[data-nb="${id}"] .tr-nb-mb`));
		assert.match(html, /class="e[^"]*">(<!--[^>]*-->)*<div class="tr-nb-xm/);
	});

	test('without collapseBelow there is no button, no wrapper and no style', () => {
		const html = body(K.Navbar, { menu: mk() });
		assert.doesNotMatch(html, /aria-label="Menu"|class="tr-nb-xm|<style|data-nb/);
		assert.match(html, /<nav aria-label="Site">/);
	});

	test('collapseBelow without a menu renders nothing extra', () => {
		const html = body(K.Navbar, { collapseBelow: 700 });
		assert.doesNotMatch(html, /aria-label="Menu"|<style/);
	});
});
