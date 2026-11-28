#!/usr/bin/env node
/**
 * Plans the per-theme CI jobs (#289) from the files a push or pull request changed. Used by the `changes` job of
 * .github/workflows/ci.yml; dry-run it locally:
 *
 *   git diff --name-only main... | node scripts/ci-theme-plan.mjs        # the plan for your branch
 *   node scripts/ci-theme-plan.mjs --all                                 # unknown diff (new branch, force push): run everything
 *
 * Prints JSON: { themes, gate, sweep }
 *  - themes: every shipped theme (src/lib/themes/<name>.css, minus `-fonts` and classic; the test-only `test` theme while none ships)
 *  - gate:   whether the per-push theme gate runs. It is skipped only when EVERY changed file is documentation, markdown, the docs site,
 *            or a test that is not part of the gate. Anything else (library, packages, harness, fixtures, helpers, the gate specs,
 *            snapshot baselines, config, lockfile, workflows, scripts, unknown files) runs it.
 *  - sweep:  themes whose stylesheet (or font stylesheet) changed: they get the full sweep in the same workflow. `classic` is included
 *            when classic.css changed; every theme when src/lib/styles/theme-reset.css (the generated reset all themes share) changed.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** The specs the gate runs: a change to one of them must run the gate. */
export const GATE_SPECS = ['axe-matrix', 'token-contrast', 'focus-ring-contrast-285', 'contrast-tokens', 'themes-288', 'themes-nested-290', 'theme-snapshots'];

/** Files that cannot change what the theme gate checks. */
const IGNORABLE = [
	/\.md$/i,
	/^docs\//,
	/^LICENSE$/,
	// the docs site; the harness lives in src/routes/__harness and src/harness
	/^src\/routes\/\(app\)\//,
	// unit and server-render tests
	/^tests-jsdom(-async)?\//,
	/^tests-ssr\//,
	// workflows other than ci.yml and the theme suite it calls
	/^\.github\/workflows\/(pages|theme-snapshots)\.yml$/,
	/^\.github\/(ISSUE_TEMPLATE|dependabot)/
];

/** A browser spec that is not one of the gate's (tests/*.spec.ts); fixtures, helpers, axe-known.ts, baselines are not ignorable. */
const otherSpec = (f) => {
	const m = /^tests\/([^/]+)\.spec\.ts$/.exec(f);
	return !!m && !GATE_SPECS.includes(m[1]);
};

export const ignorable = (f) => IGNORABLE.some((r) => r.test(f)) || otherSpec(f);

export function listThemes(dir = new URL('../src/lib/themes/', import.meta.url)) {
	const t = readdirSync(dir).filter((f) => f.endsWith('.css') && !f.endsWith('-fonts.css')).map((f) => f.slice(0, -4)).filter((n) => n !== 'classic');
	return t.length ? t.sort() : ['test'];
}

/** @param {string[] | null} files changed files, or null when the diff is unknown (run everything) */
export function plan(files, themes = listThemes()) {
	if (files == null) return { themes, gate: true, sweep: [] };
	const sweep = new Set();
	for (const f of files) {
		if (f === 'src/lib/styles/theme-reset.css') for (const t of themes) sweep.add(t);
		const m = /^src\/lib\/themes\/([a-z][a-z0-9-]*?)(-fonts)?\.css$/.exec(f);
		if (m && (themes.includes(m[1]) || m[1] === 'classic')) sweep.add(m[1]);
	}
	return { themes, gate: files.some((f) => !ignorable(f)), sweep: [...sweep].sort() };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const all = process.argv.includes('--all');
	const files = all ? null : readFileSync(0, 'utf8').split('\n').map((s) => s.trim()).filter(Boolean);
	process.stdout.write(JSON.stringify(plan(files)) + '\n');
}
