import { test, expect } from './fixtures';

// #276 Breadcrumbs `current={false}` (ancestors only) and `trailing`.
const nav = (h: any) => h.stage.getByRole('navigation', { name: 'Breadcrumb' });

test.describe('Breadcrumbs current={false} (#276)', () => {
	test('every item is a link, nothing is aria-current, the last is not bold', async ({ h }) => {
		await h.mount('Breadcrumbs', { count: 3, max: 5, hrefs: true, current: false });
		const n = nav(h);
		await expect(n.getByRole('link')).toHaveCount(3);
		await expect(n.locator('[aria-current]')).toHaveCount(0);
		await expect(n.getByRole('link', { name: 'Page 3' })).toHaveAttribute('href', '#p2');
		expect(await n.getByRole('link', { name: 'Page 3' }).evaluate((el: HTMLElement) => getComputedStyle(el).fontWeight)).not.toBe('700');
	});

	test('the default still marks the last item as the current page', async ({ h }) => {
		await h.mount('Breadcrumbs', { count: 3, max: 5, hrefs: true });
		await expect(nav(h).locator('[aria-current="page"]')).toHaveText('Page 3');
		await expect(nav(h).getByRole('link')).toHaveCount(2);
	});

	test('the last item is a button or a span by its own props', async ({ h }) => {
		await h.mount('Breadcrumbs', { count: 3, max: 5, handlers: true, current: false });
		await nav(h).getByRole('button', { name: 'Page 3' }).click();
		expect(await h.events('crumb2')).toHaveLength(1);
		await h.mount('Breadcrumbs', { count: 2, max: 5, current: false });
		await expect(nav(h).getByText('Page 2')).toBeVisible();
		await expect(nav(h).getByRole('link')).toHaveCount(0);
		await expect(nav(h).getByRole('button')).toHaveCount(0);
	});

	test('trailing puts a decorative chevron after the last item, outside any link', async ({ h }) => {
		await h.mount('Breadcrumbs', { count: 2, max: 5, hrefs: true, current: false, trailing: true });
		const last = nav(h).locator('li').last();
		await expect(last.locator('a')).toHaveText('Page 2');
		const chev = last.locator(':scope > svg');
		await expect(chev).toHaveCount(1);
		await expect(chev).toHaveAttribute('aria-hidden', 'true');
		await expect(last.locator('a svg')).toHaveCount(0);
		await expect(nav(h).locator('li > svg')).toHaveCount(2);
		await h.mount('Breadcrumbs', { count: 2, max: 5, hrefs: true, current: false });
		await expect(nav(h).locator('li > svg')).toHaveCount(1);
	});

	test('trailing also works after the current item', async ({ h }) => {
		await h.mount('Breadcrumbs', { count: 2, max: 5, trailing: true });
		await expect(nav(h).locator('li[aria-current="page"] > svg[aria-hidden="true"]')).toHaveCount(1);
	});

	test('max counts the menu button in both modes: first crumb, menu, last max-2', async ({ h }) => {
		for (const current of [true, false]) {
			await h.mount('Breadcrumbs', { count: 7, max: 4, hrefs: true, current });
			const n = nav(h);
			const crumbs = (await n.locator('li').allInnerTexts()).filter((t: string) => /Page \d/.test(t));
			expect(crumbs.map((t: string) => t.trim())).toEqual(['Page 1', 'Page 6', 'Page 7']);
			await n.getByRole('button', { name: 'Show hidden path' }).click();
			await expect(h.page.getByRole('menuitem')).toHaveCount(4);
			await h.page.keyboard.press('Escape');
		}
	});

	test('max 2 never repeats the last item in the menu', async ({ h }) => {
		await h.mount('Breadcrumbs', { count: 4, max: 2, hrefs: true, current: false });
		await nav(h).getByRole('button', { name: 'Show hidden path' }).click();
		await expect(h.page.getByRole('menuitem')).toHaveCount(2);
	});

	test('onnavigate and labels still work with current={false}', async ({ h }) => {
		await h.mount('Breadcrumbs', { count: 7, max: 3, hrefs: true, navigate: true, current: false, labels: true });
		await h.stage.getByRole('navigation', { name: 'Fil d’Ariane' }).getByRole('button', { name: 'Afficher le chemin' }).click();
		await h.page.getByRole('menuitem').nth(1).click();
		expect(await h.events('navigate')).toEqual([{ name: 'navigate', args: ['#p2'] }]);
	});

	test('landmark and names: one named nav, a list, no unnamed controls', async ({ h }) => {
		await h.mount('Breadcrumbs', { count: 7, max: 4, hrefs: true, current: false, trailing: true });
		await expect(h.stage.getByRole('navigation')).toHaveCount(1);
		await expect(nav(h).getByRole('list')).toHaveCount(1);
		for (const el of await nav(h).locator('a, button').all()) expect((await el.innerText()) || (await el.getAttribute('aria-label'))).toBeTruthy();
	});
});
