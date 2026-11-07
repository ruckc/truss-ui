import { test, expect } from './fixtures';
import { sample, title, wanted } from './helpers';

// ───────────────────────────── SkipLink
if (wanted('SkipLink'))
	test.describe('SkipLink', () => {
		for (const [i, c] of sample('SkipLink').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('SkipLink', c);
				const href = c.href === 'none' ? '#main' : (c.href as string);
				const link = h.stage.getByRole('link', { name: c.label ? 'Jump to main' : 'Skip to content' });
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
			expect(await h.page.evaluate(() => location.hash)).toBe('#p2');
		});

		test('keyboard: arrows move across link items, Enter follows', async ({ h }) => {
			await open(h, {});
			await expect(h.page.getByRole('menuitem', { name: 'Page 2' })).toBeFocused();
			await h.page.keyboard.press('ArrowDown');
			await expect(h.page.getByRole('menuitem', { name: 'Page 3' })).toBeFocused();
			await h.page.keyboard.press('Enter');
			expect(await h.page.evaluate(() => location.hash)).toBe('#p2');
		});

		test('onnavigate replaces navigation for plain clicks', async ({ h }) => {
			await open(h, { navigate: true });
			const before = await h.page.evaluate(() => location.hash);
			await h.page.getByRole('menuitem', { name: 'Page 4' }).click();
			expect((await h.events('navigate')).map((e) => e.args[0])).toEqual(['#p3']);
			expect(await h.page.evaluate(() => location.hash)).toBe(before);
			expect(await h.page.evaluate(() => (window as any).__marker)).toBe('kept');
		});

		test('handler-only crumbs still run their handler', async ({ h }) => {
			await open(h, { hrefs: false, handlers: true });
			await h.page.getByRole('menuitem', { name: 'Page 2' }).click();
			expect((await h.events('crumb1')).length).toBe(1);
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
