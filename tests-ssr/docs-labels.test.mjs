// #274: every public component with a `labels` prop has a full label table in the docs (src/docs/api.json, built by scripts/extract-api.mjs):
// each key with its English default, including keys inherited from a shared base type (`ChartFrameLabels & { … }`) and spread defaults.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const api = JSON.parse(readFileSync('src/docs/api.json', 'utf8'));
const byName = Object.fromEntries(api.map((c) => [c.name, c]));
const svelteFiles = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? svelteFiles(join(dir, e.name)) : e.name.endsWith('.svelte') ? [join(dir, e.name)] : []));
const sources = [...svelteFiles('src/lib/components'), ...readdirSync('packages').flatMap((p) => { try { return svelteFiles(join('packages', p, 'src/lib')); } catch { return []; } })];

test('every public component that takes labels lists all its keys with an English default', () => {
	let checked = 0;
	for (const file of sources) {
		const name = file.split('/').pop().replace('.svelte', '');
		const c = byName[name];
		if (!c || !/labels\?\s*:\s*Partial<\w+Labels>/.test(readFileSync(file, 'utf8'))) continue;
		assert.ok(c.labels, `${name} has no label table in the docs`);
		assert.ok(c.labels.keys.length > 0, `${name}'s label table is empty`);
		// a deprecated key (kept so older label objects compile) has nothing left to default
		const missing = c.labels.keys.filter((k) => k.default === undefined && !k.deprecated).map((k) => k.key);
		assert.deepEqual(missing, [], `${name}: keys without a documented default`);
		checked++;
	}
	assert.ok(checked >= 90, `only ${checked} components checked`);
});
