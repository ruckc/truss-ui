#!/usr/bin/env node
/**
 * Stamps one version onto every published package (they release in lockstep) and keeps the lockfile and
 * the cross-package peer ranges consistent. Called by semantic-release; usage: node scripts/set-version.mjs 1.2.3
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const version = process.argv[2];
if (!/^\d+\.\d+\.\d+$/.test(version ?? '')) {
	console.error(`usage: set-version.mjs <x.y.z>  (got ${JSON.stringify(version)})`);
	process.exit(1);
}
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
// Every package moves in lockstep, including packages/network. @ruckc/truss-network ships outside npm for now (the owner's decision), so it is
// left out of the publishCmd in .releaserc.json and the installable check in .github/workflows/ci.yml; to publish it, add
// `--workspace packages/network` to that publishCmd and `truss-network` to that check's list.
const dirs = ['.', 'packages/charts', 'packages/graph', 'packages/map', 'packages/markdown', 'packages/chat', 'packages/code', 'packages/pdf', 'packages/network'];
const indents = new Map();
const read = (p) => {
	const text = readFileSync(join(root, p), 'utf8');
	indents.set(p, /^\t/m.test(text) ? '\t' : (text.match(/^( +)"/m)?.[1] ?? '  ')); // keep each file's own indentation: tiny diffs
	return JSON.parse(text);
};
const write = (p, o) => writeFileSync(join(root, p), JSON.stringify(o, null, indents.get(p) ?? '\t') + '\n');

for (const d of dirs) {
	const file = join(d, 'package.json');
	const pkg = read(file);
	pkg.version = version;
	// add-ons import core exports added in the same lockstep release (readColorTokens, longPress, …): require at least this core,
	// so a newer add-on beside an older core is an npm peer warning instead of a missing-export error at runtime
	if (pkg.peerDependencies?.['@ruckc/truss-ui']) pkg.peerDependencies['@ruckc/truss-ui'] = `^${version}`;
	if (pkg.dependencies?.['@ruckc/truss-markdown']) pkg.dependencies['@ruckc/truss-markdown'] = `^${version}`; // chat needs exactly this release of markdown
	write(file, pkg);
}

const lock = read('package-lock.json');
for (const d of dirs) {
	const key = d === '.' ? '' : d;
	const entry = lock.packages?.[key];
	if (!entry) continue;
	entry.version = version;
	if (entry.dependencies?.['@ruckc/truss-markdown']) entry.dependencies['@ruckc/truss-markdown'] = `^${version}`;
	if (entry.peerDependencies?.['@ruckc/truss-ui']) entry.peerDependencies['@ruckc/truss-ui'] = `^${version}`;
}
if (lock.version) lock.version = version;
write('package-lock.json', lock);
console.log(`set ${dirs.length} packages to ${version}`);
