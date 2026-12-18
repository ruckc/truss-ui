import { test, expect } from './fixtures';

/**
 * #393: what each MarkdownEditor command does to a text (src/harness/markdown-edit-cases.ts), run in the page: the same cases as
 * tests-jsdom/markdown-edit-393.test.ts, here so that they count for the coverage of packages/markdown/src/lib/edit.ts.
 */
test('MarkdownEditor edits (#393): every case, the round trips and the fuzz, in the browser', async ({ h }) => {
	test.setTimeout(120_000);
	const r = await h.page.evaluate(async () => {
		const load = new Function('u', 'return import(u)') as (u: string) => Promise<any>;
		const m = await load('/src/harness/markdown-edit-cases.ts');
		return {
			wrong: m.CASES.map(([c, before, after, math]: [string, string, string | null, boolean]) => [c, before, after, m.run(c, before, math)]).filter((x: unknown[]) => x[2] !== x[3]),
			count: m.CASES.length,
			round: m.roundTrip(),
			fuzz: [m.fuzz(false), m.fuzz(true)]
		};
	});
	expect(r.count).toBeGreaterThan(100);
	expect(r.wrong).toEqual([]);
	expect(r.round).toEqual([]);
	for (const f of r.fuzz) {
		expect(f.failures).toEqual([]);
		expect(f.runs).toBeGreaterThan(500);
		expect(f.idle / f.runs).toBeLessThan(0.1);
	}
});
