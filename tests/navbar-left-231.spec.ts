import { test, expect } from './fixtures';

// #231: Navbar menuPosition="left" (button before the brand, drawer from the left) and menuFooter.
const vp = (h: any, width = 390) => h.page.setViewportSize({ width, height: 800 });
const btn = (h: any) => h.stage.getByRole('button', { name: 'Menu' });
const dlg = (h: any) => h.page.getByRole('dialog');
const combo = { menu: true, brand: true, collapseBelow: 700 };

test.describe('Navbar menuPosition', () => {
	test('left: button at the start before the brand, drawer opens from the left, with ARIA and footer', async ({ h }) => {
		await vp(h);
		await h.mount('Navbar', { ...combo, menuPosition: 'left', menuFooter: true });
		const b = (await btn(h).boundingBox())!;
		const brand = (await h.stage.getByText('Acme').boundingBox())!;
		expect(b.x + b.width).toBeLessThanOrEqual(brand.x + 1);
		await expect(btn(h)).toHaveAttribute('aria-expanded', 'false');
		await btn(h).click();
		await expect(dlg(h)).toBeVisible();
		await expect(btn(h)).toHaveAttribute('aria-expanded', 'true');
		await expect(btn(h)).toHaveAttribute('aria-controls', /-menu$/);
		await expect(dlg(h).getByText('Footer note')).toBeVisible();
		await h.page.waitForTimeout(500);
		const d = (await dlg(h).boundingBox())!;
		expect(d.x).toBeLessThanOrEqual(1);
		expect(d.x + d.width).toBeLessThan(390);
	});

	test('left: closes on navigate, returns focus, Escape closes', async ({ h }) => {
		await vp(h);
		await h.mount('Navbar', { ...combo, menuPosition: 'left' });
		await btn(h).click();
		await dlg(h).getByRole('link', { name: 'Alpha' }).click();
		await expect(dlg(h)).toBeHidden();
		await expect(btn(h)).toBeFocused();
		await btn(h).click();
		await expect(dlg(h)).toBeVisible();
		await h.page.keyboard.press('Escape');
		await expect(dlg(h)).toBeHidden();
		await expect(btn(h)).toBeFocused();
	});

	test('right (default) is unchanged: button in the end region, drawer from the right', async ({ h }) => {
		await vp(h);
		await h.mount('Navbar', { ...combo, end: true });
		const b = (await btn(h).boundingBox())!;
		expect(b.x).toBeGreaterThan(300);
		await btn(h).click();
		await expect(dlg(h)).toBeVisible();
		await h.page.waitForTimeout(500);
		const d = (await dlg(h).boundingBox())!;
		expect(d.x + d.width).toBeGreaterThanOrEqual(389);
		expect(d.x).toBeGreaterThan(0);
	});

	test('left with menuHiddenBelow: no button on phones; above collapseBelow the links show', async ({ h }) => {
		await vp(h);
		await h.mount('Navbar', { ...combo, menuPosition: 'left' }, { props: { menuHiddenBelow: 640 } });
		await expect(btn(h)).toBeHidden();
		await vp(h, 1100);
		await expect(h.stage.getByRole('link', { name: 'Alpha' })).toBeVisible();
		await expect(btn(h)).toBeHidden();
	});

	test('rtl: left means start, so the button and the drawer mirror to the right', async ({ h }) => {
		await vp(h);
		await h.page.evaluate(() => (document.documentElement.dir = 'rtl'));
		try {
			await h.mount('Navbar', { ...combo, menuPosition: 'left' });
			const b = (await btn(h).boundingBox())!;
			expect(b.x).toBeGreaterThan(300);
			await btn(h).click();
			await expect(dlg(h)).toBeVisible();
			await h.page.waitForTimeout(500);
			const d = (await dlg(h).boundingBox())!;
			expect(d.x + d.width).toBeGreaterThanOrEqual(389);
		} finally { await h.page.evaluate(() => document.documentElement.removeAttribute('dir')); }
	});
});

for (const [width, narrow] of [[390, true], [1100, false]] as const)
	test(`server render without JavaScript at ${width}px, menuPosition left: button ${narrow ? 'first, before the brand' : 'hidden'}`, async ({ browser }) => {
		const ctx = await browser.newContext({ baseURL: `http://localhost:${process.env.PW_PORT ?? 5199}`, viewport: { width, height: 800 }, javaScriptEnabled: false });
		try {
			const page = await ctx.newPage();
			await page.goto('/__ssr-navbar-left');
			const b = page.getByRole('button', { name: 'Menu' });
			if (narrow) {
				await expect(b).toBeVisible();
				const bb = (await b.boundingBox())!;
				const brand = (await page.getByText('Acme').boundingBox())!;
				expect(bb.x + bb.width).toBeLessThanOrEqual(brand.x + 1);
				await expect(page.getByRole('link', { name: 'Alpha' })).toBeHidden();
			} else { await expect(b).toBeHidden(); await expect(page.getByRole('link', { name: 'Alpha' })).toBeVisible(); }
		} finally { await ctx.close(); }
	});
