import type { Browser, Page } from '@playwright/test';
import { test, expect, type Harness } from './fixtures';

// #304: ResponsivePanel, a side panel on wide viewports and a draggable, non-modal bottom sheet with snaps on narrow ones,
// switched by a media query so the server render is right and hydration moves nothing.
const base = `http://localhost:${process.env.PW_PORT ?? 5199}`;
const panel = (p: Page, name = 'Panel') => p.getByRole('region', { name });
const handle = (p: Page, name = 'Resize panel') => p.getByRole('button', { name });
const box = async (p: Page, name?: string) => (await panel(p, name).boundingBox())!;
const settled = (p: Page) => p.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))));
const mount = (h: Harness, c: Record<string, any> = {}) => h.mount('ResponsivePanel', c);

test.describe('ResponsivePanel (#304)', () => {
	test('wide: a side panel in the row, no handle, the content beside it interactive', async ({ h }) => {
		await h.page.setViewportSize({ width: 1100, height: 800 });
		await mount(h);
		const b = await box(h.page);
		const app = (await h.page.getByTestId('app').boundingBox())!;
		expect(Math.round(b.width)).toBe(360);
		expect(Math.round(b.height)).toBe(600);
		expect(Math.round(b.x)).toBe(Math.round(app.x));
		await expect(handle(h.page)).toBeHidden();
		expect(await h.val('sheet')).toBe(false);
		expect(await h.val('inset')).toBe(0);
		expect(await h.val('height')).toBe(600);
		await h.page.getByTestId('behind').click();
		expect((await h.events('behind')).length).toBe(1);
		// Escape does not change a snap while the panel is at the side
		await h.page.getByTestId('inside').focus();
		await h.page.keyboard.press('Escape');
		expect(await h.val('snap')).toBe(0);
		expect(await h.audit()).toEqual([]);
		expect(await h.axe()).toEqual([]);
	});

	test('wide: right side and a custom width', async ({ h }) => {
		await h.page.setViewportSize({ width: 1100, height: 800 });
		await mount(h, { side: 'right', width: '25rem' });
		const b = await box(h.page);
		const app = (await h.page.getByTestId('app').boundingBox())!;
		expect(Math.round(b.width)).toBe(400);
		expect(Math.round(b.x + b.width)).toBe(Math.round(app.x + app.width));
		expect(await panel(h.page).evaluate((e) => getComputedStyle(e).borderLeftWidth)).toBe('1px');
	});

	test('narrow: a fixed bottom sheet at its snap, non-modal, the map takes the whole row', async ({ h }) => {
		await h.page.setViewportSize({ width: 390, height: 800 });
		await mount(h, { snap: 1 });
		const b = await box(h.page);
		expect(Math.round(b.height)).toBe(400);
		expect(Math.round(b.y + b.height)).toBe(800);
		expect(Math.round(b.width)).toBe(390);
		await expect(handle(h.page)).toBeVisible();
		await expect(handle(h.page)).toHaveAttribute('aria-expanded', 'true');
		expect(await h.val('sheet')).toBe(true);
		expect(await h.val('inset')).toBe(400);
		const map = (await h.page.getByTestId('map').boundingBox())!;
		expect(Math.round(map.width)).toBe(Math.round((await h.page.getByTestId('app').boundingBox())!.width));
		await h.page.getByTestId('behind').click();
		expect((await h.events('behind')).length).toBe(1);
		expect(await h.page.evaluate(() => document.querySelector('dialog[open]'))).toBeNull();
		expect(await h.audit()).toEqual([]);
		expect(await h.axe({ include: 'page' })).toEqual([]);
	});

	test('narrow: the arrow keys, Home / End, a tap and Escape move between snaps', async ({ h }) => {
		await h.page.setViewportSize({ width: 390, height: 800 });
		await mount(h, { snaps: 'px' });
		expect(Math.round((await box(h.page)).height)).toBe(80);
		await handle(h.page).focus();
		await h.page.keyboard.press('ArrowUp');
		await settled(h.page);
		expect(await h.val('snap')).toBe(1);
		expect(Math.round((await box(h.page)).height)).toBe(200);
		await h.page.keyboard.press('End');
		expect(await h.val('snap')).toBe(2);
		await h.page.keyboard.press('ArrowUp'); // clamps at the top
		expect(await h.val('snap')).toBe(2);
		await h.page.keyboard.press('Home');
		expect(await h.val('snap')).toBe(0);
		await h.page.keyboard.press('ArrowDown'); // clamps at the peek
		expect(await h.val('snap')).toBe(0);
		await h.page.keyboard.press('Tab'); // any other key is left alone
		await handle(h.page).click();
		expect(await h.val('snap')).toBe(1);
		await handle(h.page).click();
		await handle(h.page).click(); // wraps from the top to the peek
		expect(await h.val('snap')).toBe(0);
		await h.set('snap', 2);
		await h.page.getByTestId('inside').focus();
		await h.page.keyboard.press('Escape');
		expect(await h.val('snap')).toBe(1);
		await h.page.keyboard.press('Escape');
		await h.page.keyboard.press('Escape'); // at the peek Escape does nothing
		expect(await h.val('snap')).toBe(0);
	});

	test('narrow: dragging the handle follows the pointer and settles on the nearest snap', async ({ h }) => {
		await h.page.setViewportSize({ width: 390, height: 800 });
		await mount(h, { snaps: 'px' });
		const c = (await handle(h.page).boundingBox())!;
		const x = c.x + c.width / 2, y = c.y + c.height / 2;
		await h.page.mouse.move(x, y);
		await h.page.mouse.down();
		await h.page.mouse.move(x, y - 100, { steps: 6 });
		await expect(panel(h.page)).toHaveAttribute('data-dragging', 'true');
		expect(Math.round((await box(h.page)).height)).toBe(180);
		await h.page.waitForTimeout(150);
		await h.page.mouse.up();
		await settled(h.page);
		expect(await h.val('snap')).toBe(1);
		await expect(panel(h.page)).toHaveAttribute('data-dragging', 'false');
		// the click that ends a drag does not also cycle
		expect(Math.round((await box(h.page)).height)).toBe(200);
	});

	test('the breakpoint follows sheetBelow, and the panel switches live on resize', async ({ h }) => {
		await h.page.setViewportSize({ width: 800, height: 800 });
		await mount(h, { sheetBelow: 900 });
		await expect(handle(h.page)).toBeVisible();
		await mount(h, { sheetBelow: '40rem' });
		await expect(handle(h.page)).toBeHidden();
		await h.page.setViewportSize({ width: 600, height: 800 });
		await expect(handle(h.page)).toBeVisible();
		await expect.poll(() => h.val('sheet')).toBe(true);
		await h.page.setViewportSize({ width: 1100, height: 900 });
		await expect.poll(() => h.val('sheet')).toBe(false);
	});

	test('translated labels and an explicit label', async ({ h }) => {
		await h.page.setViewportSize({ width: 390, height: 800 });
		await mount(h, { labels: true });
		await expect(panel(h.page, 'Panneau')).toBeVisible();
		await expect(handle(h.page, 'Redimensionner le panneau')).toBeVisible();
		await mount(h, { label: 'Layers' });
		await expect(panel(h.page, 'Layers')).toBeVisible();
	});

	test('reduced motion: the snap change does not animate', async ({ h }) => {
		await h.page.setViewportSize({ width: 390, height: 800 });
		await h.page.emulateMedia({ reducedMotion: 'reduce' });
		try {
			await mount(h);
			const d = await panel(h.page).evaluate((e) => getComputedStyle(e).transitionDuration);
			expect(parseFloat(d)).toBeLessThan(0.001);
		} finally {
			await h.page.emulateMedia({ reducedMotion: null });
		}
	});
});

/** The fixture page without JavaScript, then with it: the panel's box must be the same before and after hydration. */
async function firstPaint(browser: Browser, width: number) {
	const out: { x: number; y: number; width: number; height: number }[] = [];
	for (const js of [false, true]) {
		const ctx = await browser.newContext({ viewport: { width, height: 800 }, javaScriptEnabled: js });
		const page = await ctx.newPage();
		await page.goto(`${base}/__ssr-responsive-panel`);
		if (js) await page.waitForFunction(() => document.querySelector('[data-sv]') && (window as any).__sveltekit_dev !== false);
		await page.waitForTimeout(js ? 300 : 0);
		const b = (await page.getByRole('region', { name: 'Layers' }).boundingBox())!;
		out.push({ x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) });
		await ctx.close();
	}
	return out;
}

test.describe('ResponsivePanel first paint (#304)', () => {
	test('phone width: already a bottom sheet at its snap without JavaScript, and hydration moves nothing', async ({ browser }) => {
		const [ssr, hydrated] = await firstPaint(browser, 390);
		expect(ssr).toEqual({ x: 0, y: 400, width: 390, height: 400 });
		expect(hydrated).toEqual(ssr);
	});
	test('desktop width: a side panel without JavaScript, and hydration moves nothing', async ({ browser }) => {
		const [ssr, hydrated] = await firstPaint(browser, 1200);
		expect(ssr).toEqual({ x: 0, y: 0, width: 320, height: 800 });
		expect(hydrated).toEqual(ssr);
	});
});
