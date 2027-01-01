// Prerendered Toaster: both live regions are in the server markup, empty, so they are registered before the first toast (#271).
//   node --test tests-ssr/toaster-live.test.mjs
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { startCoverage, stopCoverage } from './coverage.mjs';

let vite, render, K;

before(async () => {
	await startCoverage();
	vite = await createServer({ root: process.cwd(), cacheDir: `node_modules/.vite/ssr-${new URL(import.meta.url).pathname.split("/").pop()}`, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
	({ render } = await vite.ssrLoadModule('svelte/server'));
	K = await vite.ssrLoadModule('/src/lib/index.ts');
});
after(async () => {
	await vite?.close();
	await stopCoverage();
});

describe('Toaster on the server', () => {
	test('a polite and an assertive live region render empty, without inline style', () => {
		K.toasts.push('Queued before render', { timeout: 0 });
		const html = render(K.Toaster, { props: {} }).body;
		assert.match(html, /<div[^>]*aria-live="polite"[^>]*data-toast-live="polite"[^>]*><\/div>/);
		assert.match(html, /<div[^>]*aria-live="assertive"[^>]*data-toast-live="assertive"[^>]*><\/div>/);
		assert.doesNotMatch(html, /style=/);
		assert.doesNotMatch(html, /class="toast[^"]*"[^>]*role=/); // the visible toast itself is not a live region
		for (const t of [...K.toasts.items]) K.toasts.dismiss(t.id);
	});
});
