import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';

// A consumer rendering `{#each items as item}<Card ...>` as Grid children reported wrong cards after filtering/removing.
// These tests pin that keyed and unkeyed each both keep every card's title, image and link in step with its data.
type Card = { title: string; href: string | null; src: string | null; hasImg: boolean };
const read = (page: Page) =>
	page.evaluate(() =>
		[...document.querySelectorAll('[data-testid="cards"] [data-testid^="card-"]')].map((c) => ({
			title: c.querySelector('[data-title]')!.textContent!,
			href: c.querySelector('a.lnk')?.getAttribute('href') ?? null,
			src: c.querySelector('img')?.getAttribute('src') ?? null,
			hasImg: !!c.querySelector('img')
		}))
	) as Promise<Card[]>;

const PX = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=#';
const data = [
	{ title: 'Apple pie', href: '/recipes/1', tag: 'a' },
	{ title: 'Banana bread', href: '/recipes/2', tag: 'b' },
	{ title: 'Cherry tart', href: '/recipes/3', tag: 'c' },
	{ title: 'Date cake', href: '/recipes/4', tag: null }
];
const expected = (rows: typeof data) => rows.map((r) => ({ title: r.title, href: r.href, hasImg: !!r.tag, src: r.tag ? PX + r.tag : null }));
const without2 = data.filter((r) => r.href !== '/recipes/2');

for (const keyed of [false, true]) {
	test.describe(keyed ? 'keyed each' : 'unkeyed each', () => {
		test('removing the middle item and filtering keep titles, images and links in step with the data', async ({ h }) => {
			await h.mount('CardEach', { keyed }, { width: 900 });
			const page = h.page;
			expect(await read(page)).toEqual(expected(data));
			await page.getByTestId('rm2').click();
			await expect.poll(() => read(page)).toEqual(expected(without2));
			await page.getByTestId('q').fill('tart');
			await expect.poll(() => read(page)).toEqual(expected([data[2]]));
			await page.getByTestId('q').fill('');
			await expect.poll(() => read(page)).toEqual(expected(without2));
			await page.getByTestId('q').fill('cake');
			await expect.poll(() => read(page)).toEqual(expected([data[3]]));
		});

		test('archiving via the MenuButton removes that card only', async ({ h }) => {
			await h.mount('CardEach', { keyed }, { width: 900 });
			const page = h.page;
			await page.getByRole('button', { name: 'More actions for Banana bread' }).click();
			await page.getByRole('menuitem', { name: 'Archive' }).click();
			await expect.poll(() => read(page)).toEqual(expected(without2));
			await expect(page.getByRole('menu')).toHaveCount(0);
		});

		test('a MenuButton left open on the removed card does not leak onto its neighbour', async ({ h }) => {
			await h.mount('CardEach', { keyed }, { width: 900 });
			const page = h.page;
			await page.getByRole('button', { name: 'More actions for Banana bread' }).click();
			await expect(page.getByRole('menu')).toBeVisible();
			await page.getByTestId('rm2').evaluate((b: HTMLElement) => b.click());
			await expect.poll(() => read(page)).toEqual(expected(without2));
			await expect(page.locator('[aria-haspopup="menu"][aria-expanded="true"]')).toHaveCount(0);
			await expect(page.getByRole('menu')).toHaveCount(0);
		});

		test('an icon-only Button tooltip showing on the removed card is gone, and none appears on a neighbour', async ({ h }) => {
			await h.mount('CardEach', { keyed }, { width: 900 });
			const page = h.page;
			await page.getByRole('button', { name: 'Add Banana bread to plan' }).focus();
			await expect(page.getByRole('tooltip')).toHaveText('Add Banana bread to plan');
			await page.getByTestId('rm2').evaluate((b: HTMLElement) => b.click());
			await expect.poll(() => read(page)).toEqual(expected(without2));
			// keyed: the focused button went with its card. Unkeyed: the instance (and its focus) is reused for the next item, and the tip must name that item, not the removed one.
			if (keyed) await expect(page.getByRole('tooltip')).toHaveCount(0);
			else await expect(page.getByRole('tooltip')).toHaveText('Add Cherry tart to plan');
		});

		test('an Image whose src changes in place shows the new src and settles', async ({ h }) => {
			await h.mount('CardEach', { keyed }, { width: 900 });
			const page = h.page;
			await page.getByTestId('swap1').click();
			await expect.poll(async () => (await read(page))[0].src).toBe(PX + 'z');
			await expect(page.locator('[data-testid="card-1"] .im')).not.toHaveAttribute('data-state', 'loading');
		});

		test('with selecting on, cards are not links and checkboxes follow their item', async ({ h }) => {
			await h.mount('CardEach', { keyed, selecting: true }, { width: 900 });
			const page = h.page;
			await page.getByRole('checkbox', { name: 'Select Banana bread' }).click();
			await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(1);
			await page.getByTestId('rm2').click();
			await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(0);
			expect((await read(page)).map((c) => c.href)).toEqual([null, null, null]);
		});
	});
}
