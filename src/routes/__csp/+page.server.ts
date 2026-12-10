import type { PageServerLoad } from './$types';

// `?meta` leaves the nonce out of the component tree, so the client has to read it from the <meta property="csp-nonce"> tag
export const load: PageServerLoad = ({ locals, url }) => ({ nonce: locals.nonce, meta: url.searchParams.has('meta'), max: url.searchParams.has('max') });
