// #288: the theme helpers are inert on the server (no document), so server markup never depends on the theme.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { startCoverage, stopCoverage } from './coverage.mjs';
import { createServer } from 'vite';
import { readdirSync } from 'node:fs';

let vite, T, P;
before(async () => {
	await startCoverage();
	vite = await createServer({ root: process.cwd(), cacheDir: `node_modules/.vite/ssr-${new URL(import.meta.url).pathname.split("/").pop()}`, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
	T = await vite.ssrLoadModule('/src/lib/themes.ts');
	P = await vite.ssrLoadModule('/src/lib/prefs.ts');
});
after(async () => {
	await vite?.close();
	await stopCoverage();
});

describe('themes on the server', () => {
	test('setTrussTheme does nothing and trussTheme reads null without a document', () => {
		assert.equal(T.setTrussTheme('classic'), undefined);
		assert.equal(T.setTrussTheme(null), undefined);
		assert.equal(T.trussTheme(), null);
		// TRUSS_THEMES lists exactly the shipped stylesheets (src/lib/themes/<name>.css, not the -fonts entry points), classic first
		const shipped = readdirSync('src/lib/themes').filter((f) => f.endsWith('.css') && !f.endsWith('-fonts.css')).map((f) => f.slice(0, -4));
		assert.equal(T.TRUSS_THEMES[0], 'classic');
		assert.deepEqual([...T.TRUSS_THEMES].sort(), shipped.sort());
	});
	test('an explicit element still works (a detached node in a test, say)', () => {
		const attrs = new Map();
		const el = { setAttribute: (k, v) => attrs.set(k, v), removeAttribute: (k) => attrs.delete(k), closest: () => ({ getAttribute: (k) => attrs.get(k) }) };
		T.setTrussTheme('tactile', el);
		assert.equal(T.trussTheme(el), 'tactile');
		T.setTrussTheme('', el);
		assert.equal(T.trussTheme(el), null);
	});
	test('prefs: reading and applying are inert, and the init script carries the theme check', () => {
		assert.deepEqual(P.readPrefs(), {});
		assert.equal(P.applyPrefs({ trussTheme: 'tactile' }), undefined);
		assert.match(P.prefsInitScript(), /r\.dataset\.trussTheme=p\.trussTheme/);
	});
});
