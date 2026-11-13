import { test, expect, type Harness } from './fixtures';

// #189: the Toaster clears BottomNav and the on-screen keyboard (#188 visual-viewport variables).
const H = 800;
const mount = (h: Harness, extra: Record<string, unknown> = {}) => h.mount('Toaster', { intent: 'primary', timeout: 0, count: 1, ...extra });
const toaster = (h: Harness) => h.page.locator('.tr-toaster');
const bottomOf = (h: Harness) => toaster(h).evaluate((e) => e.getBoundingClientRect().bottom);

test.describe('Toaster placement (#189)', () => {
	test.beforeEach(async ({ h }) => { await h.page.setViewportSize({ width: 390, height: H }); });
	test.afterEach(async ({ h }) => { await h.page.setViewportSize({ width: 1100, height: 900 }); });

	test('no BottomNav: 16px from the bottom', async ({ h }) => {
		await mount(h);
		await expect(toaster(h).locator('.toast')).toHaveCount(1);
		expect(H - (await bottomOf(h))).toBe(16);
	});

	test('visible BottomNav (narrow): the toast clears the bar with a gap', async ({ h }) => {
		await mount(h, { nav: true });
		const bar = h.page.locator('nav[aria-label="Primary"]');
		await expect(bar).toBeVisible();
		const top = (await bar.boundingBox())!.y;
		expect(top - (await bottomOf(h))).toBeGreaterThanOrEqual(16 - 0.5);
	});

	test('wide viewport, BottomNav hidden: 16px', async ({ h }) => {
		await h.page.setViewportSize({ width: 1100, height: H });
		await mount(h, { nav: true });
		await expect(h.page.locator('nav[aria-label="Primary"]')).toBeHidden();
		expect(H - (await bottomOf(h))).toBe(16);
	});

	test('open Dialog with a simulated keyboard: the toast sits above the visual viewport bottom', async ({ h }) => {
		await h.page.evaluate((full) => {
			const vv: any = new EventTarget();
			vv.height = full; vv.offsetTop = 0; vv.width = 390;
			Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
		}, H);
		await mount(h, { dialog: true });
		await expect(h.page.locator('dialog')).toBeVisible();
		expect(H - (await bottomOf(h))).toBe(16); // keyboard closed: unchanged
		await h.page.evaluate(() => {
			const vv: any = window.visualViewport;
			vv.height = 400; vv.offsetTop = 20;
			vv.dispatchEvent(new Event('resize'));
		});
		expect(await bottomOf(h)).toBeLessThanOrEqual(420 - 16 + 0.5);
		await h.page.evaluate(() => { delete (window as any).visualViewport; });
	});
});
