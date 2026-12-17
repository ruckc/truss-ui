// Type-checks the Button wrappers (and wrappers of the chart package) the way a consumer sees them: against the packaged dist .d.ts (`npm run check:consumer` packages first).
// The "union type that is too complex to represent" error (#259) only shows from the .d.ts, not from source.
import { spawnSync } from 'node:child_process';
const r = spawnSync('npx', ['svelte-check', '--workspace', 'scripts/consumer-types', '--tsconfig', './tsconfig.json', '--fail-on-warnings'], { stdio: 'inherit' });
process.exit(r.status ?? 1);
