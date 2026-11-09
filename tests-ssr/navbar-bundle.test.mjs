// Bundle check for the Navbar: a page that imports it must not pull the Drawer into its initial JS.
//
// Method: bundle a one-line entry that imports Navbar.svelte with Vite (Rollup) and inspect the output graph, not byte counts, which
// drift. The chunk that holds Drawer.svelte must (a) not be the entry, (b) be absent from the entry's static `imports` closure and
// (c) be listed in the entry's `dynamicImports`. If someone reintroduces `import Drawer from './Drawer.svelte'`, Rollup folds the
// Drawer into the entry/static chunk and (a)/(b) fail.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'vite';
import { svelte, vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

test('Drawer is a lazy chunk of the Navbar, not part of its initial imports', async () => {
	const out = await build({
		root,
		configFile: false,
		logLevel: 'silent',
		plugins: [
			svelte({ configFile: false, preprocess: vitePreprocess() }),
			{ name: 'entry', resolveId: (id) => (id === 'virtual:entry' ? '\0entry' : null), load: (id) => (id === '\0entry' ? `import Navbar from '/src/lib/components/Navbar.svelte'; globalThis.Navbar = Navbar;` : null) }
		],
		build: { write: false, minify: false, rollupOptions: { input: 'virtual:entry' } }
	});
	const chunks = (Array.isArray(out) ? out[0] : out).output.filter((o) => o.type === 'chunk');
	const byName = Object.fromEntries(chunks.map((c) => [c.fileName, c]));
	const entry = chunks.find((c) => c.isEntry);
	const holdsDrawer = (c) => Object.keys(c.modules).some((m) => m.endsWith('/components/Drawer.svelte'));
	const drawer = chunks.find(holdsDrawer);
	assert.ok(drawer, 'Drawer.svelte is bundled somewhere (lazily)');
	assert.notEqual(drawer, entry, 'Drawer is not inlined into the entry chunk');
	const reachable = new Set();
	(function walk(c) { for (const f of c.imports) if (!reachable.has(f)) { reachable.add(f); walk(byName[f]); } })(entry);
	assert.ok(!reachable.has(drawer.fileName), 'Drawer is not statically reachable from the Navbar');
	assert.ok(entry.dynamicImports.includes(drawer.fileName), 'Drawer is a dynamic import of the Navbar');
});
