// Test-only route (see tests/perf-many-tags-341.spec.ts). Not part of the published site.
import type { PageLoad } from './$types';

export const prerender = false;

// In the browser this runs once every module of the route has loaded (`parent()` waits for the layout's), right before SvelteKit
// hydrates: the page's onMount minus this is the hydration alone, without the dev server's module graph (hundreds of requests).
export const load: PageLoad = async ({ parent }) => {
	await parent();
	if (typeof document !== 'undefined') document.documentElement.dataset.loaded = String(performance.now());
};
