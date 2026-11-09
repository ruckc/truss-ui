import { svelte } from '@sveltejs/vite-plugin-svelte';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const abs = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// jsdom smoke tests: proof that the library mounts and opens in a unit-test DOM (see tests-jsdom/).
export default defineConfig({
	plugins: [svelte()],
	resolve: {
		conditions: ['browser'],
		alias: [
			{ find: /^@ruckc\/truss-ui\/testing$/, replacement: abs('./src/lib/testing.ts') },
			{ find: /^@ruckc\/truss-ui$/, replacement: abs('./src/lib/index.ts') },
			{ find: /^#lib$/, replacement: abs('./src/lib/index.ts') }
		]
	},
	test: { environment: 'jsdom', include: ['tests-jsdom/**/*.test.ts'] }
});
