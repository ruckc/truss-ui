import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HOOKS } from '../scripts/theme-hooks.mjs';
import { latinBlocks, rule, upsert } from '../scripts/theme-font.mjs';

// #288 themes: the hook registry matches the components, theme stylesheets stay scoped, theme fonts are bundled with their licences.

const root = fileURLToPath(new URL('..', import.meta.url));
const themesDir = join(root, 'src/lib/themes');
const fontsDir = join(root, 'src/lib/fonts');
const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');

test('the hook registry is current: every hook is read somewhere and src/docs/theme-hooks.json is up to date', () => {
	execFileSync(process.execPath, [join(root, 'scripts/theme-hooks.mjs'), '--check'], { stdio: 'pipe' });
});

const walk = (d, out = []) => {
	for (const f of readdirSync(d)) {
		const p = join(d, f);
		statSync(p).isDirectory() ? walk(p, out) : out.push(p);
	}
	return out;
};
const libFiles = ['src/lib', ...readdirSync(join(root, 'packages')).map((p) => `packages/${p}/src/lib`)]
	.filter((d) => existsSync(join(root, d)))
	.flatMap((d) => walk(join(root, d)))
	// theme-reset.css (generated) sets every hook to `initial`, which is "undefined again", not a definition
	.filter((f) => /\.(svelte|css|ts)$/.test(f) && !f.startsWith(themesDir) && !f.endsWith('styles/theme-reset.css'));

test('components read every hook with a fallback (unset = the classic value), and never define one', () => {
	const bad = [];
	for (const f of libFiles) {
		const s = readFileSync(f, 'utf8');
		for (const { name } of HOOKS) {
			const esc = name.replace(/-/g, '\\-');
			for (const m of s.matchAll(new RegExp(`var\\(\\s*${esc}\\s*\\)`, 'g'))) bad.push(`${m[0]} without a fallback in ${relative(root, f)}`);
			if (new RegExp(`(^|[^\\w-])${esc}\\s*:`).test(strip(s))) bad.push(`${name} is defined in ${relative(root, f)} (hooks stay undefined; only themes set them)`);
		}
	}
	assert.deepEqual(bad, []);
});

const themeFiles = readdirSync(themesDir).filter((f) => f.endsWith('.css'));
const themeNames = themeFiles.filter((f) => !f.endsWith('-fonts.css')).map((f) => f.replace(/\.css$/, ''));

test('classic exists, and every theme has a valid name and a fonts entry point', () => {
	assert.ok(themeNames.includes('classic'));
	for (const n of themeNames) {
		assert.match(n, /^[a-z][a-z0-9-]{0,39}$/, `${n}.css: theme names are lower-case words joined by dashes`);
		assert.ok(themeFiles.includes(`${n}-fonts.css`), `${n}.css has no ${n}-fonts.css (an empty one with a comment is fine)`);
	}
});

/** The rules of a stylesheet as a tree: `{ prelude, children }` for blocks, comments stripped. */
const parseRules = (css) => {
	const root = { prelude: '', children: [] };
	const stack = [root];
	let buf = '';
	for (const ch of css) {
		if (ch === '{') { const node = { prelude: buf.trim(), children: [] }; stack.at(-1).children.push(node); stack.push(node); buf = ''; }
		else if (ch === '}') { stack.pop(); buf = ''; }
		else if (ch === ';') buf = '';
		else buf += ch;
	}
	return root.children;
};
const selectorParts = (sel) => sel.split(/,(?![^(]*\))/).map((p) => p.trim());

/**
 * The scoping lint, also used on the test themes. A rule on the theme element itself names the theme in every selector; a rule that
 * reaches into the subtree (a component class, a density element inside) sits in `@scope (<scope>) to ([data-truss-theme])` with
 * `&` selectors, so it stops at a nested theme element (#290) instead of styling a different theme's subtree.
 */
function lintTheme(n, raw) {
	const errors = [];
	const css = strip(raw);
	if (/!important/.test(css)) errors.push(`${n}.css uses !important`);
	const scope = `:is(:root, :root *)[data-truss-theme='${n}'][data-truss-theme]`;
	const walk = (nodes) => {
		for (const { prelude, children } of nodes) {
			if (/^@keyframes\b/.test(prelude)) continue;
			if (/^@scope\b/.test(prelude)) {
				if (prelude.replace(/\s+/g, ' ') !== `@scope (${scope}) to ([data-truss-theme])`) errors.push(`${n}.css: "${prelude}" must be @scope (${scope}) to ([data-truss-theme])`);
				// `:scope<scope>`: the same weight in every browser and bundler (`&` is :where(:scope) in the browser, but minifiers such
				// as Lightning CSS rewrite it to :scope, so the specificity would differ between dev and a build)
				for (const c of children) for (const part of selectorParts(c.prelude)) if (!part.startsWith(`:scope${scope}`)) errors.push(`${n}.css: "${part}" inside @scope must start with :scope${scope}`);
				continue;
			}
			if (prelude.startsWith('@')) { walk(children); continue; }
			for (const part of selectorParts(prelude)) {
				if (!part.includes(`[data-truss-theme='${n}']`)) errors.push(`${n}.css: selector "${part}" is not scoped to [data-truss-theme='${n}']`);
				// a descendant of the theme element (anything after the scope selector but a compound on the element itself) must use @scope
				const at = part.indexOf(scope);
				if (at >= 0 && /^\s+\S/.test(part.slice(at + scope.length))) errors.push(`${n}.css: "${part}" styles inside the theme without @scope, so it would leak into a nested theme`);
			}
		}
	};
	walk(parseRules(css));
	return errors;
}

test('a theme stylesheet only styles inside its own [data-truss-theme] scope, with no !important, and stops at a nested theme', () => {
	for (const n of themeNames) assert.deepEqual(lintTheme(n, readFileSync(join(themesDir, `${n}.css`), 'utf8')), []);
	const testThemes = join(root, 'tests/fixtures/themes');
	for (const f of readdirSync(testThemes).filter((x) => x.endsWith('.css'))) assert.deepEqual(lintTheme(f.replace(/\.css$/, ''), readFileSync(join(testThemes, f), 'utf8')), []);
	// the lint catches what it is for
	const s = ":is(:root, :root *)[data-truss-theme='x'][data-truss-theme]";
	const caught = (css, what) => assert.match(lintTheme('x', css).join('\n'), what, css);
	caught(`${s} .tr-btn { --a: 1; }`, /without @scope/);
	caught('.tr-btn { --a: 1; }', /is not scoped/);
	caught(`${s} { --a: 1 !important; }`, /!important/);
	caught(`@scope (${s}) { :scope${s} .tr-btn { --a: 1; } }`, /must be @scope/);
	caught(`@scope (${s}) to ([data-truss-theme]) { .tr-btn { --a: 1; } }`, /must start with/);
	caught(`@scope (${s}) to ([data-truss-theme]) { & .tr-btn { --a: 1; } }`, /must start with/);
	caught(`@scope (${s}) to ([data-truss-theme]) { &${s} .tr-btn { --a: 1; } }`, /must start with/);
	assert.deepEqual(lintTheme('x', `@media (x) { :root[data-theme='dark'] ${s}:is([a], [a] *) { --a: 1; } } @scope (${s}) to ([data-truss-theme]) { :scope${s}:is([a]), :scope${s} .b { --a: 1; } }`), []);
});

test('theme-reset.css is generated: every hook is undefined again and every restorable token gets its classic value on a theme element', async () => {
	const { resetPlan } = await import('../scripts/theme-hooks.mjs');
	const plan = resetPlan();
	assert.deepEqual(plan.unrestorable, []);
	const reset = strip(readFileSync(join(root, 'src/lib/styles/theme-reset.css'), 'utf8'));
	for (const { name } of HOOKS) assert.match(reset, new RegExp(`${name}: initial;`), `${name} is not reset`);
	for (const k of ['--tr-primary', '--tr-surface', '--tr-radius-sm', '--tr-font-sans', '--tr-control-h', '--tr-shadow-color']) assert.ok(plan.restore.includes(k), `${k} is not restored`);
	for (const k of ['--trc-s1', '--trc-seq-1', '--trc-div-7', '--tr-primary-text']) assert.ok(plan.initial.includes(k), `${k} is not reset`);
	// every selector is specificity 0, so the reset only ever beats inheritance
	for (const { prelude, children } of parseRules(reset)) {
		const rules = prelude.startsWith('@') ? children : [{ prelude }];
		for (const r of rules) for (const part of selectorParts(r.prelude)) assert.match(part, /^:where\(.*\)$/, `theme-reset.css: "${part}" is not wrapped in :where()`);
	}
	assert.match(readFileSync(join(root, 'src/lib/styles/tokens.css'), 'utf8'), /^@import '\.\/theme-reset\.css';$/m, 'tokens.css imports theme-reset.css');
});

test('theme fonts: every url() points at a bundled file in src/lib/fonts, every bundled font is used, and each family has its OFL licence', () => {
	const used = new Set(readFileSync(join(root, 'src/lib/styles/fonts.css'), 'utf8').match(/[\w-]+\.woff2/g));
	for (const f of themeFiles.filter((x) => x.endsWith('-fonts.css'))) {
		const css = strip(readFileSync(join(themesDir, f), 'utf8'));
		for (const m of css.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) {
			assert.match(m[1], /^\.\.\/fonts\/[\w-]+\.woff2$/, `${f}: fonts are self-hosted from ../fonts/ (no CDN)`);
			assert.ok(existsSync(join(themesDir, m[1])), `${f}: ${m[1]} is missing`);
			used.add(m[1].replace('../fonts/', ''));
		}
		for (const m of css.matchAll(/@import\s+['"]([^'"]+)['"]/g)) assert.ok(existsSync(join(themesDir, m[1])), `${f}: @import ${m[1]} is missing`);
		// scripts/theme-font.mjs marks each family; its licence travels with it
		for (const m of readFileSync(join(themesDir, f), 'utf8').matchAll(/\/\* font: ([^*]+?) \*\//g)) {
			const lic = `LICENSE-${m[1].replace(/[^A-Za-z0-9]/g, '')}.txt`;
			assert.ok(existsSync(join(fontsDir, lic)), `${f}: ${m[1]} has no ${lic}`);
		}
	}
	const files = readdirSync(fontsDir);
	assert.deepEqual(files.filter((x) => x.endsWith('.woff2') && !used.has(x)), [], 'woff2 files no stylesheet uses');
	for (const lic of files.filter((x) => x.startsWith('LICENSE-'))) assert.match(readFileSync(join(fontsDir, lic), 'utf8'), /SIL Open Font License/, `${lic} is not the OFL`);
});

test('tokens.css re-derives the composed tokens on a theme element exactly as on :root', () => {
	const tokens = strip(readFileSync(join(root, 'src/lib/styles/tokens.css'), 'utf8'));
	const block = (prelude) => {
		const at = tokens.indexOf(prelude);
		assert.ok(at >= 0, prelude);
		const body = tokens.slice(tokens.indexOf('{', at) + 1, tokens.indexOf('}', at));
		return Object.fromEntries([...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
	};
	const rootBlock = block(':root {');
	const theme = block('[data-truss-theme] {');
	assert.ok(Object.keys(theme).length >= 9);
	for (const [k, v] of Object.entries(theme)) assert.equal(v, rootBlock[k], `${k} on [data-truss-theme] differs from :root`);
});

test('theme-font.mjs: picks the Latin block, rewrites it to ../fonts/, and replaces a family on re-run', () => {
	const css = `/* x-latin-ext-wght-normal */\n@font-face {\n  font-family: 'X Variable';\n  font-weight: 100 900;\n  src: url(./files/x-latin-ext-wght-normal.woff2) format('woff2-variations');\n  unicode-range: U+0100-02BA;\n}\n/* x-latin-wght-normal */\n@font-face {\n  font-family: 'X Variable';\n  font-style: normal;\n  font-display: swap;\n  font-weight: 100 900;\n  font-stretch: 75% 100%;\n  src: url(./files/x-latin-wght-normal.woff2) format('woff2-variations');\n  unicode-range: U+0000-00FF,U+0131;\n}`;
	const blocks = latinBlocks(css);
	assert.deepEqual(blocks.map((b) => b.id), ['x-latin-wght-normal']);
	const r = rule(blocks[0].body, 'x-latin-wght-normal.woff2');
	assert.match(r, /src: url\('\.\.\/fonts\/x-latin-wght-normal\.woff2'\) format\('woff2-variations'\);/);
	assert.match(r, /font-stretch: 75% 100%;/);
	assert.match(r, /unicode-range: U\+0000-00FF, U\+0131;/);
	const once = upsert('/* head */\n', 'X', r);
	const twice = upsert(once, 'X', r.replace('100 900', '200 800'));
	assert.equal((twice.match(/@font-face/g) ?? []).length, 1);
	assert.match(twice, /200 800/);
	const staticRule = rule("font-family: 'Y';\n font-weight: 400;\n src: url(./files/y-latin-400-normal.woff2) format('woff2');\n unicode-range: U+0000-00FF;", 'y-latin-400-normal.woff2');
	assert.match(staticRule, /format\('woff2'\)/);
	assert.doesNotMatch(staticRule, /font-stretch/);
});
