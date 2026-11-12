import { test, expect } from './fixtures';

// #160: the collapsed Sidebar showed a horizontal scrollbar (40px items in a 39px content box, overflow-x computed as auto).
test.describe('collapsed Sidebar', () => {
	for (const combo of [{ collapsed: true }, { collapsed: true, headings: true, children: true, badges: true }]) {
		test(`has no horizontal overflow ${JSON.stringify(combo)}`, async ({ h }) => {
			await h.mount('Sidebar', combo);
			const list = h.stage.locator('nav.sb > ul');
			const m = await list.evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth, ox: getComputedStyle(el).overflowX, oy: getComputedStyle(el).overflowY }));
			expect(m.sw).toBeLessThanOrEqual(m.cw);
			expect(m.ox).toBe('hidden');
			expect(m.oy).toBe('auto');
			// every item fits inside the list's content box
			const fits = await list.evaluate((el) => {
				const r = el.getBoundingClientRect();
				return [...el.querySelectorAll('.item')].every((i) => { const b = i.getBoundingClientRect(); return b.left >= r.left - 0.5 && b.right <= r.right + 0.5; });
			});
			expect(fits).toBe(true);
		});
	}

	test('still scrolls vertically when the items overflow its height', async ({ h }) => {
		await h.mount('Sidebar', { collapsed: true, headings: true, children: true });
		await h.stage.locator('nav.sb').evaluate((el: HTMLElement) => { el.style.height = '120px'; });
		const list = h.stage.locator('nav.sb > ul');
		const m = await list.evaluate((el) => ({ sh: el.scrollHeight, ch: el.clientHeight }));
		expect(m.sh).toBeGreaterThan(m.ch);
		await list.evaluate((el) => el.scrollTo(0, 999));
		expect(await list.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
	});
});
