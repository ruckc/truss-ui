import type { Browser, BrowserContextOptions } from '@playwright/test';
import { test, expect } from './fixtures';

// #221: DesktopOnly hydrating after `device.settled` is already true must render the server's markup first, then the real device.
const base = `http://localhost:${process.env.PW_PORT ?? 5199}`;

async function visit(browser: Browser, o: BrowserContextOptions) {
	const ctx = await browser.newContext(o);
	const page = await ctx.newPage();
	const problems: string[] = [];
	page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
	page.on('console', (m) => { if ((m.type() === 'warning' || m.type() === 'error') && !/Failed to load resource/.test(m.text())) problems.push(`${m.type()}: ${m.text()}`); });
	const html = await (await page.goto(`${base}/__ssr-desktoponly`))!.text();
	await page.locator('html[data-hydrated="true"]').waitFor();
	return { ctx, page, problems, html };
}
const phone = { hasTouch: true, isMobile: true, viewport: { width: 390, height: 800 } };

test.describe('DesktopOnly hydrating with an already-settled device (#221)', () => {
	test('a phone: the server sends neither gate nor editor, hydration warns about nothing, and the gate shows after mount', async ({ browser }) => {
		const { ctx, page, problems, html } = await visit(browser, phone);
		expect(html).not.toContain('EDITOR');
		expect(html).not.toContain('needs a larger screen');
		await expect(page.getByText('The editor needs a larger screen')).toBeVisible();
		await expect(page.getByTestId('editor')).toHaveCount(0);
		expect(problems).toEqual([]);
		await ctx.close();
	});

	test('a desktop: no hydration warning and the editor shows', async ({ browser }) => {
		const { ctx, page, problems } = await visit(browser, { viewport: { width: 1280, height: 800 } });
		await expect(page.getByTestId('editor')).toBeVisible();
		await expect(page.locator('[data-desktop-only]')).toHaveCount(0);
		expect(problems).toEqual([]);
		await ctx.close();
	});
});

test.describe('DesktopOnly mounted client-side (#221)', () => {
	test('a phone mounted after the device settled shows the gate and never mounts the editor', async ({ browser }) => {
		const ctx = await browser.newContext(phone);
		const page = await ctx.newPage();
		await page.goto(`${base}/__harness`);
		await page.locator('#stage[data-ready="true"]').waitFor();
		await page.evaluate(() => { (window as any).__mounts = 0; return (window as any).__h.mount('DesktopOnly', {}, { width: 360 }); });
		await expect(page.getByText('This needs a larger screen')).toBeVisible();
		await expect(page.getByTestId('editor')).toHaveCount(0);
		expect(await page.evaluate(() => (window as any).__mounts)).toBe(0);
		await ctx.close();
	});
});
