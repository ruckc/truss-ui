import { test, expect } from './fixtures';
import { wanted } from './helpers';

// Sidebar shortcut/icon/attrs, forwarded test ids on composites, native inputs that Playwright can check() without force, Navbar brand.

const sbItems = () => [
	{ id: 'a', label: 'Alpha', icon: 'home', shortcut: 'mod+k', attrs: { 'data-testid': 'sb-a', title: 'Alpha item' } },
	{ id: 'b', label: 'Bravo', icon: { path: '<circle cx="8" cy="8" r="5" data-testid="custom-def"/>', viewBox: '0 0 16 16' }, href: '#b', attrs: { 'data-testid': 'sb-b' } },
	{ id: 'g', label: 'Group', children: [{ id: 'g1', label: 'Child 1', attrs: { 'data-testid': 'sb-child' } }] }
];

if (wanted('Sidebar'))
	test.describe('Sidebar shortcut, icon and attrs', () => {
		for (const collapsed of [false, true])
			test(`shortcut shows in a tooltip, never inline (${collapsed ? 'collapsed' : 'expanded'})`, async ({ h }) => {
				await h.mount('Sidebar', { collapsed }, { props: { items: sbItems(), 'data-testid': 'sidebar' } });
				const a = h.stage.getByTestId('sb-a');
				await expect(a).toHaveAttribute('aria-keyshortcuts', /.+/);
				await expect(a).toHaveAttribute('title', 'Alpha item');
				await expect(h.stage.getByTestId('sidebar')).toHaveRole('navigation');
				await expect(h.stage.locator('nav kbd')).toHaveCount(0);
				await a.hover();
				const tip = h.page.getByRole('tooltip');
				await expect(tip).toContainText('Alpha', { timeout: 2000 });
				await expect(tip.locator('kbd').first()).toBeVisible();
				const d = await a.getAttribute('aria-describedby'); await expect(h.stage.locator('[id="' + d + '"]')).toContainText('Shortcut:');
				// items without a shortcut: tooltip only when collapsed
				await h.page.mouse.move(0, 0);
				await h.stage.getByTestId('sb-b').hover();
				if (collapsed) await expect(h.page.getByRole('tooltip')).toHaveText('Bravo', { timeout: 2000 });
				else { await h.page.waitForTimeout(600); await expect(h.page.getByRole('tooltip')).toHaveCount(0); }
			});

		test('custom icon definition renders, item and child attrs are forwarded', async ({ h }) => {
			await h.mount('Sidebar', { collapsed: false }, { props: { items: sbItems() } });
			await expect(h.stage.getByTestId('sb-b').locator('svg circle[data-testid="custom-def"]')).toHaveCount(1);
			await expect(h.stage.getByTestId('sb-b')).toHaveRole('link');
			await h.stage.getByRole('button', { name: /Group/ }).click();
			await expect(h.stage.getByTestId('sb-child')).toBeVisible();
		});

		test('expanded items with a shortcut keep full width', async ({ h }) => {
			await h.mount('Sidebar', { collapsed: false }, { props: { items: sbItems() } });
			const [a, nav] = [await h.stage.getByTestId('sb-a').boundingBox(), await h.stage.getByRole('navigation').boundingBox()];
			expect(a!.width).toBeGreaterThan(nav!.width - 24);
		});
	});

if (wanted('MenuButton'))
	test.describe('MenuButton forwards rest', () => {
		for (const iconOnly of [false, true])
			test(`data-testid reaches the trigger button (iconOnly=${iconOnly})`, async ({ h }) => {
				await h.mount('MenuButton', { iconOnly, icon: true }, { props: { 'data-testid': 'mb-x', title: 'Open' } });
				const t = h.stage.getByTestId('mb-x');
				await expect(t).toHaveRole('button');
				await expect(t).toHaveAttribute('aria-haspopup', 'menu');
				await t.click();
				await expect(h.page.getByRole('menu').first()).toBeVisible();
			});
	});

if (wanted('Toaster'))
	test('Toaster forwards rest to the region root', async ({ h }) => {
		await h.mount('Toaster', {});
		const r = h.page.getByTestId('toaster');
		await expect(r).toHaveRole('region');
		await expect(r).toHaveClass(/tr-toaster/);
	});

if (wanted('Checkbox') || wanted('Switch') || wanted('RadioGroup'))
	test.describe('native inputs are checkable without force', () => {
		test('Checkbox', async ({ h }) => {
			await h.mount('Checkbox', { children: true, checked: false });
			const c = h.stage.getByTestId('cb');
			await c.check();
			expect(await h.val('checked')).toBe(true);
			await c.uncheck();
			expect(await h.val('checked')).toBe(false);
			// the overlay is the same size as the visible box and sits over it
			const [i, b] = [await c.boundingBox(), await h.stage.locator('.box').boundingBox()];
			expect(Math.abs(i!.x - b!.x)).toBeLessThan(1);
			expect(Math.abs(i!.width - b!.width)).toBeLessThan(1);
			// keyboard + focus ring unchanged
			await c.focus();
			await h.page.keyboard.press('Space');
			expect(await h.val('checked')).toBe(true);
			// clicking the label text still toggles
			await h.stage.getByText('Accept').click();
			expect(await h.val('checked')).toBe(false);
		});

		test('Switch', async ({ h }) => {
			await h.mount('Switch', { children: true, checked: false });
			const s = h.stage.getByTestId('sw');
			await s.check();
			expect(await h.val('checked')).toBe(true);
			await s.uncheck();
			expect(await h.val('checked')).toBe(false);
			await s.focus();
			await h.page.keyboard.press('Space');
			expect(await h.val('checked')).toBe(true);
			await h.stage.getByText('Notifications').click();
			expect(await h.val('checked')).toBe(false);
		});

		test('RadioGroup', async ({ h }) => {
			await h.mount('RadioGroup', { label: true });
			await expect(h.stage.getByTestId('rg')).toHaveRole('group');
			await h.stage.getByTestId('rg-b').check();
			expect(await h.val('value')).toBe('b');
			await h.stage.getByTestId('rg-a').check();
			expect(await h.val('value')).toBe('a');
			await h.page.keyboard.press('ArrowDown');
			expect(await h.val('value')).toBe('b');
		});
	});

if (wanted('Navbar'))
	test.describe('Navbar brand and region attrs', () => {
		test('brand renders at the start, before the start content', async ({ h }) => {
			await h.mount('Navbar', { brand: true, start: true, end: true });
			const [b, s] = [await h.stage.getByText('Acme').boundingBox(), await h.stage.getByText('Brand', { exact: true }).boundingBox()];
			expect(b!.x).toBeLessThan(s!.x);
			await expect(h.stage.getByRole('link')).toHaveCount(0);
			await expect(h.stage.locator('.brand')).toHaveCSS('font-weight', '700');
		});

		test('brandHref wraps the brand in a home link', async ({ h }) => {
			await h.mount('Navbar', { brand: true, menu: true }, { props: { brandHref: '/home' } });
			const l = h.stage.getByRole('link', { name: 'Acme' });
			await expect(l).toHaveAttribute('href', '/home');
			await l.focus();
			await l.hover();
		});

		for (const [align, contained] of [['center', false], ['end', true]] as const)
			test(`brand with collapseBelow (${align}, contained=${contained})`, async ({ h }) => {
				await h.page.setViewportSize({ width: 500, height: 900 });
				try {
					await h.mount('Navbar', { brand: true, menu: true, end: true, menuAlign: align, contained, collapseBelow: 700 }, { props: { brandHref: '/' } });
					await expect(h.stage.getByRole('link', { name: 'Acme' })).toBeVisible();
					await h.stage.getByRole('button', { name: 'Menu' }).click();
					await expect(h.page.getByRole('navigation', { name: 'Site' })).toBeVisible();
				} finally { await h.page.setViewportSize({ width: 1100, height: 900 }); }
			});

		test('rest goes to the header; region attrs to the regions', async ({ h }) => {
			await h.mount('Navbar', { start: true, center: true, end: true }, { props: { 'data-testid': 'nb', startAttrs: { 'data-testid': 'nb-s' }, centerAttrs: { 'data-testid': 'nb-c' }, endAttrs: { 'data-testid': 'nb-e' } } });
			await expect(h.stage.getByTestId('nb')).toHaveRole('banner');
			await expect(h.stage.getByTestId('nb-s')).toContainText('Brand');
			await expect(h.stage.getByTestId('nb-c')).toContainText('Center');
			await expect(h.stage.getByTestId('nb-e')).toContainText('End');
		});
	});

if (wanted('Toaster'))
	test('Toaster: focus moving between a toast\'s own buttons keeps it paused; leaving while hovered keeps it paused', async ({ h }) => {
		await h.mount('Toaster', { intent: 'primary', timeout: 0, count: 0 });
		await h.page.mouse.move(0, 0);
		await h.page.evaluate(() => (window as any).__toast.toasts.push('Saved', { timeout: 900, action: { label: 'Retry', run: () => {} } }));
		const toast = h.page.getByTestId('toaster').locator('.toast');
		await toast.getByRole('button', { name: 'Retry' }).focus();
		await h.page.keyboard.press('Tab'); // Retry -> Dismiss, both inside the same toast
		await h.page.waitForTimeout(1300);
		await expect(toast).toHaveCount(1);
		// hover the toast, then move focus out: still paused because the pointer is inside
		await toast.hover();
		await h.page.evaluate(() => (document.activeElement as HTMLElement).blur());
		await h.page.waitForTimeout(1300);
		await expect(toast).toHaveCount(1);
		await h.page.mouse.move(0, 0);
		await expect(toast).toHaveCount(0, { timeout: 3000 });
	});
