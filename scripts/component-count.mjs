#!/usr/bin/env node
/**
 * Computes the public component count from src/lib/index.ts so the docs home page and README
 * never hand-maintain it.
 *
 *   count   every `export { default as X } from …` line, minus the internal sub-parts below
 *   label   the count rounded DOWN to the nearest 10, e.g. "80+"
 *
 * Writes src/docs/component-count.json ({ count, label }), which the docs home page imports.
 * With --check, also fails (exit 1) when the README's `**N+ components**` label differs from the label.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// Internal sub-parts and helpers, exported from index.ts but not counted as components.
// Names that are not (yet) exported are harmless: the filter only removes matches.
const EXCLUDED = new Set([
	'TooltipTip',
	'ToolbarSeparator',
	'DescriptionTerm',
	'DescriptionDetail',
	'ListItem',
	'Icon',
	'GeneratedStyle'
]);

const index = readFileSync(join(root, 'src/lib/index.ts'), 'utf8');
const names = [...index.matchAll(/export\s*\{\s*default as (\w+)\s*\}/g)].map((m) => m[1]);
const count = names.filter((n) => !EXCLUDED.has(n)).length;
const label = `${Math.floor(count / 10) * 10}+`;

const out = join(root, 'src/docs/component-count.json');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify({ count, label }, null, '\t') + '\n');
console.log(`component count: ${count} (label ${label})`);

if (process.argv.includes('--check')) {
	const readme = readFileSync(join(root, 'README.md'), 'utf8');
	const m = readme.match(/\*\*(\d+)\+ components\*\*/);
	if (!m) {
		console.error('README.md has no **N+ components** label to check.');
		process.exit(1);
	}
	const stated = `${m[1]}+`;
	if (stated !== label) {
		console.error(`README.md says **${stated} components** but src/lib/index.ts computes ${label} (${count} components). Update README.md line 10.`);
		process.exit(1);
	}
	console.log(`README component label matches (${label}).`);
}
