// #447: @ruckc/truss-network on the server. The chart renders its screen-reader list, help text and a sized placeholder without crashing;
// the canvas (and everything that measures or draws) mounts on the client only. No style attribute anywhere (CSP).
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { startCoverage, stopCoverage } from './coverage.mjs';
import { createServer } from 'vite';

let vite, render, Network, applyOps, timeScale, fx, FR;
before(async () => {
	await startCoverage();
	vite = await createServer({ root: process.cwd(), server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
	({ render } = await vite.ssrLoadModule('svelte/server'));
	({ Network, applyOps, timeScale } = await vite.ssrLoadModule('/packages/network/src/lib/index.ts'));
	fx = await vite.ssrLoadModule('/src/harness/network-fixtures.ts');
	({ FR } = await vite.ssrLoadModule('/src/harness/french.ts'));
});
after(async () => {
	await vite?.close();
	await stopCoverage();
});

// the hydration markers split text runs
const body = (out) => out.body.replace(/<!--[^>]*-->/g, '');

describe('Network on the server', () => {
	test('renders the list, the help and the live region, but no canvas and no style attribute', () => {
		const { entities, links } = fx.kinds();
		const html = body(render(Network, { props: { label: 'Case chart', entities, links, selection: ['p1', 'k1'], peers: fx.peers, emphasis: { hidden: ['t3'] } } }));
		assert.match(html, /role="application"/);
		assert.match(html, /aria-roledescription="network chart"/);
		assert.match(html, /aria-label="Case chart"/);
		assert.match(html, /<ul class="sr-only[^"]*" aria-label="Items in the chart">/);
		assert.match(html, /Ada Brook, selected/);
		assert.match(html, /selected by Grace/);
		assert.match(html, /Ada Brook to Northwind crew/);
		assert.match(html, /Arrow keys move between items/);
		assert.match(html, /aria-live="polite"/);
		assert.doesNotMatch(html, /dangling/, 'a dangling link is not listed');
		assert.doesNotMatch(html, /End aligned/, 'a hidden entity is not listed');
		assert.doesNotMatch(html, /<canvas/);
		assert.doesNotMatch(html, /\sstyle=/);
	});

	test('with French labels, an empty chart, and nullish items in the arrays', () => {
		const html = body(render(Network, { props: { label: 'Réseau', entities: [null, { id: 'x', kind: 'box', x: 0, y: 0 }], links: [undefined], labels: FR.Network } }));
		assert.match(html, /aria-roledescription="réseau"/);
		assert.match(html, /Élément sans nom/);
		assert.doesNotThrow(() => render(Network, { props: { label: 'Empty' } }));
	});

	test('applyOps works without a DOM', () => {
		const next = applyOps({ entities: [{ id: 'a', kind: 'box', x: 0, y: 0 }], links: [] }, [{ op: 'move', id: 'a', x: 5, y: 6 }]);
		assert.deepEqual(next.entities[0], { id: 'a', kind: 'box', x: 5, y: 6 });
	});

	test('#461: timeScale() works without a DOM (labels measured by an estimate), in a given zone', () => {
		const day = 86_400_000;
		const t0 = Date.UTC(2026, 2, 1, 5);
		const entities = [{ id: 'e', kind: 'event', x: 0, y: 0, start: t0 }, { id: 'f', kind: 'event', x: 0, y: 0, start: t0 + 10 * day }];
		const s = timeScale({ mode: 'proportional' }, { entities }, { timeZone: 'America/New_York' });
		assert.equal(s.origin, t0);
		assert.equal(s.x(t0 + 5 * day), 1000);
		assert.equal(s.t(1000), t0 + 5 * day);
		const ticks = s.ticks(0, 2000, 1);
		assert.ok(ticks.length > 2);
		// 11px at 0.6em a character
		assert.ok(ticks.every((k) => k.width === k.label.length * 11 * 0.6));
		assert.ok(ticks.every((k, i) => i === 0 || k.t > ticks[i - 1].t));
	});
});

describe('the @ruckc/truss-network package', () => {
	test('packs like its siblings (prepack builds dist, README, sideEffects) and ships outside npm for now', async () => {
		const { readFileSync, existsSync } = await import('node:fs');
		const pkg = JSON.parse(readFileSync('packages/network/package.json', 'utf8'));
		const pdf = JSON.parse(readFileSync('packages/pdf/package.json', 'utf8'));
		assert.equal(pkg.scripts.prepack, 'npm run package');
		assert.deepEqual(pkg.sideEffects, pdf.sideEffects);
		assert.deepEqual(pkg.files, ['dist', 'README.md']);
		assert.ok(existsSync('packages/network/README.md'));
		assert.equal(pkg.version, JSON.parse(readFileSync('package.json', 'utf8')).version, 'the version moves in lockstep');
		const release = readFileSync('.releaserc.json', 'utf8');
		assert.doesNotMatch(release, /packages\/network/, 'not published to npm');
		assert.match(release, /--workspace packages\/pdf/);
		assert.match(readFileSync('scripts/set-version.mjs', 'utf8'), /'packages\/network'/);
	});
});

describe('the layout worker in the built package (#447 P2)', () => {
	test('svelte-package ships the worker as a plain script next to its loader, imported through Vite `?worker` (no blob:, no eval)', async () => {
		const { execFileSync } = await import('node:child_process');
		const { readFileSync, rmSync, existsSync } = await import('node:fs');
		const { join } = await import('node:path');
		// inside the package (svelte-package writes its declarations relative to it), removed afterwards
		const out = `.pkg-test-${process.pid}`;
		try {
			execFileSync('npx', ['svelte-package', '-i', 'src/lib', '-o', out], { cwd: 'packages/network', stdio: 'pipe' });
			const src = join('packages/network', out, 'src');
			const dir = existsSync(src) ? src : join('packages/network', out);
			const worker = readFileSync(join(dir, 'layout-worker.js'), 'utf8');
			const client = readFileSync(join(dir, 'layout-client.js'), 'utf8');
			assert.match(worker, /from '\.\/layout\.js'/);
			assert.match(worker, /self\.onmessage/);
			assert.match(client, /import\('\.\/layout-worker\.js\?worker&external=\.marko'\)/);
			assert.ok(existsSync(join(dir, 'layout.js')));
			const code = (worker + client + readFileSync(join(dir, 'layout.js'), 'utf8')).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
			assert.doesNotMatch(code, /blob:|\beval\(|new Function\(/);
		} finally {
			rmSync(join('packages/network', out), { recursive: true, force: true });
		}
	});
});
