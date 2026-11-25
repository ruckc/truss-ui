import { test, expect } from './fixtures';
import { wanted } from './helpers';

// ───────────────────────────── Page / PageHeader nav line and setPageNav (#275)
if (wanted('Page') && wanted('PageHeader'))
	for (const kind of ['Page', 'PageHeader'] as const)
		test.describe(`${kind} nav line`, () => {
			const hdr = (h: any) => h.stage.locator('header.ph').first();
			const height = async (h: any) => (await hdr(h).boundingBox())!.height;

			test('the nav prop renders inside the header, above the title', async ({ h }) => {
				await h.mount(kind, { nav: 'prop' });
				const own = h.stage.getByTestId('own');
				await expect(hdr(h).locator('.nav').getByTestId('own')).toBeVisible();
				const n = (await own.boundingBox())!;
				const t = (await h.stage.getByTestId('page-title').boundingBox())!;
				const hd = (await hdr(h).boundingBox())!;
				expect(n.y + n.height).toBeLessThanOrEqual(t.y + 1);
				expect(n.y).toBeGreaterThanOrEqual(hd.y);
				expect(await h.audit()).toEqual([]);
			});

			test('it is small and muted, and works with compact, icon, meta, actions and toolbar', async ({ h }) => {
				await h.mount(kind, { nav: 'prop', compact: true, icon: true, meta: true, actions: true, toolbar: true });
				const nav = hdr(h).locator('.nav');
				await expect(nav).toHaveCSS('white-space', 'nowrap');
				expect(parseFloat(await nav.evaluate((e: HTMLElement) => getComputedStyle(e).fontSize))).toBeLessThan(parseFloat(await h.stage.getByTestId('page-title').evaluate((e: HTMLElement) => getComputedStyle(e).fontSize)));
				await expect(h.stage.getByTestId('act')).toBeVisible();
				await h.mount(kind, { nav: 'prop', icon: true, subtitle: true, meta: true, actions: true, toolbar: true });
				await expect(hdr(h).locator('.nav')).toBeVisible();
				await expect(h.stage.getByTestId('tb1')).toBeVisible();
			});

			test('a layout provides it with setPageNav; level 1 inherits, level 2 does not', async ({ h }) => {
				await h.mount(kind, { nav: 'context' });
				await expect(hdr(h).locator('.nav').getByTestId('trail')).toBeVisible();
				await expect(hdr(h).locator('.nav').getByRole('navigation', { name: 'Breadcrumb' })).toBeVisible();
				await h.mount(kind, { nav: 'context', level: 2 });
				await expect(h.stage.getByTestId('trail')).toHaveCount(0);
				await expect(hdr(h).locator('.nav')).toHaveCount(0);
			});

			test('nav={null} opts out of the context', async ({ h }) => {
				await h.mount(kind, { nav: 'null' });
				await expect(h.stage.getByTestId('trail')).toHaveCount(0);
				await expect(hdr(h).locator('.nav')).toHaveCount(0);
			});

			test('the nav prop beats the context, and the trail renders once', async ({ h }) => {
				await h.mount(kind, { nav: 'prop', both: true });
				await expect(h.stage.getByTestId('own')).toHaveCount(1);
				await expect(h.stage.getByTestId('trail')).toHaveCount(0);
				await h.mount(kind, { nav: 'context' });
				await expect(h.stage.getByTestId('trail')).toHaveCount(1);
			});

			test('an empty snippet leaves no space; filling it later makes room', async ({ h }) => {
				await h.mount(kind, {});
				const base = await height(h);
				const baseTitle = (await h.stage.getByTestId('page-title').boundingBox())!.y;
				await h.mount(kind, { nav: 'empty' });
				expect(await height(h)).toBe(base);
				expect((await h.stage.getByTestId('page-title').boundingBox())!.y).toBe(baseTitle);
				expect((await hdr(h).locator('.nav').boundingBox())?.height ?? 0).toBe(0);
				await h.stage.getByTestId('go').click();
				await expect(h.stage.getByTestId('trail')).toBeVisible();
				expect(await height(h)).toBeGreaterThan(base);
			});

			test('it follows reactive state after mount', async ({ h }) => {
				await h.mount(kind, { nav: 'context' });
				await expect(h.stage.getByTestId('trail')).toContainText('Datasets');
				await h.stage.getByTestId('go').click();
				await expect(h.stage.getByTestId('trail')).toContainText('Reports');
				await expect(h.stage.getByTestId('trail')).not.toContainText('Datasets');
			});

			test('a long trail truncates on a phone with no horizontal overflow', async ({ h }) => {
				try {
					await h.page.setViewportSize({ width: 360, height: 800 });
					await h.mount(kind, { nav: 'context', leaf0: 'A very long dataset name that would not fit on one line of a phone', icon: true, meta: true, actions: true }, { width: 360 });
					const nav = hdr(h).locator('.nav');
					await expect(nav).toBeVisible();
					const [sw, cw] = await h.page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
					expect(sw).toBeLessThanOrEqual(cw);
					const [hb, nb] = [(await hdr(h).boundingBox())!, (await nav.boundingBox())!];
					expect(nb.x + nb.width).toBeLessThanOrEqual(hb.x + hb.width + 1);
				} finally {
					await h.page.setViewportSize({ width: 1100, height: 900 });
				}
			});
		});

if (wanted('Page'))
	test.describe('Page inside an overlay', () => {
		for (const overlay of ['dialog', 'drawer'] as const)
			test(`a Page in a ${overlay} does not inherit the layout's nav`, async ({ h }) => {
				await h.mount('Page', { nav: 'context', overlay });
				await expect(h.stage.getByTestId('inner-title')).toBeVisible();
				await expect(h.stage.getByTestId('inner-hdr').locator('.nav')).toHaveCount(0);
				// the page behind the overlay still has it
				await expect(h.stage.locator('header.ph').first().locator('.nav')).toHaveCount(1);
			});
	});
