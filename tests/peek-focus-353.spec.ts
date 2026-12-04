import { test, expect } from './fixtures';
import type { Harness } from './fixtures';

// #353: Escape restores focus only to a rendered, focusable rail item; a hidden match gives way to the row's link, then the next candidate / first item.

const PROPS = { props: { peekDelays: { open: 40, close: 5000 } } };

async function openPeek(h: Harness) {
	const b = (await h.stage.locator('div.sb').first().boundingBox())!;
	await h.page.mouse.move(b.x + b.width / 2, b.y + 150);
	await expect(h.stage.locator('div.peek')).toBeVisible();
}

const active = (h: Harness) => h.page.evaluate(() => ({ body: document.activeElement === document.body, href: document.activeElement?.getAttribute('href') }));

test.describe('#353 peek focus restore', () => {
	test.afterEach(async ({ h }) => {
		await h.page.mouse.move(1090, 890);
	});

	test('Escape from a row action hidden in the rail focuses that row link, not body', async ({ h }) => {
		await h.mount('PeekFollowups', { host: 'shell', content: 'rows' }, PROPS);
		await openPeek(h);
		await h.stage.locator('div.peek').getByTestId('act2').focus();
		await h.page.keyboard.press('Escape');
		await expect(h.stage.locator('div.peek')).toHaveCount(0);
		expect(await active(h)).toEqual({ body: false, href: '#row2' });
	});

	test('with no row link, focus goes to the first item, never body', async ({ h }) => {
		await h.mount('PeekFollowups', { host: 'shell', content: 'rows' }, PROPS);
		await openPeek(h);
		await h.stage.locator('div.peek').getByTestId('act3').focus();
		await h.page.keyboard.press('Escape');
		await expect(h.stage.locator('div.peek')).toHaveCount(0);
		expect(await active(h)).toEqual({ body: false, href: '#row1' });
	});

	test('a visible match still gets focus (the row link itself)', async ({ h }) => {
		await h.mount('PeekFollowups', { host: 'shell', content: 'rows' }, PROPS);
		await openPeek(h);
		await h.stage.locator('div.peek').locator('a[href="#row1"]').focus();
		await h.page.keyboard.press('Escape');
		await expect(h.stage.locator('div.peek')).toHaveCount(0);
		expect(await active(h)).toEqual({ body: false, href: '#row1' });
	});

	test('keyboard focus on a rail link opens the peek and focus moves into the overlay', async ({ h }) => {
		await h.mount('PeekFollowups', { host: 'shell', content: 'rows' }, PROPS);
		await h.page.keyboard.press('Tab');
		await h.page.keyboard.press('Tab');
		await expect(h.stage.locator('div.peek')).toBeVisible();
		expect((await active(h)).body).toBe(false);
	});
});
