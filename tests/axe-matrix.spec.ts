import { test, expect, formatAxe, TRUSS_THEME } from './fixtures';
import { labelOf } from '../src/harness/combos';
import { specs } from '../src/harness/specs';
import { sample, wanted } from './helpers';
import { knownAxe } from './axe-known';

/**
 * Real axe-core (WCAG 2.x A/AA + best practices) on every harness component, over the all-pairs sample of its option matrix
 * (the same sample the behavioural specs use). A component with entries in axe-known.ts is checked in one test over all its
 * combinations instead: nothing outside the list may fire, and every listed rule must still fire somewhere, so a fixed
 * violation has to leave the list (under a TRUSS_THEME only the first half applies: a theme may fix a listed violation).
 * Narrow with ONLY=Button,Select (comma separated).
 */
for (const name of Object.keys(specs)) {
	if (!wanted(name)) continue;
	const combos = sample(name);
	const known = knownAxe[name] ?? [];
	const allow = known.map((k) => k.rule);
	if (known.length === 0) {
		test.describe(`${name} (${combos.length} sampled)`, () => {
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
			expect(unexpected, `axe-core violations not in the known list:\n${unexpected.join('\n')}\n`).toEqual([]);
			// the list is about classic: a theme may happen to avoid a known violation (bigger controls clear target-size), which is fine
			if (!TRUSS_THEME) expect(allow.filter((r) => !seen.has(r)), 'listed in axe-known.ts but no longer occurs: remove it').toEqual([]);
		});
	}
}
