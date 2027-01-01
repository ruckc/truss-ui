// #188: the viewport helper is inert on the server (no window, no document).
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { startCoverage, stopCoverage } from './coverage.mjs';
import { createServer } from 'vite';

let vite, V, E;
before(async () => {
	await startCoverage();
	vite = await createServer({ root: process.cwd(), cacheDir: `node_modules/.vite/ssr-${new URL(import.meta.url).pathname.split("/").pop()}`, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
	V = await vite.ssrLoadModule('/src/lib/viewport.ts');
	E = await vite.ssrLoadModule('/src/lib/env.ts');
});
after(async () => {
	await vite?.close();
	await stopCoverage();
});

describe('viewport on the server', () => {
	test('there is no visual viewport, and acquiring and releasing do nothing', () => {
		assert.equal(E.getVisualViewport(), null);
		const release = V.acquireViewport();
		release();
		release();
	});
});
