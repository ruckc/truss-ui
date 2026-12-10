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

/**
 * The specs that loop over every harness component (matrix, axe-matrix) also honour MATRIX_ONLY=Name1,Name2: CI sets it on a branch
 * to the components the change can affect (scripts/impacted-tests.mjs, #365). It is not ONLY, which ~100 behavioural specs honour
 * too: a spec that runs because it changed, or because it cannot be mapped, must not lose its tests to the narrowing.
 */
export const inMatrix = (name: string) => wanted(name) && (!process.env.MATRIX_ONLY || process.env.MATRIX_ONLY.split(',').map((s) => s.trim()).includes(name));

export const num = (s: string | null) => (s == null ? NaN : Number(s));

/**
 * A mounted DataTable's measured geometry: one record row's height, the header's, and the scroll viewport's. Specs derive offsets
 * from these instead of assuming classic's 32px rows / 28px header (#294: a theme or density sets its own --tr-row-h).
 */
export const tableMetrics = (scope: import('@playwright/test').Locator) =>
	scope.locator('.tr-table-wrap').first().evaluate((w) => ({
		row: w.querySelector('tbody tr[data-index]')!.getBoundingClientRect().height,
		head: w.querySelector('thead')!.getBoundingClientRect().height,
		view: w.clientHeight
	}));
