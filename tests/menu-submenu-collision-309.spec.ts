import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

// #309: a nested submenu opens on whichever side fits and stays inside the viewport.
const sub = (p: Page) => p.getByRole('menu', { name: 'Theme' });
const rectOf = async (p: Page) => (await p.locator('.sub').first().boundingBox())!;
async function expectInside(p: Page) {
	const vp = p.viewportSize()!, r = await rectOf(p);
	expect(r.x).toBeGreaterThanOrEqual(0);
	expect(r.y).toBeGreaterThanOrEqual(0);
	expect(r.x + r.width).toBeLessThanOrEqual(vp.width);
	expect(r.y + r.height).toBeLessThanOrEqual(vp.height);
}
async function openTheme(p: Page, how: 'hover' | 'click' = 'click') {
	await p.getByTestId('mb').click();
	const item = p.getByRole('menuitem', { name: 'Theme' });
	if (how === 'click') await item.click();
	else { // a clamped submenu covers its item, so move the pointer onto it instead of a hit-tested hover
		const b = (await item.boundingBox())!;
		await p.mouse.move(b.x + 10, b.y + b.height / 2);
	}
	await expect(sub(p)).toBeVisible();
	return item;
}

test.describe('Submenu collision (#309)', () => {
	for (const width of [390, 820, 1440]) {
		test(`top-right align="end" menu: the submenu is inside the viewport at ${width}px`, async ({ h }) => {
			await h.page.setViewportSize({ width, height: 700 });
			await h.mount('MenuSubCollision', { corner: 'top-right' });
			await openTheme(h.page);
			await expectInside(h.page);
		});
	}

	test('with room on the left the submenu flips beside its parent instead of overlapping it', async ({ h }) => {
		await h.page.setViewportSize({ width: 820, height: 700 });
		await h.mount('MenuSubCollision', { corner: 'top-right' });
		const item = await openTheme(h.page);
		const li = (await item.boundingBox())!, r = await rectOf(h.page);
		expect(r.x + r.width).toBeLessThanOrEqual(li.x + 1);
	});

	test('a menu at the left edge opens its submenu to the right', async ({ h }) => {
		await h.mount('MenuSubCollision', { corner: 'top-left' });
		const item = await openTheme(h.page, 'hover');
		const li = (await item.boundingBox())!, r = await rectOf(h.page);
		expect(r.x).toBeGreaterThanOrEqual(li.x + li.width);
		await expectInside(h.page);
	});

	test('near the bottom edge the submenu stays inside', async ({ h }) => {
		await h.page.setViewportSize({ width: 820, height: 230 });
		await h.mount('MenuSubCollision', { corner: 'bottom-left' });
		await openTheme(h.page);
		await expectInside(h.page);
	});

	test('bottom-right corner on a phone: inside both ways', async ({ h }) => {
		await h.page.setViewportSize({ width: 390, height: 230 });
		await h.mount('MenuSubCollision', { corner: 'bottom-right' });
		await openTheme(h.page);
		await expectInside(h.page);
	});

	test('when neither side fits the submenu is clamped inside the viewport', async ({ h }) => {
		await h.page.setViewportSize({ width: 250, height: 700 });
		await h.mount('MenuSubCollision', { corner: 'top-right' });
		await openTheme(h.page, 'hover');
		await expectInside(h.page);
	});

	test('when neither the left nor the right side fits, and the viewport is short, it is clamped both ways', async ({ h }) => {
		await h.page.setViewportSize({ width: 250, height: 160 });
		await h.mount('MenuSubCollision', { corner: 'bottom-left' });
		await openTheme(h.page, 'hover');
		await expectInside(h.page);
	});

	test('keyboard: ArrowRight opens and focuses the submenu, ArrowLeft closes it and refocuses the item', async ({ h }) => {
		await h.page.setViewportSize({ width: 820, height: 700 });
		await h.mount('MenuSubCollision', { corner: 'top-right' });
		await h.page.getByTestId('mb').click();
		await h.page.keyboard.press('ArrowDown');
		await expect(h.page.getByRole('menuitem', { name: 'Theme' })).toBeFocused();
		await h.page.keyboard.press('ArrowRight');
		await expect(h.page.getByRole('menuitem', { name: 'System' })).toBeFocused();
		await expectInside(h.page);
		await h.page.keyboard.press('ArrowLeft');
		await expect(sub(h.page)).toHaveCount(0);
		await expect(h.page.getByRole('menuitem', { name: 'Theme' })).toBeFocused();
	});
});
