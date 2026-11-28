import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { plan, ignorable, listThemes, GATE_SPECS } from '../scripts/ci-theme-plan.mjs';

// #289: the per-theme CI plan (path filter for the gate, theme-file trigger for the sweep).

const themes = ['architectural', 'expressive', 'tactile'];
const script = fileURLToPath(new URL('../scripts/ci-theme-plan.mjs', import.meta.url));

test('the shipped themes are listed (no -fonts, no classic)', () => {
	assert.deepEqual(listThemes(), themes);
});

test('docs, markdown, the docs site and non-gate specs alone skip the gate', () => {
	const files = ['README.md', 'docs/themes-authoring.md', 'packages/graph/README.md', 'src/routes/(app)/docs/themes/+page.svelte', 'tests/tabs-overflow-218.spec.ts', 'tests-ssr/ssr.test.mjs', 'tests-jsdom/x.test.ts', 'CHANGELOG.md', 'LICENSE'];
	for (const f of files) assert.ok(ignorable(f), f);
	assert.deepEqual(plan(files, themes), { themes, gate: false, sweep: [] });
	assert.deepEqual(plan([], themes), { themes, gate: false, sweep: [] });
});

test('library, packages, harness, fixtures, gate specs, baselines, config and workflows run the gate', () => {
	const run = [
		'src/lib/components/Button.svelte', 'src/lib/tokens.css', 'packages/graph/src/lib/Graph.svelte', 'src/harness/components.ts', 'src/routes/__harness/+page.svelte',
		'src/routes/+layout.svelte', 'tests/fixtures.ts', 'tests/fixtures/themes/test.css', 'tests/helpers.ts', 'tests/axe-known.ts', 'tests/axe-subsets.ts',
		'tests/__screenshots__/theme-snapshots.spec.ts/tactile/Button-light.png', 'package.json', 'package-lock.json', 'playwright.config.ts', 'vite.config.ts',
		'.github/workflows/ci.yml', '.github/workflows/theme-suite.yml', 'scripts/theme-hooks.mjs', 'static/favicon.png',
		...GATE_SPECS.map((s) => `tests/${s}.spec.ts`)
	];
	for (const f of run) {
		assert.ok(!ignorable(f), f);
		assert.equal(plan(['README.md', f], themes).gate, true, f);
	}
});

test('a theme stylesheet change sweeps that theme (fonts too, classic too, unknown names not)', () => {
	assert.deepEqual(plan(['src/lib/themes/tactile.css'], themes), { themes, gate: true, sweep: ['tactile'] });
	assert.deepEqual(plan(['src/lib/themes/expressive-fonts.css', 'src/lib/themes/architectural.css', 'src/lib/themes/tactile-fonts.css'], themes).sweep, ['architectural', 'expressive', 'tactile']);
	assert.deepEqual(plan(['src/lib/themes/classic.css'], themes).sweep, ['classic']);
	assert.deepEqual(plan(['src/lib/styles/theme-reset.css'], themes).sweep, themes);
	assert.deepEqual(plan(['src/lib/themes/gone.css', 'src/lib/themes/sub/tactile.css'], themes).sweep, []);
});

test('an unknown diff runs the gate and no extra sweep; with no shipped theme the test theme stands in', () => {
	assert.deepEqual(plan(null, themes), { themes, gate: true, sweep: [] });
	assert.deepEqual(plan([], ['test']).themes, ['test']);
});

test('the CLI reads changed files from stdin, or --all', () => {
	assert.deepEqual(JSON.parse(execFileSync('node', [script], { input: 'docs/a.md\nsrc/lib/themes/tactile.css\n' }).toString()), { themes, gate: true, sweep: ['tactile'] });
	assert.deepEqual(JSON.parse(execFileSync('node', [script, '--all']).toString()), { themes, gate: true, sweep: [] });
});

test('ci.yml and the gate agree on the gate specs and the theme suite exists', () => {
	const ci = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
	for (const s of GATE_SPECS) assert.ok(ci.includes(s), `ci.yml runs ${s}`);
	assert.ok(ci.includes('scripts/ci-theme-plan.mjs'));
	assert.ok(ci.includes('./.github/workflows/theme-suite.yml'));
});
