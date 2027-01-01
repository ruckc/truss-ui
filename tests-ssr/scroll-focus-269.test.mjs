// #269: a scroll container's tab stop is added in the browser after it is measured, so server markup carries none (and no hydration mismatch), but the heading id the body is named by is there.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { startCoverage, stopCoverage } from './coverage.mjs';
import { createServer } from 'vite';

let vite, render, Harness;
before(async () => {
	await startCoverage();
	vite = await createServer({ root: process.cwd(), cacheDir: `node_modules/.vite/ssr-${new URL(import.meta.url).pathname.split("/").pop()}`, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
	({ render } = await vite.ssrLoadModule('svelte/server'));
	Harness = (await vite.ssrLoadModule('/src/harness/PageNavHarness.svelte')).default;
});
after(async () => {
	await vite?.close();
	await stopCoverage();
});

describe('Page body on the server', () => {
	test('no tabindex, role or name on the body; the heading has the id the client will point at', () => {
		const b = render(Harness, { props: { kind: 'Page', mode: false } }).body;
		const body = b.match(/<div[^>]*class="body[^"]*"[^>]*>/)?.[0] ?? '';
		assert.ok(body, 'the body renders');
		assert.doesNotMatch(body, /tabindex|role=|aria-label/);
		assert.doesNotMatch(b, /\sstyle=/);
		assert.match(b, /<h1[^>]*\sid="[^"]+-title"/);
	});
});
