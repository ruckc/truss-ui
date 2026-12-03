import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => ({ nonce: locals.nonce });
