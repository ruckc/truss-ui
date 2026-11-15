import { svelte } from '@sveltejs/vite-plugin-svelte';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const abs = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// Same as vitest.config.ts but with Svelte's `experimental.async` on, so `$derived(await ...)` and async reconciliation
// (a keyed each over a list that an awaited derived replaces) run the way an async-mode consumer runs them.
export default defineConfig({
	plugins: [svelte({ compilerOptions: { experimental: { async: true } } })],
	resolve: {
		conditions: ['browser'],
		alias: [
			{ find: /^@ruckc\/truss-ui$/, replacement: abs('./src/lib/index.ts') },
			{ find: /^#lib$/, replacement: abs('./src/lib/index.ts') }
		]
	},
	test: { environment: 'jsdom', include: ['tests-jsdom-async/**/*.test.ts'] }
});
