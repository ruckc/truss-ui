import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyse, blankComments, builderDeps, catFileBatch, changedEntries, classify, diskRepo, globToRe, harnessKeys, matchRoute, memRepo, routeTable, scan, segment, select, shardsFor, specPattern, summary } from '../scripts/impacted-tests.mjs';

// #365: the browser specs a change can affect (scripts/impacted-tests.mjs). Fixture diffs against the real tree, then a small
// in-memory repository for the resolver, barrels and the per-entry harness diff.

const root = fileURLToPath(new URL('..', import.meta.url));
const script = join(root, 'scripts/impacted-tests.mjs');
const repo = diskRepo(root);
const run = (changed, o = {}) => select({ changed, repo, ...o });
const files = (r) => r.specs.map((s) => s.file);
const names = (r) => r.components.map((c) => c.name);

// ───────────── the real tree

test('the real tree: every import resolves, every builder and harness library key is found', () => {
	const g = analyse(repo);
	assert.deepEqual(g.unresolved, [], 'an import the selection cannot resolve makes every branch run in full: teach resolve() about it');
	const b = builderDeps(g);
	assert.ok(b.size > 200, `${b.size} builders`);
	assert.ok(b.get('Button').deps.has('src/lib/components/Button.svelte'));
	// a namespace member resolves through the barrel to the one file, not the whole barrel
	assert.ok(![...b.get('Card').deps].includes('src/lib/index.ts'), [...b.get('Card').deps].join());
	const keys = harnessKeys(g);
	assert.ok(keys.size > 40, `${keys.size} harness library keys`);
	assert.deepEqual(keys.get('date'), ['src/lib/date.ts']);
	assert.deepEqual(keys.get('mapOlStyle'), ['packages/map/src/lib/ol-style.ts']);
});

test('global files, unknown files and an unknown diff run everything', () => {
	const all = repo.files.filter((f) => /^tests\/[^/]+\.spec\.ts$/.test(f)).length;
	for (const f of ['.github/workflows/ci.yml', 'package-lock.json', 'package.json', 'packages/chat/package.json', 'playwright.config.ts', 'vite.config.ts', 'src/lib/styles/tokens.css', 'src/lib/themes/tactile.css', 'packages/charts/src/lib/charts.css', 'src/harness/kit.ts', 'src/harness/combos.ts', 'src/routes/__harness/+page.svelte', 'src/routes/+layout.svelte', 'tests/fixtures.ts', 'tests/global-setup.ts', 'tests/helpers.ts', 'tests/fixtures/diff/a.txt', 'static/CNAME', 'scripts/impacted-tests.mjs', 'something/new.txt']) {
		const r = run(['src/lib/components/Card.svelte', f]);
		assert.equal(r.full, true, f);
		assert.equal(r.specs.length, all, f);
		assert.deepEqual(r.shards, [1, 2, 3, 4], f);
		assert.equal(r.only, null, f);
	}
	assert.match(run(['something/new.txt']).reason, /does not classify/);
	assert.match(run(null).reason, /could not be computed/);
	assert.equal(select({ changed: [], repo, fullReason: 'main runs the full suite' }).full, true);
});

test('documentation, unit tests and other scripts alone run no browser spec', () => {
	const r = run(['README.md', 'docs/themes-authoring.md', 'packages/chat/README.md', 'CHANGELOG.md', 'tests-ssr/ssr.test.mjs', 'tests-jsdom/x.test.ts', 'scripts/extract-api.mjs', 'tests/types/ButtonWrapperTypes.svelte']);
	assert.equal(r.full, false);
	assert.deepEqual(r.specs, []);
	assert.deepEqual(r.shards, []);
});

test('one component runs its own specs and its dependents\', on one shard', () => {
	const r = run(['src/lib/components/Card.svelte']);
	assert.equal(r.full, false);
	assert.ok(names(r).includes('Card') && names(r).includes('CardGrid'), names(r).join());
	assert.ok(!names(r).includes('Button'));
	for (const f of ['tests/card-corners-273.spec.ts', 'tests/card-media.spec.ts', 'tests/matrix.spec.ts', 'tests/axe-matrix.spec.ts']) assert.ok(files(r).includes(f), f);
	for (const f of ['tests/button-fab-224.spec.ts', 'tests/chat.spec.ts', 'tests/datetime.spec.ts']) assert.ok(!files(r).includes(f), f);
	assert.ok(r.only.includes('Card') && !r.only.includes('Button'));
	assert.ok(r.specs.length < 30, `${r.specs.length} specs`);
	assert.deepEqual(r.shards, [1]);
	assert.match(r.specs.find((s) => s.file === 'tests/card-media.spec.ts').reasons.join(), /mounts Card \(impacted by src\/lib\/components\/Card\.svelte\)/);
});

test('Button pulls in the components built on it', () => {
	const r = run(['src/lib/components/Button.svelte']);
	for (const n of ['Button', 'SplitButton', 'MenuButton', 'Dialog', 'Pagination', 'ChatThread']) assert.ok(names(r).includes(n), n);
	assert.ok(files(r).includes('tests/layout.spec.ts'));
	assert.deepEqual(r.shards, [1, 2, 3, 4]);
});

test('a library module runs the specs that call it through h.lib and the components that import it', () => {
	const r = run(['src/lib/date.ts']);
	assert.ok(files(r).includes('tests/lib.spec.ts'));
	assert.ok(names(r).includes('DatePicker'));
	assert.match(r.specs.find((s) => s.file === 'tests/lib.spec.ts').reasons.join(), /h\.lib\/api date/);
});

test('a route runs the specs that visit it; a package component runs its own', () => {
	const r = run(['src/routes/__ssr-splitpane/+page.svelte']);
	assert.ok(files(r).includes('tests/splitpane-narrow-fill-227.spec.ts'));
	assert.ok(!files(r).includes('tests/card-media.spec.ts'));
	const c = run(['packages/chat/src/lib/ChatThread.svelte']);
	assert.ok(files(c).includes('tests/chat.spec.ts'));
	assert.ok(!files(c).includes('tests/card-media.spec.ts'));
});

test('a changed spec or snapshot runs that spec', () => {
	const r = run(['tests/button-fab-224.spec.ts']);
	assert.ok(files(r).includes('tests/button-fab-224.spec.ts'));
	assert.deepEqual(r.specs.find((s) => s.file === 'tests/button-fab-224.spec.ts').reasons, ['changed']);
	assert.ok(!files(r).includes('tests/card-media.spec.ts'));
	assert.deepEqual(r.only, []);
	const s = run(['tests/__screenshots__/theme-snapshots.spec.ts/tactile/Button-light.png']);
	assert.ok(files(s).includes('tests/theme-snapshots.spec.ts'));
	// a changed matrix spec runs over every component
	assert.equal(run(['tests/matrix.spec.ts']).only, null);
});

test('classify', () => {
	assert.deepEqual(classify('src/harness/components.ts'), ['harness']);
	assert.deepEqual(classify('src/harness/specs.ts'), ['harness']);
	assert.deepEqual(classify('src/harness/french.ts'), ['harness']);
	assert.equal(classify('src/harness/kit.ts')[0], 'full');
	assert.deepEqual(classify('src/harness/ShellHarness.svelte'), ['graph']);
	assert.deepEqual(classify('tests/a.spec.ts'), ['spec', 'tests/a.spec.ts']);
	assert.deepEqual(classify('tests/__screenshots__/a.spec.ts/x/y.png'), ['spec', 'tests/a.spec.ts']);
	assert.deepEqual(classify('docs/x.md'), ['ignore']);
	assert.deepEqual(classify('src/routes/(app)/docs/+page.svelte'), ['graph']);
	assert.deepEqual(classify('weird.txt'), ['unknown']);
});

// ───────────── an in-memory repository

const BUILDERS = (entries, extra = '') => `import * as K from '#lib';
import HarnessB from './HarnessB.svelte';
import { FR } from './french';

${extra}const helper = (n: number) => n * 2;

export const builders: Record<string, any> = {
${entries}
};
`;
const ENTRIES = `	A: { component: K.A, props: () => ({ labels: FR.A }) },
	B: { component: HarnessB, props: () => ({ n: helper(1) }) },
	C: { component: K.C, props: () => ({}) }`;
const FRENCH = `export const FR = {
	A: { close: 'Fermer' },
	C: { open: 'Ouvrir' }
};
`;
const base = {
	'src/lib/index.ts': "export { default as A } from './components/A.svelte';\nexport { default as B } from './components/B.svelte';\nexport { default as C } from './components/C.svelte';\nexport type { AProps } from './components/A.svelte';\n",
	'src/lib/components/A.svelte': '<script lang="ts">\n\tlet { x } = $props();\n</script>\n<p>{x}</p>',
	'src/lib/components/B.svelte': "<script lang=\"ts\">\n\timport A from './A.svelte';\n\timport type { Helper } from '../types';\n\tconst code = `import X from './not-a-file';`;\n</script>\n<A />",
	'src/lib/components/C.svelte': "<script lang=\"ts\">\n\timport { fmt } from '$lib/util';\n</script>\n<p>{fmt(1)}</p>",
	'src/lib/util.ts': 'export const fmt = (n: number) => String(n);\n',
	'src/harness/HarnessB.svelte': "<script lang=\"ts\">\n\timport { B } from '#lib';\n</script>\n<B />",
	'src/harness/components.ts': BUILDERS(ENTRIES),
	'src/harness/specs.ts': "export const specs = {\n\tA: { options: {} },\n\tB: { options: {} },\n\tC: { options: {} }\n};\n",
	'src/harness/french.ts': FRENCH,
	'src/routes/__harness/+page.svelte': "<script lang=\"ts\">\n\timport * as util from '#lib/util.js';\n\tconst h = { lib: { util } };\n</script>",
	'src/routes/__page/+page.svelte': "<script lang=\"ts\">\n\timport { C } from '@ruckc/truss-ui';\n</script>\n<C />",
	'tests/a.spec.ts': "test('a', async ({ h }) => { await h.mount('A'); });\n",
	'tests/b.spec.ts': "test('b', async ({ h }) => { await h.mount('B'); });\n",
	'tests/lib.spec.ts': "test('fmt', async ({ h }) => { await h.lib('util.fmt', 1); });\n",
	'tests/route.spec.ts': "test('r', async ({ page }) => { await page.goto('/__page/'); });\n",
	'tests/nothing.spec.ts': "test('n', async ({ page }) => { expect(1).toBe(1); });\n",
	'tests/matrix.spec.ts': "for (const name of Object.keys(specs)) test(name, async ({ h }) => { await h.mount(name); });\n",
	'tests/fr.spec.ts': "import { FR } from '../src/harness/french';\ntest('fr', async ({ h }) => { await h.mount('C', {}, { props: { labels: FR.C } }); });\n"
};
const mem = (over = {}) => memRepo({ ...base, ...over });
const sel = (changed, over = {}, baseOver = {}) => select({ changed, repo: mem(over), readBase: (f) => ({ ...base, ...baseOver })[f] });
const always = ['tests/nothing.spec.ts'];

test('in memory: a component runs its specs, its dependents\' and the unmapped ones; the matrix narrows to them', () => {
	const r = sel(['src/lib/components/A.svelte']);
	assert.deepEqual(files(r), ['tests/a.spec.ts', 'tests/b.spec.ts', 'tests/matrix.spec.ts', ...always].sort());
	assert.deepEqual(r.only, ['A', 'B']);
	assert.deepEqual(files(sel(['src/lib/components/B.svelte'])), ['tests/b.spec.ts', 'tests/matrix.spec.ts', ...always].sort());
});

test('in memory: $lib, the package alias, h.lib keys and routes', () => {
	const r = sel(['src/lib/util.ts']);
	assert.deepEqual(files(r), ['tests/fr.spec.ts', 'tests/lib.spec.ts', 'tests/matrix.spec.ts', ...always, 'tests/route.spec.ts'].sort());
	assert.deepEqual(r.only, ['C']);
});

test('in memory: type imports and code samples in template literals are not dependencies', () => {
	const s = scan(base['src/lib/components/B.svelte'], 'src/lib/components/B.svelte');
	assert.deepEqual(s.imports.map((i) => i.spec), ['./A.svelte']);
	// and the code sample's ./not-a-file does not count as unresolved
	assert.equal(sel(['src/lib/components/A.svelte']).full, false);
});

test('in memory: an import that cannot be resolved runs everything', () => {
	const r = sel(['src/lib/components/A.svelte'], { 'src/lib/components/A.svelte': "<script>\n\timport X from './Missing.svelte';\n</script>" });
	assert.equal(r.full, true);
	assert.match(r.reason, /cannot resolve.*Missing/);
});

test('in memory: a changed barrel counts only the names whose re-export changed', () => {
	const head = base['src/lib/index.ts'].replace("export { default as C } from './components/C.svelte';\n", "export { default as C } from './components/C.svelte';\nexport { fmt } from './util';\n");
	const r = sel(['src/lib/index.ts'], { 'src/lib/index.ts': head });
	// fmt comes from util.ts, which C uses: C's specs run, A's and B's do not
	assert.ok(!files(r).includes('tests/a.spec.ts') && !files(r).includes('tests/b.spec.ts'));
	assert.ok(files(r).includes('tests/fr.spec.ts'));
	// with no base version the whole barrel's names count as changed
	const n = select({ changed: ['src/lib/index.ts'], repo: mem(), readBase: () => undefined });
	assert.ok(files(n).includes('tests/a.spec.ts') && files(n).includes('tests/b.spec.ts'));
});

test('in memory: components.ts, specs.ts and french.ts narrow to the entries that changed', () => {
	const builders = (e, extra) => ({ 'src/harness/components.ts': BUILDERS(e, extra) });
	// one builder entry
	const r = sel(['src/harness/components.ts'], builders(ENTRIES.replace('props: () => ({})', 'props: () => ({ x: 1 })')));
	assert.deepEqual(r.components.map((c) => [c.name, c.why]), [['C', 'its harness builder changed']]);
	assert.ok(files(r).includes('tests/fr.spec.ts') && !files(r).includes('tests/a.spec.ts'));
	// a helper: the builders that use it
	const h = sel(['src/harness/components.ts'], { 'src/harness/components.ts': BUILDERS(ENTRIES).replace('n * 2', 'n * 3') });
	assert.deepEqual(names(h), ['B']);
	// a new builder (and its import)
	const added = { 'src/harness/components.ts': BUILDERS(ENTRIES + ',\n\tD: { component: HarnessD, props: () => ({}) }').replace("import { FR }", "import HarnessD from './HarnessB.svelte';\nimport { FR }") };
	assert.deepEqual(names(sel(['src/harness/components.ts'], added)), ['D']);
	// anything outside the entries, imports and helpers: everything
	const other = sel(['src/harness/components.ts'], { 'src/harness/components.ts': BUILDERS(ENTRIES) + 'K.register(1);\n' });
	assert.equal(other.full, true);
	assert.match(other.reason, /outside its per-component entries/);
	// comments and a trailing comma do not count
	assert.deepEqual(sel(['src/harness/components.ts'], builders(ENTRIES + ',', '// a note\n')).specs.filter((s) => !always.includes(s.file)), []);
	// specs.ts: that component's option matrix
	const sp = sel(['src/harness/specs.ts'], { 'src/harness/specs.ts': base['src/harness/specs.ts'].replace('A: { options: {} }', 'A: { options: { x: [1, 2] } }') });
	assert.deepEqual(names(sp), ['A']);
	assert.deepEqual(sp.only, ['A']);
	// french.ts: the builders and specs using that component's labels
	const fr = sel(['src/harness/french.ts'], { 'src/harness/french.ts': FRENCH.replace("'Ouvrir'", "'Ouvre'") });
	assert.deepEqual(files(fr), ['tests/fr.spec.ts', ...always]);
	const fa = sel(['src/harness/french.ts'], { 'src/harness/french.ts': FRENCH.replace("'Fermer'", "'Ferme'") });
	assert.deepEqual(names(fa), ['A']);
});

test('changedEntries: rest, imports and helpers', () => {
	const src = BUILDERS(ENTRIES);
	assert.deepEqual([...changedEntries(src, src, 'builders')], []);
	assert.equal(changedEntries(undefined, src, 'builders'), null);
	assert.equal(changedEntries(src, src.replace("from './HarnessB.svelte'", "from './HarnessX.svelte'"), 'builders').has('B'), true);
	assert.equal(changedEntries(src, src.replace('export const builders', 'export const notBuilders'), 'builders'), null);
});

test('shards: one below 30 specs, four from 30 and for a full run, none when nothing runs', () => {
	const specs = (n) => Array.from({ length: n }, (_, i) => ({ file: `tests/${i}.spec.ts`, reasons: [] }));
	assert.deepEqual(shardsFor({ specs: [] }), []);
	assert.deepEqual(shardsFor({ specs: specs(29) }), [1]);
	assert.deepEqual(shardsFor({ specs: specs(30) }), [1, 2, 3, 4]);
	assert.deepEqual(shardsFor({ full: true, specs: specs(3) }), [1, 2, 3, 4]);
});

test('the command line writes the job outputs and the summary', () => {
	const dir = mkdtempSync(join(tmpdir(), 'impacted-'));
	const out = join(dir, 'out');
	const summary = join(dir, 'summary.md');
	const list = join(dir, 'changed.txt');
	writeFileSync(out, '');
	writeFileSync(summary, '');
	writeFileSync(list, 'src/lib/components/Card.svelte\n');
	const env = { ...process.env, GITHUB_OUTPUT: out, GITHUB_STEP_SUMMARY: summary };
	execFileSync('node', [script, '--files', list, '--github'], { cwd: root, env, stdio: 'pipe' });
	const o = Object.fromEntries(readFileSync(out, 'utf8').trim().split('\n').map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
	assert.equal(o.full, 'false');
	assert.equal(o.run, 'true');
	assert.equal(o['shard-total'], '1');
	assert.deepEqual(JSON.parse(o.shards), [1]);
	assert.ok(o.specs.split(' ').includes('/tests/card-media\\.spec\\.ts$'), o.specs);
	assert.ok(o.only.split(',').includes('Card'));
	assert.match(readFileSync(summary, 'utf8'), /Browser test selection[\s\S]*card-media\.spec\.ts/);
	writeFileSync(out, '');
	execFileSync('node', [script, '--full', 'main runs the full suite', '--github'], { cwd: root, env, stdio: 'pipe' });
	const f = readFileSync(out, 'utf8');
	assert.match(f, /^full=true$/m);
	assert.match(f, /^specs=$/m);
	assert.match(f, /^only=$/m);
	assert.match(f, /^shards=\[1,2,3,4\]$/m);
});

// ───────────── review fixes (#365): every gap the selection cannot see fails safe to a full run

test('a file in a graph directory the selection cannot parse (an icon, a font table) runs everything', () => {
	for (const f of ['src/lib/icons/x.svg', 'packages/pdf/src/lib/cmap.bin']) {
		assert.deepEqual(classify(f), ['unknown'], f);
		const r = run(['src/lib/components/Card.svelte', f]);
		assert.equal(r.full, true, f);
		assert.match(r.reason, /does not classify/, f);
	}
});

test('a comment opener inside a string, template or regex is not a comment', () => {
	const src = "const a = '../lib/themes/*.css';\nimport X from './x';\nconst re = /\\/*/;\nimport Y from './y';\nconst t = `//`;\nimport Z from './z'; // a /* note\n";
	assert.equal(blankComments(src).length, src.length);
	assert.deepEqual(scan(src, 'src/lib/a.ts').imports.map((i) => i.spec), ['./x', './y', './z']);
	assert.equal(blankComments('a /* b */ c // d\ne'), 'a         c     \ne');
	// the real tree: the glob in src/docs/themes.ts once swallowed the rest of the file
	const g = analyse(repo);
	assert.ok(g.edges('src/docs/themes.ts').has('src/lib/themes/tactile.css'), [...g.edges('src/docs/themes.ts')].join());
});

test('an import.meta.glob that matches no file runs everything', () => {
	const r = sel(['src/lib/components/A.svelte'], { 'src/lib/util.ts': "const m = import.meta.glob('./missing/*.ts');\nexport const fmt = (n: number) => String(n);\n" });
	assert.equal(r.full, true);
	assert.match(r.reason, /matches no file/);
});

test('a builders line that is not one `key:` entry (shorthand, spread, computed key) runs everything', () => {
	for (const line of ['\tD,', '\t...shared,', "\t['E']: { component: K.A, props: () => ({}) },"]) {
		const src = BUILDERS(ENTRIES + ',\n' + line);
		assert.equal(segment(src, 'builders').entries, null, line);
		assert.equal(changedEntries(BUILDERS(ENTRIES), src, 'builders'), null, line);
		const r = sel(['src/harness/components.ts'], { 'src/harness/components.ts': src });
		assert.equal(r.full, true, line);
	}
	// comments inside the object are fine
	assert.notEqual(segment(BUILDERS(ENTRIES + ',\n\t// a note\n\t/* another */'), 'builders').entries, null);
});

test('a dynamic import() of a computed specifier runs everything; a spec that names the module URL depends on it', () => {
	const r = sel(['src/lib/components/A.svelte'], { 'src/lib/util.ts': "export const load = (p: string) => import(p);\nexport const fmt = (n: number) => String(n);\n" });
	assert.equal(r.full, true);
	assert.match(r.reason, /dynamic import/);
	// a plain string is an ordinary import
	assert.equal(sel(['src/lib/components/A.svelte'], { 'src/lib/util.ts': "export const load = () => import('./components/A.svelte');\nexport const fmt = (n: number) => String(n);\n" }).full, false);
	// in a spec: `import(/* @vite-ignore */ path)` in page.evaluate, the path a '/src/…' literal
	const spec = "test('v', async ({ page }) => { const path = '/src/lib/util.ts'; await page.evaluate((p) => import(/* @vite-ignore */ p), path); });\n";
	const v = sel(['src/lib/util.ts'], { 'tests/v.spec.ts': spec });
	assert.match(v.specs.find((s) => s.file === 'tests/v.spec.ts').reasons.join(), /imports src\/lib\/util\.ts/);
	assert.ok(!files(sel(['src/lib/components/B.svelte'], { 'tests/v.spec.ts': spec })).includes('tests/v.spec.ts'));
	// with no URL named it always runs
	const u = sel(['src/lib/components/B.svelte'], { 'tests/v.spec.ts': "test('v', async ({ page }) => { await page.evaluate((p) => import(p), x); });\n" });
	assert.match(u.specs.find((s) => s.file === 'tests/v.spec.ts').reasons.join(), /always runs: a dynamic import/);
});

test('a visited path cut at ${…} matches every route under its prefix', () => {
	const routes = routeTable(repo);
	const dirs = (p) => matchRoute(routes, p).map((r) => r.dir);
	assert.ok(dirs('/docs/*').includes('(app)/docs/[component]') && dirs('/docs/*').includes('(app)/docs/content-security-policy'));
	assert.ok(!dirs('/docs/*').includes('(app)/charts'));
	assert.deepEqual(dirs('/docs/con*').filter((d) => !d.includes('[')), ['(app)/docs/content-security-policy']);
	const r = sel(['src/routes/__page/+page.svelte'], { 'tests/t.spec.ts': "test('t', async ({ page }) => { await page.goto(`/__pa${x}`); });\n" });
	assert.ok(files(r).includes('tests/t.spec.ts'));
});

test('with no matrix component impacted, the matrix specs are dropped (MATRIX_ONLY would leave them no test)', () => {
	const over = { 'src/lib/extra.ts': 'export const x = 1;\n', 'tests/matrix.spec.ts': "import { x } from '../src/lib/extra';\n" + base['tests/matrix.spec.ts'] };
	const r = sel(['src/lib/extra.ts'], over);
	assert.deepEqual(r.only, []);
	assert.ok(!files(r).includes('tests/matrix.spec.ts'), files(r).join());
	// changed, it runs over every component
	const c = sel(['tests/matrix.spec.ts'], over);
	assert.equal(c.only, null);
	assert.ok(files(c).includes('tests/matrix.spec.ts'));
});

test('spec paths reach Playwright escaped and anchored', () => {
	assert.equal(specPattern('tests/card.spec.ts'), '/tests/card\\.spec\\.ts$');
	assert.ok(new RegExp(specPattern('tests/card.spec.ts'), 'gi').test('/w/repo/tests/card.spec.ts'));
	for (const other of ['/w/repo/tests/x-card.spec.ts', '/w/repo/tests/card.spec.tsx', '/w/repo/tests/cardXspec.ts']) assert.ok(!new RegExp(specPattern('tests/card.spec.ts'), 'gi').test(other), other);
	assert.equal(specPattern('tests/a(1)+[b].spec.ts'), '/tests/a\\(1\\)\\+\\[b\\]\\.spec\\.ts$');
});

test('git cat-file --batch: a missing blob throws instead of misreading every later file', () => {
	const ok = Buffer.from('aaa blob 3\nabc\nbbb blob 0\n\n');
	assert.deepEqual([...catFileBatch(ok, ['a', 'b'])], [['a', 'abc'], ['b', '']]);
	assert.throws(() => catFileBatch(Buffer.from('aaa missing\nbbb blob 1\nx\n'), ['a', 'b']), /no blob for a .*fetch/);
});

test('the summary of a subset says the per-file coverage gate runs only on full runs', () => {
	assert.match(summary(run(['src/lib/components/Card.svelte'])), /--min-file 95.*only on full runs/);
	assert.doesNotMatch(summary(select({ changed: [], repo, fullReason: 'main' })), /min-file/);
});

// ───────────── second review round (#365)

test('specs.ts with a line the selection cannot attribute runs everything, changed or not', () => {
	const specs = base['src/harness/specs.ts'].replace('\tC: { options: {} }', '\tC: { options: {} },\n\t...more');
	for (const changed of [['src/lib/components/A.svelte'], ['src/harness/specs.ts']]) {
		const r = sel(changed, { 'src/harness/specs.ts': specs }, { 'src/harness/specs.ts': specs });
		assert.equal(r.full, true, changed.join());
		assert.match(r.reason, /specs line .*\.\.\.more/);
	}
});

test('a regex after `)` is not taken for a division; a literal left open makes the file unresolved', () => {
	const src = "if (s) /`/.test(s);\nimport X from './x';\nconst half = (a) / 2 / b.c;\nimport Y from './y';\n";
	const s = scan(src, 'src/lib/a.ts');
	assert.deepEqual(s.imports.map((i) => i.spec), ['./x', './y']);
	assert.deepEqual(s.open, []);
	// what the scanner still cannot read fails safe: a literal open at the end of the file
	for (const bad of ["const t = `never closed;\nimport X from './x';\n", "const q = 'open"]) {
		assert.equal(scan(bad, 'src/lib/a.ts').open.length, 1, bad);
		const r = sel(['src/lib/components/A.svelte'], { 'src/lib/util.ts': bad + '\nexport const fmt = (n: number) => String(n);\n' });
		assert.equal(r.full, true, bad);
		assert.match(r.reason, /never closed/, bad);
	}
});

test('a <script> attribute holding `>` (generics) does not leak into the code', () => {
	const s = scan('<script lang="ts" generics="T extends Record<string, any>">\n\timport A from \'./A.svelte\';\n</script>\n<A />', 'src/lib/components/X.svelte');
	assert.deepEqual(s.imports.map((i) => i.spec), ['./A.svelte']);
	assert.deepEqual(s.open, []);
});

test('an `import(` inside a plain string is not a dynamic import', () => {
	const s = scan("const msg = 'call import(x) to load';\nconst n = \"import(\";\nconst ok = import('./b');\n", 'src/lib/a.ts');
	assert.deepEqual(s.dynamic, []);
	assert.deepEqual(s.imports.map((i) => i.spec), ['./b']);
	assert.equal(scan('const m = import(name);', 'src/lib/a.ts').dynamic.length, 1);
});

test('glob braces expand to alternatives', () => {
	assert.ok(globToRe('src/lib/*.{ts,svelte}').test('src/lib/a.svelte'));
	assert.ok(globToRe('src/lib/*.{ts,svelte}').test('src/lib/a.ts'));
	assert.ok(!globToRe('src/lib/*.{ts,svelte}').test('src/lib/a.css'));
	assert.ok(globToRe('src/**/x.{a,b{c,d}}').test('src/p/q/x.bd'));
	assert.ok(globToRe('src/**/*.ts').test('src/a.ts'));
	const r = sel(['src/lib/components/A.svelte'], { 'src/lib/util.ts': "const m = import.meta.glob('./components/*.{svelte,ts}');\nexport const fmt = (n: number) => String(n);\n" });
	assert.equal(r.full, false, r.reason);
});

test('a spec that builds a /src module URL always runs, even when it also names a literal one', () => {
	for (const build of ['`/src/lib/${name}.ts`', "'/src/lib/' + name"]) {
		const spec = `test('v', async ({ page }) => { await page.evaluate((p) => import(p), '/src/lib/util.ts'); await page.evaluate((p) => import(p), ${build}); });\n`;
		const r = sel(['src/lib/components/B.svelte'], { 'tests/v.spec.ts': spec });
		assert.match(r.specs.find((s) => s.file === 'tests/v.spec.ts')?.reasons.join() ?? '', /always runs: builds a source module URL/, build);
	}
});
