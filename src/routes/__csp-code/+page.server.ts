import type { PageServerLoad } from './$types';

// `?overlays` mounts the editor with every overlay Monaco renders turned on (whitespace, guides, bracket pairs) and a longer text (#296)
// `?meta` leaves the nonce out of the component tree, so the editors have to read it from the <meta property="csp-nonce"> tag
export const load: PageServerLoad = ({ locals, url }) => ({ nonce: locals.nonce, meta: url.searchParams.has('meta'), overlays: url.searchParams.has('overlays') });
