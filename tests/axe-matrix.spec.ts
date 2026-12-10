import { test, expect, formatAxe, TRUSS_THEME, TRUSS_SCHEME, TRUSS_DENSITY } from './fixtures';
import { labelOf } from '../src/harness/combos';
import { specs } from '../src/harness/specs';
import { sample, inMatrix } from './helpers';
import { knownAxe } from './axe-known';
import { axeSubset, spread } from './axe-subsets';

/**
 * Real axe-core (WCAG 2.x A/AA + best practices) on every harness component, over the all-pairs sample of its option matrix
 * (the same sample the behavioural specs use). A component with entries in axe-known.ts is checked in one test over all its
 * combinations instead: nothing outside the list may fire, and every listed rule must still fire somewhere, so a fixed
 * violation has to leave the list (under a TRUSS_THEME, TRUSS_SCHEME=dark or a TRUSS_DENSITY only the first half applies: the list
 * describes classic in light at default density, and a theme, dark or compact may avoid a listed violation).
 * Narrow with ONLY=Button,Select (comma separated), or run a named subset with AXE_SUBSET=gate (tests/axe-subsets.ts: the per-theme
 * CI gate, a few spread combinations of ~36 components); ONLY narrows a subset further. On a branch CI narrows it to the components
 * the change can affect with MATRIX_ONLY (tests/helpers.ts, #365).
 */
const subset = axeSubset();
if (subset) for (const n of subset.components) if (!specs[n]) throw new Error(`axe-subsets.ts names ${n}, which is not a harness component`);
for (const name of Object.keys(specs)) {
	if (!inMatrix(name) || (subset && !subset.components.includes(name))) continue;
	const all = sample(name);
	const combos = subset?.maxCombos ? spread(all, subset.maxCombos) : all;
	const known = knownAxe[name] ?? [];
	const allow = known.map((k) => k.rule);
	if (known.length === 0) {
		test.describe(`${name} (${combos.length}${combos === all ? '' : ` of ${all.length}`} sampled)`, () => {
			for (const [i, combo] of combos.entries()) {
				test(`#${i} ${labelOf(combo)}`, async ({ h }) => {
					await h.mount(name, combo);
					const found = await h.axe();
					expect(found, `axe-core violations:\n${formatAxe(found)}\n`).toEqual([]);
				});
			}
		});
	} else {
		test(`${name}: only the known axe rules (${allow.join(', ')}) fire, and each still does`, async ({ h }) => {
			test.setTimeout(180_000);
			const seen = new Set<string>();
			const unexpected: string[] = [];
			for (const combo of combos) {
				await h.mount(name, combo);
				for (const v of await h.axe()) {
					seen.add(v.id);
					if (!allow.includes(v.id)) unexpected.push(`#${labelOf(combo)}\n${formatAxe([v])}`);
				}
			}
			// the list is about classic, light, default density: a theme, dark or compact may happen to avoid a known violation (bigger
			// controls clear target-size, dimmed rows keep 4.5:1 on a dark surface), which is fine; and a subset samples too few
			// combinations to promise that every listed rule still fires
			const checkGone = !TRUSS_THEME && TRUSS_SCHEME !== 'dark' && !TRUSS_DENSITY && combos === all;
			// a listed rule can belong to content that arrives late (a rendered PDF page, streamed reasoning text): on a slow runner the
			// first scan comes too early, so before calling a rule gone, look again with time to settle (only runs while one is missing)
			for (const combo of checkGone ? combos : []) {
				if (allow.every((r) => seen.has(r))) break;
				await h.mount(name, combo);
				await h.page.waitForTimeout(3000);
				for (const v of await h.axe()) {
					seen.add(v.id);
					if (!allow.includes(v.id)) unexpected.push(`#${labelOf(combo)} (settled)\n${formatAxe([v])}`);
				}
			}
			expect(unexpected, `axe-core violations not in the known list:\n${unexpected.join('\n')}\n`).toEqual([]);
			if (checkGone) expect(allow.filter((r) => !seen.has(r)), 'listed in axe-known.ts but no longer occurs: remove it').toEqual([]);
		});
	}
}
