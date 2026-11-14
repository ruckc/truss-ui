import { test, expect } from './fixtures';

// #194: on a coarse pointer the 24px resize grip must not cover a short header label, so a tap on the label sorts.
const base = `http://localhost:${process.env.PW_PORT ?? 5199}`;

test.describe('DataTable resize grip on touch (#194)', () => {
	test('the grip leaves the label clear and a tap in the middle of a short label sorts', async ({ browser }) => {
		const ctx = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 500, height: 700 } });
		const page = await ctx.newPage();
		await page.goto(`${base}/__harness`);
		await page.locator('#stage[data-ready="true"]').waitFor();
		await page.evaluate(() => (window as any).__h.mount('DataTableResize', {}, {}));
		expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);

		// '#' is a short, right-aligned, 70px column
		const th = page.locator('thead tr').first().locator('th', { has: page.getByRole('separator', { name: 'Resize # column' }) });
		const grip = page.getByRole('separator', { name: 'Resize # column' });
		expect((await grip.boundingBox())!.width).toBe(24);
		const label = (await th.locator('button.head').boundingBox())!, g = (await grip.boundingBox())!;
		expect(label.x + label.width).toBeLessThanOrEqual(g.x + 0.5);

		// the topmost element at the middle of the label is the sort button, not the grip
		const hit = await page.evaluate(([x, y]) => (document.elementFromPoint(x, y) as HTMLElement).closest('button.head, .grip')?.className, [label.x + label.width / 2, label.y + label.height / 2] as const);
		expect(hit).toContain('head');

		await th.locator('button.head').tap({ position: { x: label.width / 2, y: label.height / 2 } });
		await expect(th).toHaveAttribute('aria-sort', 'ascending');
		await ctx.close();
	});

	test('a fine pointer keeps the compact header padding', async ({ h }) => {
		await h.mount('DataTableResize', {});
		const th = h.stage.locator('thead tr').first().locator('th', { has: h.page.getByRole('separator', { name: 'Resize # column' }) });
		expect(await th.evaluate((e) => parseFloat(getComputedStyle(e).paddingRight))).toBe(8);
		expect((await h.stage.getByRole('separator', { name: 'Resize # column' }).boundingBox())!.width).toBe(8);
	});
});
