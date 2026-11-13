import { test, expect } from './fixtures';
import { wanted } from './helpers';

// #181: BottomNav (narrow-only fixed tab bar), the --tr-bottomnav-h hook, Shell's `bottomNav` snippet and Navbar `menuHiddenBelow`.
const vp = (h: any, width: number) => h.page.setViewportSize({ width, height: 800 });
const nav = (h: any) => h.page.locator('nav[aria-label="Primary"]');
const heightOfVar = (h: any, fallback = '') =>
	h.page.evaluate((f: string) => { const d = document.createElement('div'); d.style.height = `var(--tr-bottomnav-h${f})`; document.body.append(d); const v = getComputedStyle(d).height; d.remove(); return v; }, fallback);

if (wanted('BottomNav'))
	test.describe('BottomNav', () => {
		test('default showBelow is 640: visible at 640, hidden at 641', async ({ h }) => {
			await h.mount('BottomNav', { framed: false, items: 4, showBelow: undefined });
			await vp(h, 640);
			await expect(nav(h)).toBeVisible();
			await vp(h, 641);
			await expect(nav(h)).toBeHidden();
		});

		test('narrow vs wide visibility follows showBelow, and the landmark is named', async ({ h }) => {
			await h.mount('BottomNav', { framed: false, showBelow: 400, items: 4 });
			await vp(h, 390);
			await expect(h.page.getByRole('navigation', { name: 'Primary' })).toBeVisible();
			await vp(h, 800);
			await expect(h.page.getByRole('navigation', { name: 'Primary' })).toBeHidden();
		});

		test('is fixed to the bottom, with 44px+ targets', async ({ h }) => {
			await h.mount('BottomNav', { framed: false, showBelow: 99999, items: 4, icons: true });
			await vp(h, 360);
			const n = (await nav(h).boundingBox())!;
			expect(Math.round(n.y + n.height)).toBe(800);
			expect(n.width).toBe(360);
			expect(await nav(h).evaluate((e: Element) => getComputedStyle(e).position)).toBe('fixed');
			for (const a of await nav(h).getByRole('link').all()) {
				const b = (await a.boundingBox())!;
				expect(b.height).toBeGreaterThanOrEqual(44);
				expect(b.width).toBeGreaterThanOrEqual(44);
			}
		});

		test('aria-current marks only the current item', async ({ h }) => {
			await h.mount('BottomNav', { framed: false, showBelow: 99999, items: 4, current: true });
			await expect(nav(h).locator('[aria-current="page"]')).toHaveCount(1);
			await expect(nav(h).getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
			await h.mount('BottomNav', { framed: false, showBelow: 99999, items: 4, current: false });
			await expect(nav(h).locator('[aria-current]')).toHaveCount(0);
		});

		test('safe-area inset is in the bar padding and in --tr-bottomnav-h (bar height + safe area)', async ({ h }) => {
			await h.mount('BottomNav', { framed: false, showBelow: 99999, items: 2 });
			await vp(h, 360);
			const css = await h.page.evaluate(() => [...document.styleSheets].flatMap((s) => { try { return [...s.cssRules].map((r) => r.cssText); } catch { return []; } }).join('\n'));
			expect(css).toMatch(/padding:[^;]*env\(safe-area-inset-bottom/);
			expect(css).toMatch(/--tr-bottomnav-h:\s*calc\(56px \+ env\(safe-area-inset-bottom/);
			// with no inset the variable resolves to the 56px bar, which is the bar's own height
			expect(await heightOfVar(h)).toBe('56px');
			expect((await nav(h).boundingBox())!.height).toBe(56);
		});

		test('the variable is unset while the bar is hidden', async ({ h }) => {
			await h.mount('BottomNav', { framed: false, showBelow: 400, items: 2 });
			await vp(h, 800);
			expect(await heightOfVar(h, ', 0px')).toBe('0px');
		});

		test('is hidden in print and releases the reserved space', async ({ h }) => {
			await h.mount('BottomNav', { framed: false, showBelow: 99999, items: 2 });
			await vp(h, 360);
			await expect(nav(h)).toBeVisible();
			await h.page.emulateMedia({ media: 'print' });
			await expect(nav(h)).toBeHidden();
			expect(await heightOfVar(h)).toBe('0px');
			await h.page.emulateMedia({ media: 'screen' });
			await expect(nav(h)).toBeVisible();
		});

		test('forwards attributes and renders the book and cart icons', async ({ h }) => {
			await h.mount('BottomNav', { framed: false, showBelow: 99999, items: 4, icons: true });
			await expect(nav(h)).toHaveAttribute('data-x', 'y');
			await expect(nav(h).locator('svg')).toHaveCount(4);
		});
	});

if (wanted('BottomNav'))
	test.describe('BottomNav options', () => {
		test('the docs playground frame contains the fixed bar instead of pinning it to the viewport', async ({ h }) => {
			await h.mount('BottomNav', { showBelow: 99999, items: 4, icons: true });
			await vp(h, 800);
			const [bar, frame] = [(await nav(h).boundingBox())!, (await h.page.getByTestId('frame').boundingBox())!];
			await expect(nav(h)).toBeVisible();
			expect(Math.round(bar.y + bar.height)).toBe(Math.round(frame.y + frame.height - 1));
			expect(bar.y + bar.height).toBeLessThan(800);
		});

		test('showBelow accepts a CSS length, label renames the landmark, and items without icons or current still render', async ({ h }) => {
			await h.mount('BottomNav', { framed: false, items: 2 }, { props: { showBelow: '30rem', label: 'Tabs' } });
			await vp(h, 480);
			const tabs = h.page.getByRole('navigation', { name: 'Tabs' });
			await expect(tabs).toBeVisible();
			await expect(tabs.locator('svg')).toHaveCount(0);
			await expect(tabs.locator('[aria-current]')).toHaveCount(0);
			await vp(h, 481);
			await expect(tabs).toBeHidden();
		});
	});

if (wanted('BottomNav'))
	test.describe('BottomNav in Shell', () => {
		test('main scrolls to the end above the bar and the status bar is not covered', async ({ h }) => {
			await h.mount('BottomNavShell', {});
			await vp(h, 390);
			await h.page.getByTestId('last').scrollIntoViewIfNeeded();
			const [bar, last, status] = [await nav(h).boundingBox(), await h.page.getByTestId('last').boundingBox(), await h.page.getByTestId('status').boundingBox()];
			expect(last!.y + last!.height).toBeLessThanOrEqual(bar!.y);
			expect(status!.y + status!.height).toBeLessThanOrEqual(bar!.y + 1);
		});

		test('wide: no bar and no reserved padding', async ({ h }) => {
			await h.mount('BottomNavShell', {});
			await vp(h, 900);
			await expect(nav(h)).toBeHidden();
			const st = (await h.page.locator('footer').boundingBox())!;
			expect(Math.round(st.y + st.height)).toBe(800);
		});
	});

if (wanted('Navbar'))
	test.describe('Navbar menuHiddenBelow', () => {
		test('hides the menu region at or below the breakpoint, keeping brand and end', async ({ h }) => {
			await h.mount('BottomNavShell', { hideMenu: true });
			await vp(h, 640);
			await expect(h.page.getByRole('link', { name: 'Alpha' })).toBeHidden();
			await expect(h.page.getByText('Acme')).toBeVisible();
			await expect(h.page.getByTestId('nb-end')).toBeVisible();
			await vp(h, 641);
			await expect(h.page.getByRole('link', { name: 'Alpha' })).toBeVisible();
		});

		test('wins over collapseBelow: no hamburger on phones either', async ({ h }) => {
			await h.mount('Navbar', { menu: true, end: true }, { props: { collapseBelow: 700, menuHiddenBelow: 640 } });
			await vp(h, 500);
			await expect(h.page.getByRole('button', { name: 'Menu' })).toBeHidden();
			await expect(h.page.getByRole('link', { name: 'Alpha' })).toBeHidden();
			await vp(h, 680);
			await expect(h.page.getByRole('button', { name: 'Menu' })).toBeVisible();
		});
	});

for (const [width, narrow] of [[390, true], [1100, false]] as const)
	test(`server render without JavaScript at ${width}px: bar ${narrow ? 'shown' : 'hidden'}, Navbar menu ${narrow ? 'hidden' : 'shown'}`, async ({ browser }) => {
		const ctx = await browser.newContext({ baseURL: `http://localhost:${process.env.PW_PORT ?? 5199}`, viewport: { width, height: 800 }, javaScriptEnabled: false });
		try {
			const page = await ctx.newPage();
			await page.goto('/__ssr-bottomnav');
			const bar = page.getByRole('navigation', { name: 'Primary' });
			const link = page.getByRole('link', { name: 'Gamma' });
			if (narrow) { await expect(bar).toBeVisible(); await expect(link).toBeHidden(); }
			else { await expect(bar).toBeHidden(); await expect(link).toBeVisible(); }
		} finally { await ctx.close(); }
	});
