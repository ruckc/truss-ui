// Every test-only route (src/routes/__*) must opt out of prerendering: the site build crawls links, and a fixture
// page's in-page anchors (or anything else it renders for tests) would otherwise fail the prerender and block a release.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';

const routes = join(import.meta.dirname, '..', 'src', 'routes');
const OPTION = ['+page.ts', '+page.js', '+layout.ts', '+layout.js'];
const off = (dir) => OPTION.map((n) => join(dir, n)).some((p) => existsSync(p) && /export const prerender\s*=\s*false/.test(readFileSync(p, 'utf8')));
/** Every directory under `dir`, itself included. */
const tree = (dir) => [dir, ...readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).flatMap((d) => tree(join(dir, d.name)))];

test('every src/routes/__* test route sets prerender = false, and no page under it turns it back on', () => {
	const dirs = readdirSync(routes, { withFileTypes: true }).filter((d) => d.isDirectory() && d.name.startsWith('__')).map((d) => join(routes, d.name));
	assert.ok(dirs.length > 0);
	const missing = [];
	const reenabled = [];
	for (const top of dirs) {
		// a +layout.ts at the top covers a test route with sub-pages (__scroll-358)
		if (!off(top)) missing.push(relative(routes, top));
		for (const d of tree(top)) {
			for (const n of OPTION) {
				const p = join(d, n);
				if (existsSync(p) && /export const prerender\s*=\s*(true|['"]auto['"])/.test(readFileSync(p, 'utf8'))) reenabled.push(relative(routes, p));
			}
		}
	}
	assert.deepEqual(missing, [], `add a +page.ts (or +layout.ts) with \`export const prerender = false;\` to: ${missing.join(', ')}`);
	assert.deepEqual(reenabled, [], `a test route must not prerender: ${reenabled.join(', ')}`);
});
