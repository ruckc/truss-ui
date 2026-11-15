import { test, expect } from './fixtures';
import { wanted } from './helpers';

// ───────────────────────────── PageHeader inset (#218)
if (wanted('Page'))
	test.describe('PageHeader inset', () => {
		const pad = (h: any, sel = 'header.ph') => h.stage.locator(sel).evaluate((e: HTMLElement) => { const c = getComputedStyle(e); return [c.paddingTop, c.paddingRight, c.paddingBottom, c.paddingLeft]; });

		test('default is unchanged on its own: 12px / 16px; compact 8px / 12px', async ({ h }) => {
			await h.mount('PageHeader', {});
			expect(await pad(h)).toEqual(['12px', '16px', '12px', '16px']);
			await h.mount('PageHeader', { compact: true });
			expect(await pad(h)).toEqual(['8px', '12px', '8px', '12px']);
		});

		test('inset sm and none; none puts the title flush with the header edge', async ({ h }) => {
			await h.mount('PageHeader', { inset: 'sm' });
			expect(await pad(h)).toEqual(['8px', '8px', '8px', '8px']);
			await h.mount('PageHeader', { inset: 'zero' });
			expect(await pad(h)).toEqual(['0px', '0px', '0px', '0px']);
			const hd = (await h.stage.locator('header.ph').boundingBox())!;
			const t = (await h.stage.getByTestId('page-title').boundingBox())!;
			expect(t.x).toBe(hd.x);
			await h.mount('PageHeader', { inset: 'zero', compact: true });
			expect(await pad(h)).toEqual(['0px', '0px', '0px', '0px']);
			await expect(h.stage.locator('header.ph')).toHaveAttribute('data-inset', 'none');
		});

		test('--tr-page-header-pad overrides the default padding', async ({ h }) => {
			await h.mount('PageHeader', {});
			await h.stage.evaluate((e: HTMLElement) => e.style.setProperty('--tr-page-header-pad', '2px 3px'));
			expect(await pad(h)).toEqual(['2px', '3px', '2px', '3px']);
			await h.stage.evaluate((e: HTMLElement) => e.style.removeProperty('--tr-page-header-pad'));
		});

		test('in a Page the title lines up with the body content, at desktop and phone widths', async ({ h }) => {
			const x = async () => ({ t: (await h.stage.getByTestId('page-title').boundingBox())!.x, b: (await h.stage.getByTestId('body').boundingBox())!.x });
			try {
				await h.mount('Page', {}, { width: 900 });
				const wide = await x();
				expect(wide.t).toBe(wide.b);
				await h.mount('Page', {}, { width: 360 });
				await h.page.setViewportSize({ width: 360, height: 800 });
				await expect(h.stage.locator('header.ph')).toHaveCSS('padding-left', '12px');
				const narrow = await x();
				expect(narrow.t).toBe(narrow.b);
			} finally {
				await h.page.setViewportSize({ width: 1100, height: 900 });
			}
		});

		test('Page passes inset to its header; none lines the title up with the body edge', async ({ h }) => {
			await h.mount('Page', { inset: 'zero' });
			await expect(h.stage.locator('header.ph')).toHaveCSS('padding-left', '0px');
			await h.mount('Page', { inset: 'sm' });
			await expect(h.stage.locator('header.ph')).toHaveCSS('padding-left', '8px');
			expect(await h.audit()).toEqual([]);
		});
	});
