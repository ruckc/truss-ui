import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

// #285 token hygiene: (1) the dark palette declared twice in tokens.css stays identical, (2) every --tr-* a component reads is defined somewhere.

const root = fileURLToPath(new URL('..', import.meta.url));
const tokens = readFileSync(join(root, 'src/lib/styles/tokens.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** The declaration list of the block that starts at `prelude`, as [[name, value]] in source order (duplicates kept). */
function block(css, prelude) {
	const at = css.indexOf(prelude);
	assert.ok(at >= 0, `tokens.css has no "${prelude}" block`);
	let i = css.indexOf('{', at) + 1, depth = 1, start = i;
	while (depth && i < css.length) { if (css[i] === '{') depth++; else if (css[i] === '}') depth--; i++; }
	const body = css.slice(start, i - 1);
	return [...body.matchAll(/(--[\w-]+|color-scheme)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim().replace(/\s+/g, ' ')]);
}

test('the OS-preference dark block and [data-theme=dark] declare identical properties and values', () => {
	const os = block(tokens, ":root:not([data-theme='light'])");
	const forced = block(tokens, ":root[data-theme='dark']");
	assert.ok(os.length > 40, 'the dark block should hold the whole palette');
	const dup = (list) => list.map(([n]) => n).filter((n, i, a) => a.indexOf(n) !== i);
	assert.deepEqual(dup(os), [], 'a property is declared twice in the @media dark block');
	assert.deepEqual(dup(forced), [], 'a property is declared twice in the [data-theme=dark] block');
	assert.deepEqual(Object.fromEntries(os), Object.fromEntries(forced));
	assert.deepEqual(os.map(([n]) => n), forced.map(([n]) => n), 'same declaration order, so a diff stays readable');
});

test('every colour role in the light block has a dark counterpart', () => {
	const light = block(tokens, ':root {').map(([n]) => n);
	const dark = new Set(block(tokens, ":root[data-theme='dark']").map(([n]) => n));
	const roleLike = /^--tr-(on-)?(primary|secondary|accent|success|warning|danger)(-container)?$|^--tr-(on-)?surface|^--tr-(syntax|type)-|^--tr-(outline|placeholder|scrim)/;
	const missing = light.filter((n) => roleLike.test(n) && !dark.has(n));
	assert.deepEqual(missing, [], 'colour tokens defined for light but not redefined for dark');
});

const walk = (d, out = []) => {
	for (const f of readdirSync(d)) {
		if (['node_modules', 'dist', '.svelte-kit'].includes(f)) continue;
		const p = join(d, f);
		statSync(p).isDirectory() ? walk(p, out) : out.push(p);
	}
	return out;
};
const dirs = ['src/lib', ...readdirSync(join(root, 'packages')).map((p) => `packages/${p}/src`)];
const files = dirs.flatMap((d) => { try { return walk(join(root, d)); } catch { return []; } }).filter((f) => /\.(svelte|css|ts)$/.test(f));

/**
 * Reads without a fallback (`var(--tr-x)`) must be defined: a declaration `--tr-x:` in any stylesheet or component, or a `'--tr-x'` key set from script.
 * Reads WITH a fallback (`var(--tr-x, ...)`) are optional hooks by design (consumer overrides such as --tr-primary-text) and are allowed.
 * Names ending in `-` are prefixes built at runtime (`--tr-space-${n}`), not tokens.
 */
test('every var(--tr-*) read without a fallback is defined by a token file, a component or a script', () => {
	const defined = new Set();
	const reads = new Map();
	for (const f of files) {
		const s = readFileSync(f, 'utf8');
		for (const m of s.matchAll(/(?:^|[^\w-])(--tr-[a-z0-9-]+)\s*:/g)) defined.add(m[1]);
		for (const m of s.matchAll(/['"`](--tr-[a-z0-9-]+)['"`]\s*:/g)) defined.add(m[1]);
		for (const m of s.matchAll(/setProperty\(\s*['"`](--tr-[a-z0-9-]+)/g)) defined.add(m[1]);
		for (const m of s.matchAll(/var\(\s*(--tr-[a-z0-9-]+)\s*([,)])/g)) {
			if (m[2] === ',' || m[1].endsWith('-')) continue;
			if (!reads.has(m[1])) reads.set(m[1], new Set());
			reads.get(m[1]).add(relative(root, f));
		}
	}
	const undefinedReads = [...reads].filter(([n]) => !defined.has(n)).map(([n, f]) => `${n} (${[...f].join(', ')})`);
	assert.deepEqual(undefinedReads, [], `undefined tokens read without a fallback:\n${undefinedReads.join('\n')}`);
});

test('the intent text hooks are always read with the fill as fallback, so unset text follows the fill', () => {
	const bad = [];
	for (const f of files) {
		const s = readFileSync(f, 'utf8');
		for (const m of s.matchAll(/var\(\s*(--tr-(?:primary|secondary|accent|success|warning|danger)-text)\s*\)/g)) bad.push(`${m[1]} in ${relative(root, f)}`);
	}
	assert.deepEqual(bad, []);
});
