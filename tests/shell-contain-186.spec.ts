import { test, expect } from './fixtures';

// #186: absolutely positioned descendants of Shell's scroll containers (e.g. Link's visually-hidden span) must not stretch the page.
test.describe('Shell containment (#186)', () => {
	test('page does not scroll when main holds far-down external links; link name keeps "(opens in new tab)"', async ({ h }) => {
		await h.page.setViewportSize({ width: 1440, height: 900 });
		await h.mount('Shell', { bare: true, links: 40 });
		await h.page.evaluate(() => { const s = document.getElementById('stage')!; s.style.cssText = 'padding:0;width:100%;min-height:0'; });
		const m = await h.page.evaluate(() => {
			const se = document.scrollingElement!;
			const main = document.querySelector('main')!;
			return { sh: se.scrollHeight, ih: innerHeight, mainScrolls: main.scrollHeight > main.clientHeight };
		});
		expect(m.sh).toBeLessThanOrEqual(m.ih);
		expect(m.mainScrolls).toBe(true);
		const link = h.page.getByRole('link', { name: 'Ext 39 (opens in new tab)' });
		await link.scrollIntoViewIfNeeded();
		await expect(link).toBeVisible();
	});
});
