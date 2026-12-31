import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { sveltekit } from '@sveltejs/kit/vite';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { lazyBuilders } from './scripts/lazy-builders.mjs';

const abs = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
	// agent worktrees live under .claude/: never let their file churn reload the dev server under test
	server: { watch: { ignored: ['**/.claude/**'] } },
	resolve: {
		// Workspace packages resolve to their source while developing the demo app (mirrored in tsconfig `paths`).
		alias: [
			{ find: /^@ruckc\/truss-ui$/, replacement: abs('./src/lib/index.ts') },
			{ find: /^@ruckc\/truss-ui\/styles\.css$/, replacement: abs('./src/lib/styles/index.css') },
			{ find: /^@ruckc\/truss-ui\/(tokens|fonts|base)\.css$/, replacement: abs('./src/lib/styles') + '/$1.css' },
			{ find: /^@ruckc\/truss-ui\/(.*)$/, replacement: abs('./src/lib') + '/$1' },
			{ find: /^@ruckc\/truss-chart$/, replacement: abs('./packages/charts/src/lib/index.ts') },
			{ find: /^@ruckc\/truss-graph$/, replacement: abs('./packages/graph/src/lib/index.ts') },
			{ find: /^@ruckc\/truss-ol$/, replacement: abs('./packages/map/src/lib/index.ts') },
			{ find: /^@ruckc\/truss-ol\/ol-style$/, replacement: abs('./packages/map/src/lib/ol-style.ts') },
			{ find: /^@ruckc\/truss-code$/, replacement: abs('./packages/code/src/lib/index.ts') },
			{ find: /^@ruckc\/truss-markdown$/, replacement: abs('./packages/markdown/src/lib/index.ts') },
			{ find: /^@ruckc\/truss-markdown\/math$/, replacement: abs('./packages/markdown/src/lib/math.ts') },
			{ find: /^@ruckc\/truss-markdown\/editor$/, replacement: abs('./packages/markdown/src/lib/editor.ts') },
			{ find: /^@ruckc\/truss-chat$/, replacement: abs('./packages/chat/src/lib/index.ts') },
			{ find: /^@ruckc\/truss-pdf$/, replacement: abs('./packages/pdf/src/lib/index.ts') },
			{ find: /^@ruckc\/truss-network$/, replacement: abs('./packages/network/src/lib/index.ts') }
		]
	},
	plugins: [
		lazyBuilders(),
		sveltekit({
			preprocess: vitePreprocess(),
			// The docs/demo site is fully prerendered for GitHub Pages (served from the truss.ruck.io custom domain, so no `paths.base`).
			// `strict: false` lets the test-only /__harness route stay un-prerendered.
			adapter: adapter({
				pages: 'build',
				assets: 'build',
				fallback: undefined,
				precompress: false,
				strict: false
			}),
			prerender: { handleHttpError: 'fail', handleMissingId: 'fail' }
		})
	]
});
