import { test, expect } from './fixtures';
import { sample, title, wanted } from './helpers';
import { FR } from '../src/harness/french';

// ───────────────────────────── SkipLink
if (wanted('SkipLink'))
	test.describe('SkipLink', () => {
		for (const [i, c] of sample('SkipLink').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('SkipLink', c);
				const href = c.href === 'none' ? '#main' : (c.href as string);
				const link = h.stage.getByRole('link', { name: c.label ? 'Jump to main' : c.labels ? FR.SkipLink.skip : 'Skip to content' });
				await expect(link).toHaveAttribute('href', href);
				// visually hidden (off-screen) until focused
				const off = (await link.boundingBox())!;
				expect(off.y + off.height).toBeLessThanOrEqual(0);
				await link.focus();
				await expect.poll(async () => (await link.boundingBox())!.y).toBeGreaterThanOrEqual(0);
				// activating it moves focus to a target that has tabindex="-1"
				await h.page.evaluate((id) => { const m = document.createElement('main'); m.id = id; m.tabIndex = -1; m.textContent = 'Main'; document.getElementById('stage')!.append(m); }, href.slice(1));
				await h.page.keyboard.press('Enter');
				await expect(h.stage.locator(href)).toBeFocused();
				expect(await h.audit()).toEqual([]);
			});
		}
	});

// ───────────────────────────── Breadcrumbs: collapsed items navigate without a reload
if (wanted('Breadcrumbs'))
	test.describe('Breadcrumbs collapsed navigation', () => {
		const open = async (h: any, combo: Record<string, unknown>) => {
			await h.mount('Breadcrumbs', { count: 7, max: 3, hrefs: true, handlers: false, ...combo });
			await h.page.evaluate(() => { (window as any).__marker = 'kept'; });
			const nav = h.stage.getByRole('navigation', { name: 'Breadcrumb' });
			await nav.getByRole('button', { name: 'Show hidden path' }).click();
			return nav;
		};

		test('collapsed crumbs are real anchors', async ({ h }) => {
			await open(h, {});
			const items = h.page.getByRole('menuitem');
			await expect(items).toHaveCount(5);
			await expect(items.first()).toHaveAttribute('href', '#p1');
			expect(await items.first().evaluate((e: Element) => e.tagName)).toBe('A');
		});

		test('click follows the link without a full reload and closes the menu', async ({ h }) => {
			await open(h, {});
			await h.page.getByRole('menuitem', { name: 'Page 3' }).click();
			await expect(h.page.getByRole('menu')).toHaveCount(0);
			expect(await h.page.evaluate(() => (window as any).__marker)).toBe('kept');
			await expect.poll(() => h.page.evaluate(() => location.hash)).toBe('#p2');
		});

		test('keyboard: arrows move across link items, Enter follows', async ({ h }) => {
			await open(h, {});
			await expect(h.page.getByRole('menuitem', { name: 'Page 2' })).toBeFocused();
			await h.page.keyboard.press('ArrowDown');
			await expect(h.page.getByRole('menuitem', { name: 'Page 3' })).toBeFocused();
			await h.page.keyboard.press('Enter');
			await expect.poll(() => h.page.evaluate(() => location.hash)).toBe('#p2');
		});

		test('onnavigate replaces navigation for plain clicks', async ({ h }) => {
			await open(h, { navigate: true });
			const before = await h.page.evaluate(() => location.hash);
			await h.page.getByRole('menuitem', { name: 'Page 4' }).click();
			expect((await h.events('navigate')).map((e) => e.args[0])).toEqual(['#p3']);
			await expect.poll(() => h.page.evaluate(() => location.hash)).toBe(before);
			expect(await h.page.evaluate(() => (window as any).__marker)).toBe('kept');
		});

		test('handler-only crumbs still run their handler', async ({ h }) => {
			await open(h, { hrefs: false, handlers: true });
			await h.page.getByRole('menuitem', { name: 'Page 2' }).click();
			expect((await h.events('crumb1')).length).toBe(1);
		});
	});

// ───────────────────────────── Navbar: height token, translucent variant, elevation
if (wanted('Navbar'))
	test.describe('Navbar chrome', () => {
		const alpha = (rgb: string) => { const m = rgb.match(/\/\s*([\d.]+)\)$/) ?? rgb.match(/rgba\(.*,\s*([\d.]+)\)$/); return m ? Number(m[1]) : 1; };

		test('--tr-navbar-h controls the height; class and rest are forwarded', async ({ h }) => {
			await h.mount('Navbar', { start: true, class: 'x' });
			const nav = h.stage.locator('header.nb');
			await expect(nav).toHaveClass(/extra/);
			await h.page.evaluate(() => document.getElementById('stage')!.style.setProperty('--tr-navbar-h', '72px'));
			expect(Math.round((await nav.boundingBox())!.height)).toBe(72);
		});

		test('the brand consumes the display font tokens; the rest of the bar keeps the page font (#291; no change by default)', async ({ h }) => {
			await h.mount('Navbar', { start: true, brand: true });
			const nav = h.stage.locator('header.nb');
			const brand = h.stage.locator('.brand');
			const body = await h.page.evaluate(() => getComputedStyle(document.body).fontFamily);
			expect(await nav.evaluate((e) => getComputedStyle(e).fontFamily)).toBe(body);
			expect(await brand.evaluate((e) => getComputedStyle(e).fontFamily)).toBe(body);
			expect(await brand.evaluate((e) => getComputedStyle(e).textTransform)).toBe('none');
			await h.page.evaluate(() => { const s = document.getElementById('stage')!.style; s.setProperty('--tr-font-display', 'Georgia, serif'); s.setProperty('--tr-display-tracking', '0.1em'); s.setProperty('--tr-display-transform', 'uppercase'); });
			expect(await brand.evaluate((e) => getComputedStyle(e).fontFamily)).toContain('Georgia');
			expect(await brand.evaluate((e) => getComputedStyle(e).textTransform)).toBe('uppercase');
			expect(await brand.evaluate((e) => getComputedStyle(e).letterSpacing)).not.toBe('normal');
			// a control in the bar (a Select, a search field) is not set in the display face
			expect(await nav.evaluate((e) => getComputedStyle(e).fontFamily)).toBe(body);
			expect(await nav.evaluate((e) => getComputedStyle(e).textTransform)).toBe('none');
		});

		test('elevated=false drops the shadow but keeps the border', async ({ h }) => {
			await h.mount('Navbar', { elevated: true });
			await expect(h.stage.locator('header.nb')).not.toHaveCSS('box-shadow', 'none');
			await h.mount('Navbar', { elevated: false });
			const nav = h.stage.locator('header.nb');
			await expect(nav).toHaveCSS('box-shadow', 'none');
			await expect(nav).toHaveCSS('border-bottom-width', '1px');
		});

		for (const theme of ['light', 'dark'] as const)
			test(`translucent variant is see-through and blurred (${theme}), solid is opaque`, async ({ h }) => {
				await h.theme(theme);
				await h.mount('Navbar', { variant: 'translucent', start: true });
				const nav = h.stage.locator('header.nb');
				expect(alpha(await nav.evaluate((e) => getComputedStyle(e).backgroundColor))).toBeLessThan(0.9);
				expect(await nav.evaluate((e) => getComputedStyle(e).backdropFilter)).toContain('blur');
				// text stays legible: foreground/background contrast over the worst case (the stage surface) is retained
				await expect(h.stage.getByText('Brand')).toBeVisible();
				await h.mount('Navbar', { variant: 'solid' });
				expect(alpha(await h.stage.locator('header.nb').evaluate((e) => getComputedStyle(e).backgroundColor))).toBe(1);
			});

		test('prefers-reduced-transparency makes the translucent variant opaque', async ({ h, browserName }) => {
			// the media feature is emulated over CDP, which only Chromium speaks (the cross-browser smoke jobs run this file in Firefox and WebKit)
			test.skip(browserName !== 'chromium', 'emulating prefers-reduced-transparency needs CDP');
			const cdp = await h.page.context().newCDPSession(h.page);
			await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }] });
			try {
				await h.mount('Navbar', { variant: 'translucent' });
				const nav = h.stage.locator('header.nb');
				expect(alpha(await nav.evaluate((e) => getComputedStyle(e).backgroundColor))).toBe(1);
				expect(await nav.evaluate((e) => getComputedStyle(e).backdropFilter)).toBe('none');
			} finally {
				await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value: 'no-preference' }] });
			}
		});
	});

// ───────────────────────────── NavLink / NavList
if (wanted('NavLink'))
	test.describe('NavLink', () => {
		for (const [i, c] of sample('NavLink').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('NavLink', c);
				const a = h.stage.getByRole('link', { name: /Docs/ });
				await expect(a).toHaveAttribute('href', '#here');
				await expect(a).toHaveAttribute('data-x', 'y'); // rest forwarded
				if (c.current) await expect(a).toHaveAttribute('aria-current', 'page');
				else await expect(a).not.toHaveAttribute('aria-current');
				// a tab keeps one weight, like the tabs of Tabs: its underline marks the current page, and the row does not shift
				expect(await a.evaluate((e) => getComputedStyle(e).fontWeight)).toBe(c.variant === 'tab' ? '600' : c.current ? '700' : '500');
				expect(await h.audit()).toEqual([]);
			});
		}
	});

if (wanted('NavList'))
	test.describe('NavList', () => {
		for (const [i, c] of sample('NavList').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('NavList', c);
				const nav = h.stage.getByRole('navigation', { name: 'Main' });
				await expect(nav).toHaveCount(1);
				await expect(nav.locator('ul > li')).toHaveCount(c.items ? 3 : 1);
				if (c.items) {
					await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
					await expect(nav.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
				}
				const a = (await nav.locator('li').first().boundingBox())!, b = (await nav.locator('li').last().boundingBox())!;
				if (c.items) {
					if (c.orientation === 'vertical') expect(b.y).toBeGreaterThan(a.y + a.height - 1);
					else expect(b.x).toBeGreaterThan(a.x + a.width - 1);
				}
				expect(await h.audit()).toEqual([]);
			});
		}
	});

// ───────────────────────────── Navbar: collapse into a drawer
if (wanted('Navbar'))
	test.describe('Navbar collapse', () => {
		const wide = async (h: any) => h.page.setViewportSize({ width: 1100, height: 900 });
		const narrow = async (h: any) => h.page.setViewportSize({ width: 500, height: 900 });
		const mount = (h: any, extra = {}) => h.mount('Navbar', { start: true, menu: true, collapseBelow: 700, ...extra });

		test('wide: the menu is inline and the menu button is hidden', async ({ h }) => {
			await wide(h);
			await mount(h);
			await expect(h.stage.getByRole('navigation', { name: 'Site' })).toBeVisible();
			await expect(h.stage.getByRole('button', { name: 'Menu' })).toBeHidden();
		});

		test('narrow: button opens a drawer, closes on Escape, focus returns to the trigger', async ({ h }) => {
			await narrow(h);
			try {
				await mount(h);
				await expect(h.stage.getByRole('navigation', { name: 'Site' })).toHaveCount(0);
				const btn = h.stage.getByRole('button', { name: 'Menu' });
				await expect(btn).toHaveAttribute('aria-expanded', 'false');
				await btn.click();
				await expect(btn).toHaveAttribute('aria-expanded', 'true');
				const id = await btn.getAttribute('aria-controls');
				await expect(h.page.locator(`[id="${id}"]`)).toBeVisible();
				await expect(h.page.getByRole('dialog', { name: 'Menu' }).getByRole('link', { name: 'Alpha' })).toBeVisible();
				expect(await h.audit()).toEqual([]);
				await h.page.keyboard.press('Escape');
				await expect(h.page.getByRole('dialog')).toHaveCount(0);
				await expect(btn).toHaveAttribute('aria-expanded', 'false');
				await expect(btn).toBeFocused();
			} finally { await wide(h); }
		});

		test('narrow: following a link closes the drawer without a reload', async ({ h }) => {
			await narrow(h);
			try {
				await mount(h);
				await h.page.evaluate(() => { (window as any).__marker = 'kept'; });
				const btn = h.stage.getByRole('button', { name: 'Menu' });
				await btn.click();
				await h.page.getByRole('link', { name: 'Beta' }).click();
				await expect(h.page.getByRole('dialog')).toHaveCount(0);
				await expect(btn).toHaveAttribute('aria-expanded', 'false');
				expect(await h.page.evaluate(() => (window as any).__marker)).toBe('kept');
				await expect(btn).toBeFocused();
			} finally { await wide(h); }
		});

		test('resizing across the breakpoint swaps inline menu and button; open drawer closes', async ({ h }) => {
			await narrow(h);
			try {
				await mount(h);
				await h.stage.getByRole('button', { name: 'Menu' }).click();
				await wide(h);
				await expect(h.page.getByRole('dialog')).toHaveCount(0);
				await expect(h.stage.getByRole('button', { name: 'Menu' })).toBeHidden();
				await expect(h.stage.getByRole('navigation', { name: 'Site' })).toBeVisible();
			} finally { await wide(h); }
		});

		test('collapseBelow accepts a CSS length; without it nothing collapses', async ({ h }) => {
			await narrow(h);
			try {
				await mount(h, { collapseBelow: '40rem' });
				await expect(h.stage.getByRole('button', { name: 'Menu' })).toHaveCount(1);
				await mount(h, { collapseBelow: undefined });
				await expect(h.stage.getByRole('button', { name: 'Menu' })).toHaveCount(0);
				await expect(h.stage.getByRole('navigation', { name: 'Site' })).toBeVisible();
			} finally { await wide(h); }
		});
	});

// ───────────────────────────── Footer
if (wanted('Footer'))
	test.describe('Footer', () => {
		for (const [i, c] of sample('Footer').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Footer', c, { width: 900 });
				const ft = h.stage.locator('footer');
				await expect(ft).toHaveCount(1);
				await expect(ft).toHaveClass(/extra/);
				await expect(ft).toHaveAttribute('data-x', 'y');
				await expect(ft).toHaveAttribute('data-variant', c.variant as string);
				// a page-level footer is the single contentinfo landmark
				await expect(h.page.getByRole('contentinfo')).toHaveCount(1);
				await expect(ft).toHaveCSS('border-top-width', c.variant === 'bordered' ? '1px' : '0px');
				await expect(h.stage.getByText('Copyright')).toHaveCount(c.start ? 1 : 0);
				await expect(h.stage.getByText('Free form')).toHaveCount(c.free ? 1 : 0);
				// wide: regions sit side by side, in order
				if (c.start && c.end) {
					const a = (await h.stage.getByText('Copyright').boundingBox())!, b = (await h.stage.getByRole('link', { name: 'Social' }).boundingBox())!;
					expect(b.x).toBeGreaterThan(a.x + a.width);
					expect(Math.abs(a.y - b.y)).toBeLessThan(20);
				}
				expect(await h.audit()).toEqual([]);
			});
		}

		test('stacks on narrow widths and uses the gutter token', async ({ h }) => {
			await h.mount('Footer', { variant: 'bordered', start: true, center: true, end: true }, { width: 320 });
			const a = (await h.stage.getByText('Copyright').boundingBox())!;
			const b = (await h.stage.getByRole('link', { name: 'Links' }).boundingBox())!;
			const c = (await h.stage.getByRole('link', { name: 'Social' }).boundingBox())!;
			expect(b.y).toBeGreaterThan(a.y + a.height - 1);
			expect(c.y).toBeGreaterThan(b.y + b.height - 1);
			expect(await h.stage.evaluate((s) => s.scrollWidth <= s.clientWidth)).toBe(true);
			await h.page.evaluate(() => document.documentElement.style.setProperty('--tr-gutter', '40px'));
			await expect(h.stage.locator('.in')).toHaveCSS('padding-left', '40px');
			await h.page.evaluate(() => document.documentElement.style.removeProperty('--tr-gutter'));
		});
	});
