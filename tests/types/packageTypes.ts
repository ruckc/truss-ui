// Type-level checks only (never run): `npm run check` fails here when a published signature stops accepting these calls.
import { isSafeUrl } from '@ruckc/truss-markdown';

/** Passed as it is to an array method, as it could be before it took options (#381). */
export const safe: string[] = ['https://a.example'].filter(isSafeUrl);
export const each: boolean[] = ['https://a.example'].map(isSafeUrl);
export const within: boolean = isSafeUrl('/x', { allowRelative: true });
