import { test, expect } from './fixtures';

// ───────────────────────────── softshop's page: tall Panel / MergeView / DiffFiles inside a scrolling flex body (#159)
test.describe('tall children of a scrolling flex column are not clipped (#159)', () => {
	for (const [name, combo] of [
		['min-height: 0 on the chain', {}],
		['collapsible Panel', { collapsible: true }],
		['no min-height: 0 anywhere', { minHeight0: false }]
	] as const)
		test(name, async ({ h }) => {
			await h.mount('ScreenFlex', combo);
			const m = await h.stage.getByTestId('body').evaluate((body) => {
				const kids = [...body.children] as HTMLElement[];
				const clip = (e: Element) => ({ h: e.getBoundingClientRect().height, sh: e.scrollHeight, ch: e.clientHeight });
				return {
					body: clip(body),
					kids: kids.map((k) => ({ ...clip(k), shrink: getComputedStyle(k).flexShrink })),
					mv: clip(body.querySelector('.mv')!),
					df: clip(body.querySelector('.df')!),
					dv: clip(body.querySelector(':scope > .dv')!)
				};
			});
			for (const k of m.kids) expect(k.ch).toBeGreaterThanOrEqual(k.sh - 1); // nothing is cut off inside it
			expect(m.mv.h).toBeGreaterThanOrEqual(m.mv.sh - 1);
			expect(m.df.h).toBeGreaterThanOrEqual(m.df.sh - 1);
			expect(m.dv.h).toBeGreaterThanOrEqual(m.dv.sh - 1);
			if ((combo as { minHeight0?: boolean }).minHeight0 === false) return; // the host never constrained the column: the page overflows, nothing scrolls
			expect(m.body.sh).toBeGreaterThan(m.body.ch); // the column scrolls instead
			await h.stage.getByTestId('body').evaluate((e) => (e.scrollTop = e.scrollHeight));
			await expect(h.stage.locator(':scope .dv >> nth=-1')).toBeInViewport({ ratio: 0.2 });
		});
});
