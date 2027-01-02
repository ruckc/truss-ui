// #456: the DockWorkspace layout model (src/lib/dock.ts, published as @ruckc/truss-ui/dock) on a server: no Svelte, no DOM.
// The cases live in src/harness/dock-cases.ts, which tests/dock-workspace-456.spec.ts runs again in the browser.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startCoverage, stopCoverage } from './coverage.mjs';
import { createServer } from 'vite';

let vite, D, C, render, Probe;
before(async () => {
	await startCoverage();
	vite = await createServer({ root: process.cwd(), cacheDir: `node_modules/.vite/ssr-${new URL(import.meta.url).pathname.split('/').pop()}`, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
	D = await vite.ssrLoadModule('/src/lib/dock.ts');
	C = await vite.ssrLoadModule('/src/harness/dock-cases.ts');
	({ render } = await vite.ssrLoadModule('svelte/server'));
	Probe = (await vite.ssrLoadModule('/src/routes/__ssr-dock/+page.svelte')).default;
});
after(async () => {
	await vite?.close();
	await stopCoverage();
});

describe('dock layout model on the server', () => {
	test('the module imports nothing and touches no DOM; the subpath is in the exports', () => {
		const src = readFileSync('src/lib/dock.ts', 'utf8');
		assert.doesNotMatch(src, /^\s*import\s/m);
		assert.doesNotMatch(src, /\bwindow\b|\bdocument\b|\bsvelte\b/);
		const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
		assert.deepEqual(pkg.exports['./dock'], { types: './dist/types/dock.d.ts', default: './dist/src/dock.js' });
		// the main entry exports the component and the types only; the functions are on the subpath
		const index = readFileSync('src/lib/index.ts', 'utf8');
		assert.match(index, /export \{ default as DockWorkspace \}/);
		assert.doesNotMatch(index, /export \{[^}]*\b(openTab|normalize)\b[^}]*\} from '\.\/dock/);
	});

	test('the cases file has a case for every exported function', () => {
		const names = Object.keys(D).filter((k) => typeof D[k] === 'function');
		const titles = C.CASES.map(([n]) => n).join('\n');
		for (const n of names) assert.match(titles, new RegExp(`\\b${n}\\b`), `no case names ${n}`);
	});

	for (const [name, run] of [['cases load', () => assert.ok(C.CASES.length > 20)]]) test(name, run);
});

describe('dock cases', () => {
	// registered once the module has loaded: node:test collects tests synchronously, so each case is its own subtest of one test
	test('every case', async (t) => {
		for (const [name, run] of C.CASES) await t.test(name, () => run(D));
	});
});

describe('DockWorkspace on the server', () => {
	test('renders the groups, tab lists, separators and the visible panels (unplaced until measured)', () => {
		const html = render(Probe).body;
		assert.match(html, /role="tablist"[^>]*aria-label="Tab group 1"/);
		assert.match(html, /role="tablist"[^>]*aria-label="Tab group 2"/);
		assert.match(html, /role="separator"[^>]*aria-label="Resize Editor and Console"/);
		assert.match(html, /aria-selected="true"[^>]*>[\s\S]*?Editor/);
		// tab ids without a descriptor are not shown
		assert.doesNotMatch(html, /ghost/);
		assert.match(html, /role="tabpanel"[^>]*data-placed="false"/);
		// a Page inside a panel is contained (its narrow padding follows its own width); the one outside is not
		assert.match(html, /class="page[^"]*"[^>]*data-contained="true"[\s\S]*Body of a/);
		assert.match(html, /<div class="page[^"]*"(?![^>]*data-contained)[^>]*>[\s\S]*Outside/);
		assert.doesNotMatch(html, /style="/);
	});
});
