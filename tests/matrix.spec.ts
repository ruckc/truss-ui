import { test, expect } from './fixtures';
import { combosOf, labelOf } from '../src/harness/combos';
import { specs } from '../src/harness/specs';
import { inMatrix } from './helpers';

/**
 * The matrix: every component, in every enumerated combination of its optional features, must
 *  1. mount and render something,
 *  2. satisfy the structure/accessibility audit (names, ARIA references, unique ids, no hidden focusables…),
 *  3. produce no console errors or Svelte warnings (enforced by the `h` fixture).
 * Narrow with ONLY=Button,Select (comma separated; CI narrows a branch with MATRIX_ONLY, see tests/helpers.ts).
 */

for (const [name, spec] of Object.entries(specs)) {
	if (!inMatrix(name)) continue;
	const combos = combosOf(spec);
	test.describe(`${name} (${combos.length} combinations)`, () => {
		for (const [i, combo] of combos.entries()) {
			test(`#${i} ${labelOf(combo)}`, async ({ h }) => {
				await h.mount(name, combo);
				const rendered = await h.stage.evaluate((el) => el.querySelectorAll('*').length);
				expect(rendered, 'rendered something').toBeGreaterThan(0);
				expect(await h.audit()).toEqual([]);
			});
		}
	});
}
