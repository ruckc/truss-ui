import { test, expect } from './fixtures';
import { wanted } from './helpers';

// ───────────────────────────── PageHeader title priority over a Toolbar overflow="menu" (#219)
if (wanted('PageHeaderToolbar'))
	test.describe('PageHeader compact: title priority', () => {
		const title = (h: any) => h.stage.getByTestId('page-title');
		const clipped = (h: any) => title(h).evaluate((e: HTMLElement) => ({ clipped: e.scrollWidth > e.clientWidth, w: e.getBoundingClientRect().width }));
		const bar = (h: any) => h.stage.getByRole('toolbar', { name: 'Actions' });

		test('at 900px the long title shows in full and the toolbar overflows into the menu first', async ({ h }) => {
			await h.mount('PageHeaderToolbar', {}, { width: 900 });
			const t = await clipped(h);
			expect(t.clipped).toBe(false);
			await expect(title(h)).toHaveText('Sample household budget for the spring planning cycle');
			await expect(bar(h).getByRole('button', { name: 'More actions' })).toBeVisible();
			const hidden = await bar(h).evaluate((e: HTMLElement) => [...e.children].filter((c) => (c as HTMLElement).hidden).length);
			expect(hidden).toBeGreaterThan(0);
			await expect(bar(h).getByRole('button', { name: 'Share with the whole household' })).toBeHidden();
		});

		test('a very long title is bounded: it ellipsises at its max, never below titleMin, and the toolbar keeps room', async ({ h }) => {
			await h.mount('PageHeaderToolbar', { title: 'x'.repeat(300), titleMin: '15rem' }, { width: 800 });
			const t = await clipped(h);
			expect(t.clipped).toBe(true);
			expect(t.w).toBeGreaterThanOrEqual(240 - 1);
			expect(await bar(h).evaluate((e: HTMLElement) => e.getBoundingClientRect().width)).toBeGreaterThan(40);
		});

		test('--tr-page-header-title-min is applied from the titleMin prop', async ({ h }) => {
			await h.mount('PageHeaderToolbar', { titleMin: '9rem' }, { width: 800 });
			expect(await h.stage.locator('header.ph').evaluate((e: HTMLElement) => e.style.getPropertyValue('--tr-page-header-title-min'))).toBe('9rem');
		});

		test('with a wide header everything fits: no menu button', async ({ h }) => {
			await h.mount('PageHeaderToolbar', {}, { width: 1400 });
			await expect(bar(h).getByRole('button', { name: 'More actions' })).toHaveCount(0);
		});

		test('in the narrow (stacked) header the title is whole and a menu toolbar still overflows instead of scrolling', async ({ h }) => {
			await h.mount('PageHeaderToolbar', {}, { width: 700 });
			expect((await clipped(h)).clipped).toBe(false);
			await expect(bar(h).getByRole('button', { name: 'More actions' })).toBeVisible();
		});

		test('non-compact layout is unchanged: the toolbar row sits under the title', async ({ h }) => {
			await h.mount('PageHeaderToolbar', { compact: false }, { width: 800 });
			const a = (await title(h).boundingBox())!;
			const b = (await bar(h).boundingBox())!;
			expect(b.y).toBeGreaterThan(a.y + a.height - 1);
			expect((await clipped(h)).clipped).toBe(false);
		});
	});
