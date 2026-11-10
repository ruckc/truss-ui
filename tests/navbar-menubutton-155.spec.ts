import { test, expect } from './fixtures';

// #155: Navbar's generated collapse rule hid every element with class `mb` in the bar, including MenuButton's wrapper.
test.describe('Navbar with a MenuButton in the end snippet', () => {
	test('the MenuButton stays visible and usable above the breakpoint', async ({ h }) => {
		await h.page.setViewportSize({ width: 1100, height: 700 });
		await h.mount('NavbarMenuEnd', { collapseBelow: 700 });
		const btn = h.stage.getByRole('button', { name: 'Account' });
		await expect(btn).toBeVisible();
		const box = await btn.boundingBox();
		expect(box!.width).toBeGreaterThan(0);
		await btn.click();
		await expect(h.page.getByRole('menuitem', { name: 'Profile' })).toBeVisible();
	});

	test('below the breakpoint the end MenuButton is still shown while the menu collapses', async ({ h }) => {
		await h.page.setViewportSize({ width: 500, height: 700 });
		await h.mount('NavbarMenuEnd', { collapseBelow: 700 });
		await expect(h.stage.getByRole('button', { name: 'Account' })).toBeVisible();
		await expect(h.stage.getByRole('link', { name: 'A' })).toBeHidden();
	});
});
