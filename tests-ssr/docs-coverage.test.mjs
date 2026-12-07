// #355: every component a package exports has a page on the docs site, so nothing public ships undocumented.
// A page comes from an entry in src/docs/api.json, which scripts/extract-api.mjs builds from scripts/docs-meta.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

/** Exports that deliberately have no page of their own: deprecated aliases, named after what replaced them. */
const ALIASES = { Section: 'Panel' };

const api = JSON.parse(readFileSync('src/docs/api.json', 'utf8'));
const documented = new Set(api.map((c) => c.name));
const libs = ['src/lib', ...readdirSync('packages').map((p) => join('packages', p, 'src/lib')).filter((d) => existsSync(d))];

/** Component exports (`export { default as X } from './X.svelte'`) of every top-level entry module of a library. */
function exported(dir) {
	const out = new Set();
	for (const f of readdirSync(dir).filter((f) => f.endsWith('.ts'))) {
		for (const m of readFileSync(join(dir, f), 'utf8').matchAll(/\bdefault as (\w+)[^;]*?from\s*'[^']+\.svelte'/g)) out.add(m[1]);
	}
	return out;
}

test('every exported component has a docs page', () => {
	const missing = [];
	let checked = 0;
	for (const dir of libs) {
		for (const name of exported(dir)) {
			checked++;
			if (ALIASES[name]) continue;
			if (!documented.has(name)) missing.push(`${name} (${dir})`);
		}
	}
	assert.deepEqual(missing, [], 'add these to scripts/docs-meta.mjs (and files, outside src/lib/components), then run npm run docs');
	assert.ok(checked >= 180, `only ${checked} exported components found`);
});

test('deprecated aliases point at a documented component', () => {
	for (const [alias, target] of Object.entries(ALIASES)) assert.ok(documented.has(target), `${alias} -> ${target} has no page`);
});
