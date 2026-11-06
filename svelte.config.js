import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

export default {
	preprocess: vitePreprocess(),
	kit: {
		// The docs/demo site is fully prerendered for GitHub Pages (served from the truss.ruck.io custom domain, so no `paths.base`).
		// `strict: false` lets the test-only /__harness route stay un-prerendered.
		adapter: adapter({ pages: 'build', assets: 'build', fallback: undefined, precompress: false, strict: false }),
		prerender: { handleHttpError: 'fail', handleMissingId: 'fail' },
		// Workspace packages resolve to source during development of the demo app.
		alias: {
			'@ruckc/truss-ui': 'src/lib/index.ts',
			'@ruckc/truss-ui/*': 'src/lib/*',
			'@ruckc/truss-chart': 'packages/charts/src/lib/index.ts',
			'@ruckc/truss-graph': 'packages/graph/src/lib/index.ts',
			'@ruckc/truss-ol': 'packages/map/src/lib/index.ts'
		}
	}
};
