// Every test-only route (src/routes/__*) must opt out of prerendering: the site build crawls links, and a fixture
// page's in-page anchors (or anything else it renders for tests) would otherwise fail the prerender and block a release.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const routes = join(import.meta.dirname, '..', 'src', 'routes');

test('every src/routes/__* test route sets prerender = false', () => {
	const dirs = readdirSync(routes, { withFileTypes: true }).filter((d) => d.isDirectory() && d.name.startsWith('__')).map((d) => d.name);
	assert.ok(dirs.length > 0);
	const missing = dirs.filter((d) => {
		const f = ['+page.ts', '+page.js'].map((n) => join(routes, d, n)).find((p) => existsSync(p));
		return !f || !/export const prerender\s*=\s*false/.test(readFileSync(f, 'utf8'));
	});
	assert.deepEqual(missing, [], `add a +page.ts with \`export const prerender = false;\` to: ${missing.join(', ')}`);
});
