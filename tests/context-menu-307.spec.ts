import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

// #307: ContextMenu without children is opened only with open(x, y, target?); it renders no trigger wrapper.
const menu = (p: Page) => p.getByRole('menu', { name: 'Bare' });

test.describe('ContextMenu without children (#307)', () => {
	test('renders nothing in the trigger place and attaches no listeners', async ({ h }) => {
		await h.mount('ContextMenuBare');
		await expect(h.page.locator('.cm')).toHaveCount(0);
		await expect(h.page.locator('[data-tr-owner$="-host"]')).toHaveCount(0);
		await h.page.getByTestId('area').click({ button: 'right' });
		await expect(menu(h.page)).toHaveCount(0);
		await h.page.getByTestId('before').focus();
		await h.page.keyboard.press('Shift+F10');
		await expect(menu(h.page)).toHaveCount(0);
	});

	test('open(x, y) shows the menu at the point, items work, focus returns to the opener', async ({ h }) => {
		await h.mount('ContextMenuBare');
		const opener = h.page.getByTestId('plain');
		await opener.click();
		await expect(menu(h.page)).toBeVisible();
		const m = (await h.page.locator('.pop').boundingBox())!;
		expect([Math.round(m.x), Math.round(m.y)]).toEqual([150, 100]);
		await expect(menu(h.page).getByRole('menuitem').first()).toBeFocused();
		await h.page.keyboard.press('ArrowDown');
		await expect(menu(h.page).getByRole('menuitem', { name: 'Beta' })).toBeFocused();
		await h.page.keyboard.press('Escape');
		await expect(menu(h.page)).toHaveCount(0);
		await expect(opener).toBeFocused();
		await opener.click();
		await menu(h.page).getByRole('menuitem', { name: 'Alpha' }).click();
		expect((await h.events('alpha')).length).toBe(1);
		await expect(menu(h.page)).toHaveCount(0);
		await expect(opener).toBeFocused();
	});

	test('focus returns to the target given to open(), else to the previously focused element', async ({ h }) => {
		await h.mount('ContextMenuBare');
		await h.page.getByTestId('other').click();
		await expect(menu(h.page)).toBeVisible();
		await h.page.keyboard.press('Escape');
		await expect(h.page.getByTestId('before')).toBeFocused();
		await h.page.getByTestId('opener').click();
		await h.page.keyboard.press('Escape');
		await expect(h.page.getByTestId('opener')).toBeFocused();
	});

	test('the menu stays inside the viewport', async ({ h }) => {
		await h.mount('ContextMenuBare');
		await h.page.getByTestId('far').click();
		const m = (await h.page.locator('.pop').boundingBox())!;
		const v = h.page.viewportSize()!;
		expect(m.x + m.width).toBeLessThanOrEqual(v.width - 3);
		expect(m.y + m.height).toBeLessThanOrEqual(v.height - 3);
		await h.page.keyboard.press('Escape');
	});

	test('with children the trigger area still opens it by right-click and the keyboard', async ({ h }) => {
		await h.mount('ContextMenuBare', { children: true });
		await expect(h.page.locator('.cm')).toHaveCount(1);
		await h.page.getByTestId('trigger').click({ button: 'right' });
		await expect(menu(h.page)).toBeVisible();
		await h.page.keyboard.press('Escape');
		await expect(menu(h.page)).toHaveCount(0);
		await h.page.getByTestId('plain').click();
		await expect(menu(h.page)).toBeVisible();
		await h.page.keyboard.press('Escape');
		await expect(h.page.getByTestId('plain')).toBeFocused();
	});
});
