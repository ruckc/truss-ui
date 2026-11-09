import { test, expect } from './fixtures';
import { wanted } from './helpers';

// First paint of the server-rendered /__ssr page (Navbar with collapseBelow + Image with a <picture> child), with and without
// JavaScript, plus the Image options that need a mounted component.
const BASE = `http://localhost:${process.env.PW_PORT ?? 5199}`;
const vp = (width: number) => ({ width, height: 800 });

if (wanted('Navbar'))
	test.describe('Navbar first paint (collapseBelow, server-rendered)', () => {
		for (const [width, collapsed] of [[375, true], [1100, false]] as const) {
			test(`without JavaScript at ${width}px the CSS alone shows the ${collapsed ? 'menu button' : 'links'}`, async ({ browser }) => {
				const ctx = await browser.newContext({ baseURL: BASE, viewport: vp(width), javaScriptEnabled: false });
				try {
					const page = await ctx.newPage();
					await page.goto('/__ssr');
					const btn = page.getByRole('button', { name: 'Menu' });
					const links = page.getByRole('link', { name: 'Alpha' });
					if (collapsed) { await expect(btn).toBeVisible(); await expect(links).toBeHidden(); }
					else { await expect(btn).toBeHidden(); await expect(links).toBeVisible(); }
					expect((await page.locator('header').boundingBox())!.height).toBe(48);
					// nothing overflows the bar horizontally
					expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
				} finally { await ctx.close(); }
			});

			test(`with JavaScript at ${width}px hydration changes nothing: same visibility, same bar height, no layout shift`, async ({ browser }) => {
				const ctx = await browser.newContext({ baseURL: BASE, viewport: vp(width) });
				try {
					const page = await ctx.newPage();
					await page.addInitScript(() => {
						(window as any).__cls = 0;
						new PerformanceObserver((l) => { for (const e of l.getEntries() as any[]) if (!e.hadRecentInput) (window as any).__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
					});
					await page.goto('/__ssr', { waitUntil: 'domcontentloaded' });
					const btn = page.getByRole('button', { name: 'Menu' });
					const links = page.getByRole('link', { name: 'Alpha' });
					const snap = async () => ({ h: (await page.locator('header').boundingBox())!.height, btn: await btn.isVisible(), links: await links.isVisible() });
					const before = await snap();
					expect(before).toEqual({ h: 48, btn: collapsed, links: !collapsed });
					await page.locator('html[data-hydrated="true"]').waitFor({ state: 'attached' });
					await page.waitForTimeout(100);
					expect(await snap()).toEqual(before);
					expect(await page.evaluate(() => (window as any).__cls)).toBe(0);
				} finally { await ctx.close(); }
			});
		}

		test('at 375px the drawer opens, its links work, and Escape closes it; the links are not in the bar', async ({ browser }) => {
			const ctx = await browser.newContext({ baseURL: BASE, viewport: vp(375) });
			try {
				const page = await ctx.newPage();
				await page.goto('/__ssr');
				await page.locator('html[data-hydrated="true"]').waitFor({ state: 'attached' });
				const btn = page.getByRole('button', { name: 'Menu' });
				await expect(page.getByRole('dialog')).toHaveCount(0);
				await btn.click();
				const dlg = page.getByRole('dialog', { name: 'Menu' });
				await expect(dlg.getByRole('link', { name: 'Alpha' })).toBeVisible();
				await expect(btn).toHaveAttribute('aria-expanded', 'true');
				await dlg.getByRole('link', { name: 'Beta' }).click();
				await expect(page.getByRole('dialog')).toHaveCount(0);
				await btn.click();
				await expect(dlg).toBeVisible();
				await page.keyboard.press('Escape');
				await expect(page.getByRole('dialog')).toHaveCount(0);
				await expect(btn).toBeFocused();
				// widening swaps back to the inline links
				await page.setViewportSize(vp(1100));
				await expect(page.getByRole('link', { name: 'Alpha' })).toBeVisible();
				await expect(btn).toBeHidden();
			} finally { await ctx.close(); }
		});
	});

if (wanted('Image'))
	test.describe('Image first paint (server-rendered, custom picture)', () => {
		test('without JavaScript the picture is visible: no placeholder, opacity 1, fit and position applied', async ({ browser }) => {
			const ctx = await browser.newContext({ baseURL: BASE, viewport: vp(800), javaScriptEnabled: false });
			try {
				const page = await ctx.newPage();
				await page.goto('/__ssr');
				const img = page.locator('.im picture img');
				await expect(img).toBeVisible();
				await expect(page.locator('.im .ph')).toHaveCount(0);
				const css = await img.evaluate((e) => { const s = getComputedStyle(e); return { o: s.opacity, f: s.objectFit, p: s.objectPosition, pos: s.position }; });
				expect(css).toEqual({ o: '1', f: 'contain', p: '50% 0%', pos: 'absolute' });
			} finally { await ctx.close(); }
		});

		test('hydration keeps it visible and settles on loaded', async ({ browser }) => {
			const ctx = await browser.newContext({ baseURL: BASE, viewport: vp(800) });
			try {
				const page = await ctx.newPage();
				await page.goto('/__ssr');
				await page.locator('html[data-hydrated="true"]').waitFor({ state: 'attached' });
				await expect(page.locator('.im')).toHaveAttribute('data-state', 'loaded');
				await expect(page.locator('.im picture img')).toHaveCSS('opacity', '1');
				await expect(page.locator('.im .ph')).toHaveCount(0);
			} finally { await ctx.close(); }
		});
	});

if (wanted('Image'))
	test.describe('Image: custom children', () => {
		test('a <picture> child is filled, fitted and positioned like the built-in img', async ({ h }) => {
			await h.mount('Image', { kids: 'picture', ratio: 1, fit: 'contain', position: 'top' });
			const img = h.stage.getByTestId('pic-img');
			await expect(h.stage.locator('.im')).toHaveAttribute('data-state', 'loaded');
			const [frame, box] = [(await h.stage.locator('.im').boundingBox())!, (await img.boundingBox())!];
			expect(box.width).toBeCloseTo(frame.width, 0);
			expect(box.height).toBeCloseTo(frame.height, 0);
			await expect(img).toHaveCSS('object-fit', 'contain');
			await expect(img).toHaveCSS('object-position', '50% 0%');
			await expect(img).toHaveCSS('position', 'absolute');
			await expect(h.stage.locator('.im')).toHaveCount(1);
		});

		test('position and fit apply to the built-in img too, and default to centre / cover', async ({ h }) => {
			await h.mount('Image', { src: 'ok', ratio: 1, position: 'left top' });
			await expect(h.stage.locator('img')).toHaveCSS('object-position', '0% 0%');
			await h.mount('Image', { src: 'ok', ratio: 1 });
			await expect(h.stage.locator('img')).toHaveCSS('object-position', '50% 50%');
			await expect(h.stage.locator('img')).toHaveCSS('object-fit', 'cover');
		});

		test('load and error of the child img drive the state and the placeholder', async ({ h }) => {
			await h.mount('Image', { kids: 'broken', ratio: 1, placeholder: true });
			await expect(h.stage.locator('.im')).toHaveAttribute('data-state', 'error');
			await expect(h.stage.getByTestId('ph')).toBeVisible();
			await expect(h.stage.getByTestId('pic-img')).toHaveCSS('opacity', '0');
			await h.mount('Image', { kids: 'picture', ratio: 1, placeholder: true });
			await expect(h.stage.locator('.im')).toHaveAttribute('data-state', 'loaded');
			await expect(h.stage.getByTestId('ph')).toHaveCount(0);
		});

		test('late load: the child img shows the placeholder, then loads', async ({ h }) => {
			await h.page.route('**/slow.gif', async (r) => { await new Promise((f) => setTimeout(f, 400)); await r.fulfill({ status: 200, contentType: 'image/gif', body: Buffer.from('R0lGODlhAQABAIAAAMLCwgAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==', 'base64') }); });
			try {
				await h.mount('Image', { src: 'ok', ratio: 1, placeholder: true, rest: { src: '/slow.gif' } });
				await expect(h.stage.locator('.im')).toHaveAttribute('data-state', 'loading');
				await expect(h.stage.getByTestId('ph')).toBeVisible();
				await expect(h.stage.locator('.im')).toHaveAttribute('data-state', 'loaded');
			} finally { await h.page.unroute('**/slow.gif'); }
		});

		test('children without an img have nothing to watch: no placeholder, no state change', async ({ h }) => {
			await h.mount('Image', { kids: 'none', ratio: 1, placeholder: true });
			await expect(h.stage.locator('.im')).toHaveAttribute('data-state', 'idle');
			await expect(h.stage.getByTestId('ph')).toHaveCount(0);
		});

		test('an already-complete (cached) image never flashes the placeholder', async ({ h }) => {
			await h.mount('Image', { src: 'ok', placeholder: true });
			await expect(h.stage.locator('.im')).toHaveAttribute('data-state', 'loaded');
			await h.page.evaluate(() => {
				(window as any).__ph = 0;
				const mo = new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if ((n as Element).querySelector?.('[data-testid="ph"]') || (n as Element).matches?.('.ph, [data-testid="ph"]')) (window as any).__ph++; });
				mo.observe(document.getElementById('stage')!, { childList: true, subtree: true });
				(window as any).__mo = mo;
			});
			try {
				for (const kids of [undefined, 'picture']) {
					await h.mount('Image', { src: 'ok', kids, placeholder: true });
					await expect(h.stage.locator('.im')).toHaveAttribute('data-state', 'loaded');
				}
				expect(await h.page.evaluate(() => (window as any).__ph)).toBe(0);
			} finally { await h.page.evaluate(() => (window as any).__mo.disconnect()); }
		});
	});
