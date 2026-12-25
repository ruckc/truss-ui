import { test, expect } from './fixtures';

// #415: Timeline titles as links (`href` per item) and a `title` snippet for custom titles.

test.describe('Timeline title links (#415)', () => {
	test('an item with href renders its title as a link; items without stay plain text', async ({ h }) => {
		await h.mount('Timeline', { count: 3, links: true, icons: true, descriptions: true });
		const lis = h.stage.locator('ol.tl > li');
		await expect(lis.nth(0).getByRole('link', { name: 'Event 1' })).toHaveAttribute('href', '#event-1');
		await expect(lis.nth(1).getByRole('link')).toHaveCount(0);
		await expect(lis.nth(1).locator('.t')).toHaveText('Event 2');
		await expect(lis.nth(2).getByRole('link', { name: 'Event 3' })).toHaveAttribute('href', '#event-3');
		// the link is inside the title, so the layout is the same as a plain title
		await expect(lis.nth(0).locator('.t > a.tl-link')).toHaveCount(1);
		expect(await h.audit()).toEqual([]);
		expect(await h.axe()).toEqual([]);
	});

	for (const theme of ['light', 'dark'] as const)
		test(`the link has the theme's focus ring on keyboard focus and is distinguishable from plain text (${theme})`, async ({ h }) => {
			await h.theme(theme);
			await h.mount('Timeline', { count: 3, links: true });
			const a = h.stage.getByRole('link', { name: 'Event 1' });
			const ring = () => a.evaluate((e) => getComputedStyle(e).boxShadow);
			expect(await ring()).toBe('none');
			await h.page.keyboard.press('Tab');
			await expect(a).toBeFocused();
			await expect.poll(ring).not.toBe('none');
			const [link, plain] = await Promise.all([a.evaluate((e) => getComputedStyle(e).color), h.stage.locator('ol.tl > li').nth(1).locator('.t').evaluate((e) => getComputedStyle(e).color)]);
			expect(link).not.toBe(plain);
			expect(await h.axe()).toEqual([]);
		});

	test('the title snippet replaces the title text, inside the link when there is an href', async ({ h }) => {
		await h.mount('Timeline', { count: 2, links: true, titleSnippet: true });
		const first = h.stage.locator('ol.tl > li').nth(0);
		await expect(first.locator('a.tl-link [data-testid="tl-title"]')).toHaveText('Event 1 (t0)');
		await expect(first.getByRole('link')).toHaveAccessibleName('Event 1 (t0)');
		const second = h.stage.locator('ol.tl > li').nth(1);
		await expect(second.locator('.t [data-testid="tl-title"]')).toHaveText('Event 2 (t1)');
		await expect(second.getByRole('link')).toHaveCount(0);
	});

	test('without href or a title snippet the markup is as before', async ({ h }) => {
		await h.mount('Timeline', { count: 2 });
		await expect(h.stage.getByRole('link')).toHaveCount(0);
		await expect(h.stage.locator('ol.tl .t')).toHaveText(['Event 1', 'Event 2']);
		expect(await h.stage.locator('ol.tl .t').first().evaluate((e) => e.children.length)).toBe(0);
	});
});
