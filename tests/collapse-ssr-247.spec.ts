import type { Browser, Page } from '@playwright/test';
import { test, expect } from './fixtures';

// #247: generated collapse media rules must win over the component's own scoped styles whatever the stylesheet order (after SSR the head <style> comes first).
const base = `http://localhost:${process.env.PW_PORT ?? 5199}`;

async function check(page: Page) {
	const cpt = (await page.getByTestId('cpt').boundingBox())!;
	const ctl = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('[data-testid=cpt]')!).height));
	expect(cpt.width).toBeLessThanOrEqual(ctl + 0.5);
	const btn = await page.getByTestId('btn').evaluate((e) => { const s = getComputedStyle(e); return { gap: s.columnGap, pad: s.paddingLeft }; });
	expect(btn.gap === '0px' || btn.gap === 'normal').toBe(true);
	expect(btn.pad).toBe('0px');
	const tab = await page.getByRole('tab').first().evaluate((e) => { const s = getComputedStyle(e); return { gap: s.columnGap, pad: s.paddingLeft, lbl: e.querySelector('.lbl')!.getBoundingClientRect().width }; });
	expect(tab.gap === '0px' || tab.gap === 'normal').toBe(true);
	expect(tab.pad).toBe('10px');
	expect(tab.lbl).toBe(1);
	await expect(page.getByText('First pane')).toBeHidden();
	await expect(page.getByText('Second pane')).toBeVisible();
	const split = await page.locator('.split').evaluate((e) => ({ d: getComputedStyle(e).display, o: getComputedStyle(e).overflowY }));
	expect(split).toEqual({ d: 'flex', o: 'auto' });
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

async function open(browser: Browser, javaScriptEnabled: boolean) {
	const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, javaScriptEnabled });
	const page = await ctx.newPage();
	await page.goto(`${base}/__ssr-collapse`, { waitUntil: 'commit' });
	await page.locator('[data-testid=cpt]').waitFor();
	return { ctx, page };
}

test.describe('collapse rules on a server-rendered page at 390px (#247)', () => {
	test('without JavaScript', async ({ browser }) => {
		const { ctx, page } = await open(browser, false);
		await check(page);
		await ctx.close();
	});

	test('with JavaScript: before and after hydration', async ({ browser }) => {
		const { ctx, page } = await open(browser, true);
		await check(page);
		await page.locator('html[data-hydrated="true"]').waitFor({ state: 'attached' });
		await check(page);
		await ctx.close();
	});
});
