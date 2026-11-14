import { test, expect } from './fixtures';
import { wanted } from './helpers';

// #191: SplitPane `narrow` ('stack' | 'first' | 'second') below `breakpoint` (default NARROW_BREAKPOINT = 640), by CSS alone.
const vp = (h: any, width: number) => h.page.setViewportSize({ width, height: 800 });
const box = async (h: any, id: string) => (await h.stage.getByTestId(id).boundingBox())!;
const mount = (h: any, props: Record<string, unknown>, combo: Record<string, unknown> = {}) =>
	h.mount('SplitPane', { orientation: 'horizontal', size: 50, minFirst: 0, ...combo }, { props });

if (wanted('SplitPane'))
	test.describe('SplitPane: narrow layout', () => {
		test('without `narrow` the split stays side by side at any width', async ({ h }) => {
			await mount(h, {});
			await vp(h, 400);
			const [a, b] = [await box(h, 'first'), await box(h, 'second')];
			expect(b.x).toBeGreaterThan(a.x + a.width - 1);
			await expect(h.stage.getByRole('separator')).toBeVisible();
		});

		test('stack: panes sit one above the other without the divider, at or below the default 640, side by side above it', async ({ h }) => {
			await mount(h, { narrow: 'stack' });
			await vp(h, 640);
			const [a, b] = [await box(h, 'first'), await box(h, 'second')];
			expect(Math.round(a.x)).toBe(Math.round(b.x));
			expect(b.y).toBeGreaterThanOrEqual(a.y + a.height - 1);
			expect(Math.round(a.width)).toBe(Math.round(b.width));
			await expect(h.stage.getByRole('separator')).toBeHidden();
			await vp(h, 641);
			const [c, d] = [await box(h, 'first'), await box(h, 'second')];
			expect(d.x).toBeGreaterThan(c.x + c.width - 1);
			await expect(h.stage.getByRole('separator')).toBeVisible();
		});

		test('stack scrolls when the panes are taller than the container', async ({ h }) => {
			await mount(h, { narrow: 'stack' });
			await vp(h, 400);
			await h.stage.locator('.split').evaluate((e: HTMLElement) => { e.style.height = '300px'; });
			await h.stage.getByTestId('first').evaluate((e: HTMLElement) => { e.style.height = '2000px'; });
			const m = await h.stage.locator('.split').evaluate((e: HTMLElement) => ({ sh: e.scrollHeight, ch: e.clientHeight, oy: getComputedStyle(e).overflowY }));
			expect(m.sh).toBeGreaterThan(m.ch);
			expect(m.oy).toBe('auto');
		});

		for (const pane of ['first', 'second'] as const)
			test(`'${pane}' shows only that pane at full width, the other stays mounted`, async ({ h }) => {
				await mount(h, { narrow: pane });
				await vp(h, 400);
				const other = pane === 'first' ? 'second' : 'first';
				await expect(h.stage.getByTestId(pane)).toBeVisible();
				await expect(h.stage.getByTestId(other)).toBeHidden();
				await expect(h.stage.getByTestId(other)).toHaveCount(1);
				await expect(h.stage.getByRole('separator')).toBeHidden();
				const split = (await h.stage.locator('.split').boundingBox())!;
				expect(Math.round((await box(h, pane)).width)).toBe(Math.round(split.width - 2));
				await vp(h, 900);
				await expect(h.stage.getByTestId(other)).toBeVisible();
			});

		test('a custom breakpoint (number or CSS length) moves the switch; the size value is not touched', async ({ h }) => {
			await mount(h, { narrow: 'first', breakpoint: 900 });
			await vp(h, 900);
			await expect(h.stage.getByTestId('second')).toBeHidden();
			await vp(h, 901);
			await expect(h.stage.getByTestId('second')).toBeVisible();
			await mount(h, { narrow: 'second', breakpoint: '30rem' });
			await vp(h, 480);
			await expect(h.stage.getByTestId('first')).toBeHidden();
			await vp(h, 481);
			await expect(h.stage.getByTestId('first')).toBeVisible();
			expect(await h.val('size')).toBe(50);
		});

		test('a vertical split stacks too, and unsafe breakpoint characters cannot end the rule', async ({ h }) => {
			await mount(h, { narrow: 'stack', breakpoint: '700px}body{display:none' }, { orientation: 'vertical' });
			await vp(h, 500);
			await expect(h.page.locator('body')).toBeVisible();
			const [a, b] = [await box(h, 'first'), await box(h, 'second')];
			expect(b.y).toBeGreaterThanOrEqual(a.y + a.height - 1);
		});

		test('emulated touch phone: the stacked layout applies on a real mobile context', async ({ browser }) => {
			const ctx = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 700 } });
			const page = await ctx.newPage();
			await page.goto(`http://localhost:${process.env.PW_PORT ?? 5199}/__harness`);
			await page.locator('#stage[data-ready="true"]').waitFor();
			await page.evaluate(() => (window as any).__h.mount('SplitPane', { orientation: 'horizontal', size: 50, minFirst: 0 }, { props: { narrow: 'stack' } }));
			const a = (await page.getByTestId('first').boundingBox())!, b = (await page.getByTestId('second').boundingBox())!;
			expect(b.y).toBeGreaterThanOrEqual(a.y + a.height - 1);
			await expect(page.getByRole('separator')).toBeHidden();
			await ctx.close();
		});
	});
