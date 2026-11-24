import type { Handle } from '@sveltejs/kit/hooks';

/**
 * Test-only: the /__csp route is served with a strict Content-Security-Policy (`style-src 'self' 'nonce-…'`, no 'unsafe-inline'),
 * see tests/csp-251.spec.ts. Every other route is untouched.
 */
export const handle: Handle = async ({ event, resolve }) => {
	// any page can be tried under the strict policy with `?__csp` (its nonce is not passed to the components, so only the nonce-less behaviour shows)
	if (!event.url.pathname.startsWith('/__csp') && !event.url.searchParams.has('__csp')) return resolve(event);
	const nonce = crypto.randomUUID().replace(/-/g, '');
	event.locals.nonce = nonce;
	const res = await resolve(event, {
		// the bootstrap <script> SvelteKit inlines also needs the nonce under a strict script-src
		transformPageChunk: ({ html }) => html.replace(/<(script|style)(?![^>]*\bnonce=)/g, `<$1 nonce="${nonce}"`).replace('<div style="display: contents">', '<div class="tr-csp-root">')
	});
	res.headers.set('Content-Security-Policy', `default-src 'self'; script-src 'self' 'nonce-${nonce}'; style-src 'self' 'nonce-${nonce}'; connect-src 'self' ws: wss:; img-src 'self' data: blob:; font-src 'self' data:; worker-src 'self' blob:`);
	return res;
};
