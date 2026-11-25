// Copies the `reader` section of src/lib/labels.ts into packages/<pkg>/src/lib/labels.ts (the companion packages keep their own copy, like csp.ts).
// `node scripts/sync-labels.mjs` writes them; `--check` fails when a copy differs (CI).
import { readFileSync, writeFileSync } from 'node:fs';

const core = readFileSync('src/lib/labels.ts', 'utf8');
const reader = core.match(/\/\/ <reader>\n[\s\S]*?\/\/ <\/reader>\n/)[0];
const file = `import { getContext } from 'svelte';

// @internal Reader for the translatable built-in strings that \`@ruckc/truss-ui\` configures (\`configureLabels\`, \`setLabels\`).
// A copy of the \`reader\` section of the core's src/lib/labels.ts, like csp.ts: the state is shared through \`Symbol.for\` / \`globalThis\`, so it
// works with any mix of installed copies and needs no import of the core. Do not edit: \`node scripts/sync-labels.mjs\` regenerates it.
// Usage (\`useLabels\`, \`labelFor\`) and the conventions are at the top of the core file.

${reader}`;
const check = process.argv.includes('--check');
let bad = 0;
for (const p of ['charts', 'graph', 'map', 'code', 'markdown', 'chat']) {
	const path = `packages/${p}/src/lib/labels.ts`;
	let cur = '';
	try { cur = readFileSync(path, 'utf8'); } catch { /* new */ }
	if (cur === file) continue;
	if (check) { console.error(`${path} is out of date: run node scripts/sync-labels.mjs`); bad++; } else writeFileSync(path, file);
}
process.exit(bad ? 1 : 0);
