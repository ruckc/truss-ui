import { pairwise, labelOf, type Combo } from '../src/harness/combos';
import { specs } from '../src/harness/specs';

/**
 * All-pairs sample of a component's option space for behavioural tests: every pair of option values
 * appears together in at least one combination, at a fraction of the full matrix size.
 */
export function sample(name: string): Combo[] {
	const s = specs[name];
	if (!s) throw new Error(`No spec for ${name}`);
	return pairwise(s.options, s.where);
}

export const title = (i: number, c: Combo) => `#${i} ${labelOf(c)}`;

/** Honour ONLY=Name1,Name2 in behavioural specs too. */
export const wanted = (name: string) => !process.env.ONLY || process.env.ONLY.split(',').map((s) => s.trim()).includes(name);

export const num = (s: string | null) => (s == null ? NaN : Number(s));
