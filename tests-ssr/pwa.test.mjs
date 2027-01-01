// createPwa on the server: creating it is safe, `start()` is a no-op that returns a stop function, and the flags keep their defaults.
//   node --test tests-ssr/pwa.test.mjs
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { startCoverage, stopCoverage } from './coverage.mjs';

let vite, K;

before(async () => {
	await startCoverage();
	vite = await createServer({ root: process.cwd(), cacheDir: `node_modules/.vite/ssr-${new URL(import.meta.url).pathname.split("/").pop()}`, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
	K = await vite.ssrLoadModule('/src/lib/index.ts');
});
after(async () => {
	await vite?.close();
	await stopCoverage();
});

describe('createPwa on the server', () => {
	test('start() does nothing and the defaults hold', async () => {
		const pwa = K.createPwa();
		const stop = pwa.start();
		assert.equal(typeof stop, 'function');
		stop();
		assert.deepEqual([pwa.online, pwa.canInstall, pwa.installed, pwa.updateReady], [true, false, false, false]);
		assert.equal(await pwa.install(), null);
	});

	test('watch() without navigator or document still reports a waiting worker; notifyUpdate calls onupdate', () => {
		const calls = [];
		const reg = { waiting: { postMessage: (m) => calls.push(m) }, active: {}, installing: null, update: async () => {}, addEventListener() {}, removeEventListener() {} };
		const pwa = K.createPwa({ onupdate: (apply) => { calls.push('onupdate'); apply(); }, checkEvery: 0 });
		// the server has no document: give watch() a stand-in for its visibility listener
		globalThis.document = { addEventListener() {}, removeEventListener() {} };
		try {
			pwa.watch(reg)();
		} finally {
			delete globalThis.document;
		}
		assert.deepEqual(calls, ['onupdate', { type: 'skip-waiting' }]);
		assert.equal(pwa.updateReady, true);
	});
});
