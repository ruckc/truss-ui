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
	.filter((f) => /\.(svelte|css|ts)$/.test(f) && !f.startsWith(themesDir));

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

test('a theme stylesheet only styles inside its own [data-truss-theme] scope, with no !important', () => {
	for (const n of themeNames) {
		const css = strip(readFileSync(join(themesDir, `${n}.css`), 'utf8'));
		assert.ok(!/!important/.test(css), `${n}.css uses !important`);
		// every style rule's selector (anything before a `{` that is not an at-rule) must name this theme
		for (const m of css.matchAll(/([^{};]+)\{/g)) {
			const sel = m[1].trim();
			if (!sel || sel.startsWith('@') || /^(from|to|[\d.]+%)(\s*,\s*(from|to|[\d.]+%))*$/.test(sel)) continue; // at-rules and @keyframes steps
			for (const part of sel.split(/,(?![^(]*\))/)) assert.ok(part.includes(`[data-truss-theme='${n}']`), `${n}.css: selector "${part.trim()}" is not scoped to [data-truss-theme='${n}']`);
		}
	}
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
