import { test, expect, formatAxe } from './fixtures';

// #346: AppShell `navToggle`: an opt-in hamburger at the start of the app bar for the drawer sidebar, and a `start` slot.

const toggle = (h: { stage: import('@playwright/test').Locator }) => h.stage.getByTestId('nav-toggle');

test.describe('AppShell navToggle', () => {
	test.afterEach(async ({ h }) => {
		await h.page.setViewportSize({ width: 1100, height: 900 });
		await h.page.evaluate(() => document.documentElement.removeAttribute('dir'));
	});

	test('off by default: no toggle at any width', async ({ h }) => {
		await h.mount('AppShell', {}, { props: { sidebar: true } });
		await expect(toggle(h)).toHaveCount(0);
		await h.page.setViewportSize({ width: 600, height: 900 });
		await expect(toggle(h)).toHaveCount(0);
	});

	test('narrow: first control in the bar, before the brand; toggles the drawer, aria-expanded follows, focus returns on Escape and backdrop', async ({ h }) => {
		await h.mount('AppShell', {}, { props: { sidebar: true, navToggle: true } });
		await h.page.setViewportSize({ width: 600, height: 900 });
		const t = toggle(h);
		await expect(t).toBeVisible();
		await expect(t).toHaveAccessibleName('Navigation menu');
		await expect(t).toHaveAttribute('aria-expanded', 'false');
		const first = await h.stage.locator('header.tr-app-bar').evaluate((hd) => hd.querySelector('button, a')!.getAttribute('data-testid'));
		expect(first).toBe('nav-toggle');
		const before = await h.stage.locator('header.tr-app-bar').evaluate((hd) => !!(hd.querySelector('[data-testid="nav-toggle"]')!.compareDocumentPosition(hd.querySelector('a.brand')!) & Node.DOCUMENT_POSITION_FOLLOWING));
		expect(before).toBe(true);
		await t.click();
		await expect(t).toHaveAttribute('aria-expanded', 'true');
		const drawer = h.page.getByRole('dialog', { name: 'Navigation' });
		await expect(drawer).toBeVisible();
		await expect.poll(async () => (await drawer.boundingBox())!.x).toBe(0); // the start side (left in LTR)
		await h.page.keyboard.press('Escape');
		await expect(drawer).toBeHidden();
		await expect(t).toHaveAttribute('aria-expanded', 'false');
		await expect(t).toBeFocused();
		await t.click();
		await expect(drawer).toBeVisible();
		await h.page.mouse.click(590, 800); // the backdrop
		await expect(drawer).toBeHidden();
		await expect(t).toBeFocused();
	});

	test('right-to-left: the drawer opens from the right', async ({ h }) => {
		await h.page.evaluate(() => document.documentElement.setAttribute('dir', 'rtl'));
		await h.mount('AppShell', {}, { props: { sidebar: true, navToggle: true } });
		await h.page.setViewportSize({ width: 600, height: 900 });
		await toggle(h).click();
		const drawer = h.page.getByRole('dialog', { name: 'Navigation' });
		await expect(drawer).toBeVisible();
		await expect.poll(async () => { const b = (await drawer.boundingBox())!; return b.x + b.width; }).toBe(600);
	});

	test('wide: the toggle is not shown; no sidebar: none either', async ({ h }) => {
		await h.mount('AppShell', {}, { props: { sidebar: true, navToggle: true } });
		await expect(toggle(h)).toBeHidden();
		await h.mount('AppShell', {}, { props: { navToggle: true } });
		await h.page.setViewportSize({ width: 600, height: 900 });
		await expect(toggle(h)).toHaveCount(0);
	});

	test('the start slot sits after the toggle and before the brand', async ({ h }) => {
		await h.mount('AppShell', {}, { props: { sidebar: true, navToggle: true, startSlot: true } });
		await h.page.setViewportSize({ width: 600, height: 900 });
		const order = await h.stage.locator('header.tr-app-bar').evaluate((hd) => [...hd.querySelectorAll('[data-testid="nav-toggle"], [data-testid="start-slot"], a.brand')].map((e) => e.getAttribute('data-testid') ?? 'brand'));
		expect(order).toEqual(['nav-toggle', 'start-slot', 'brand']);
	});

	test('the start slot works without navToggle', async ({ h }) => {
		await h.mount('AppShell', {}, { props: { startSlot: true } });
		await expect(h.stage.getByTestId('start-slot')).toBeVisible();
	});

	test('label in French', async ({ h }) => {
		await h.mount('AppShell', { labels: true }, { props: { sidebar: true, navToggle: true } });
		await h.page.setViewportSize({ width: 600, height: 900 });
		await expect(toggle(h)).toHaveAccessibleName('Menu de navigation');
	});

	test('axe clean, drawer closed and open', async ({ h }) => {
		await h.mount('AppShell', {}, { props: { sidebar: true, navToggle: true } });
		await h.page.setViewportSize({ width: 600, height: 900 });
		let v = await h.axe({ allow: ['label-content-name-mismatch'] });
		expect(v, formatAxe(v)).toEqual([]);
		await toggle(h).click();
		await expect(h.page.getByRole('dialog', { name: 'Navigation' })).toBeVisible();
		v = await h.axe({ allow: ['label-content-name-mismatch'] });
		expect(v, formatAxe(v)).toEqual([]);
	});
});
