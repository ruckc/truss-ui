// Bundle check for @ruckc/truss-code (#142): an app that only uses DiffView, DiffFiles, CodeBlock, MergeView or the pure helpers must not
// get Monaco in its bundle, and a CodeEditor app must still get it. Bundles tiny entries with Vite (Rollup) and inspects the output graph.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'vite';
import { svelte, vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

async function bundle(source) {
	const out = await build({
		root,
		configFile: false,
		logLevel: 'silent',
		resolve: { alias: [{ find: /^@ruckc\/truss-ui$/, replacement: root + 'src/lib/index.ts' }] },
		plugins: [
			svelte({ configFile: false, preprocess: vitePreprocess() }),
			{ name: 'entry', resolveId: (id) => (id === 'virtual:entry' ? '\0entry' : null), load: (id) => (id === '\0entry' ? source : null) }
		],
		build: { write: false, minify: true, rollupOptions: { input: 'virtual:entry' } }
	});
	const files = (Array.isArray(out) ? out[0] : out).output;
	const size = files.reduce((n, f) => n + (f.type === 'chunk' ? f.code.length : f.source.length), 0);
	const touchesMonaco = files.filter((f) => f.type === 'chunk' && Object.keys(f.modules).some((m) => m.includes('/node_modules/monaco-editor/')));
	return { files, size, touchesMonaco };
}

const LIGHT = `import { DiffView, DiffFiles, CodeBlock, MergeView, diffLines, configureCodeEditor } from '/packages/code/src/lib/lite.ts'; configureCodeEditor({ autoSurround: 'never' }); globalThis.x = [DiffView, DiffFiles, CodeBlock, MergeView, diffLines];`;

test('the lite entry (DiffView, DiffFiles, CodeBlock, MergeView, helpers) bundles no Monaco', async () => {
	const { size, touchesMonaco, files } = await bundle(LIGHT);
	assert.equal(touchesMonaco.length, 0, 'no chunk contains a monaco-editor module');
	assert.ok(!files.some((f) => /worker/i.test(f.fileName)), 'no worker chunk is emitted');
	assert.ok(size < 600_000, `the whole output is small (${size} bytes)`);
	console.log(`lite entry: ${files.length} file(s), ${size} bytes`);
});

test('the main entry tree-shakes Monaco away when no editor is used', async () => {
	const { size, touchesMonaco } = await bundle(`import { DiffView, CodeBlock, setMonacoLoader } from '/packages/code/src/lib/index.ts'; globalThis.x = [DiffView, CodeBlock, setMonacoLoader];`);
	assert.equal(touchesMonaco.length, 0);
	console.log(`main entry without editors: ${size} bytes`);
});

test('an app that uses CodeEditor still bundles Monaco (lazily)', async () => {
	const { size, touchesMonaco } = await bundle(`import { CodeEditor } from '/packages/code/src/lib/index.ts'; globalThis.x = CodeEditor;`);
	assert.ok(touchesMonaco.length > 0, 'Monaco chunks exist');
	console.log(`main entry with CodeEditor: ${size} bytes`);
});

test('configureCodeEditor is exported from /lite and, used alone, bundles no Monaco and no editor component', async () => {
	const { size, touchesMonaco, files } = await bundle(`import { configureCodeEditor } from '/packages/code/src/lib/lite.ts'; configureCodeEditor({ autoSurround: 'never' });`);
	assert.equal(touchesMonaco.length, 0, 'no chunk contains a monaco-editor module');
	assert.ok(!files.some((f) => f.type === 'chunk' && Object.keys(f.modules).some((m) => m.endsWith('CodeEditor.svelte'))), 'the editor component is not pulled in');
	// `$state.raw` pulls in Svelte's client runtime, which every Svelte app ships anyway and which grows with Svelte releases (~22 kB in 5.60):
	// measure only what is not Svelte, i.e. the config module itself
	const own = files.flatMap((f) => (f.type === 'chunk' ? Object.entries(f.modules) : [])).filter(([m]) => !m.includes('/node_modules/svelte/')).reduce((n, [, i]) => n + i.renderedLength, 0);
	assert.ok(own < 2_000, `the config module is tiny (${own} bytes besides the Svelte runtime, ${size} in all)`);
});

test('a CodeBlock with copy and the highlighter option, from the main entry, bundles no Monaco unless an editor is imported', async () => {
	const { touchesMonaco } = await bundle(`import { CodeBlock, configureCodeEditor, isMonacoLoaded } from '/packages/code/src/lib/lite.ts'; configureCodeEditor({ highlighter: 'lite' }); globalThis.x = [CodeBlock, isMonacoLoaded];`);
	assert.equal(touchesMonaco.length, 0);
});

test('importing CodeEditor next to CodeBlock registers Monaco only as a lazy chunk: the CodeBlock module itself never names it', async () => {
	const { files } = await bundle(`import { CodeBlock, CodeEditor } from '/packages/code/src/lib/index.ts'; globalThis.x = [CodeBlock, CodeEditor];`);
	const entry = files.find((f) => f.type === 'chunk' && f.isEntry);
	assert.ok(entry.dynamicImports.length > 0, 'Monaco is behind a dynamic import, not in the entry chunk');
	assert.ok(!Object.keys(entry.modules).some((m) => m.includes('/node_modules/monaco-editor/')), 'the entry chunk holds no Monaco module');
});

test('a chart declares no palette token of its own, so nothing an app or a theme sets has to beat it (#388)', async () => {
	const { files } = await bundle(`import { Sparkline } from '/packages/charts/src/lib/index.ts'; globalThis.x = Sparkline;`);
	const css = files.filter((f) => f.fileName.endsWith('.css')).map((f) => String(f.source)).join('\n');
	assert.ok(!/--trc-(s|seq-|div-)\d:/.test(css));
});

test('the built-in values a chart falls back to are the ones charts.css declares, light and dark (#388)', async () => {
	const css = await readFile(root + 'packages/charts/src/lib/charts.css', 'utf8');
	const { PALETTE } = await import('../packages/charts/src/lib/palette.ts');
	for (const [p, name] of [['s', 's'], ['seq', 'seq-'], ['div', 'div-']]) {
		PALETTE[p].forEach(([light, dark], i) => {
			const declared = [...css.matchAll(new RegExp(`--trc-${name}${i + 1}:\\s*(#[0-9a-f]{6})`, 'g'))].map((m) => m[1]);
			assert.deepEqual(declared, [light, dark, dark], `--trc-${name}${i + 1}`); // light, the OS's dark, the forced dark
		});
		assert.ok(!css.includes(`--trc-${name}${PALETTE[p].length + 1}:`), 'no slot is missing');
	}
});
