import { test, expect } from './fixtures';
import { wanted } from './helpers';

// #227: SplitPane narrow="first"|"second" gives the visible pane the full height, so a height="fill" DataTable does not collapse.
const vp = (h: any, width: number) => h.page.setViewportSize({ width, height: 844 });
const mount = (h: any, narrow: string) => h.mount('SplitFill', { narrow, boxH: 600 });
const H = (loc: any) => loc.evaluate((e: HTMLElement) => e.getBoundingClientRect().height);

if (wanted('SplitFill'))
	test.describe('SplitPane: narrow modes with a fill-height child (#227)', () => {
		for (const narrow of ['first', 'second'] as const)
			test(`narrow="${narrow}": the visible pane and its DataTable fill the container; the hidden pane stays mounted; above the breakpoint it splits`, async ({ h }) => {
				await mount(h, narrow);
				await vp(h, 390);
				const box = await H(h.stage.getByTestId('box'));
				const visible = h.stage.locator(`.split > .pane.${narrow}`);
				const hidden = h.stage.locator(`.split > .pane.${narrow === 'first' ? 'second' : 'first'}`);
				expect(await H(visible)).toBeGreaterThan(box - 4);
				expect(await H(visible)).toBeLessThanOrEqual(box);
				expect(await H(h.stage.locator('.tr-table'))).toBeGreaterThan(box - 8);
				expect(await H(h.stage.locator('.tr-table-wrap'))).toBeGreaterThan(box / 2);
				await expect(hidden).toBeHidden();
				await expect(hidden).toHaveCount(1);
				await vp(h, 900);
				await expect(hidden).toBeVisible();
				const [a, b] = [await h.stage.locator('.split > .pane.first').boundingBox(), await h.stage.locator('.split > .pane.second').boundingBox()];
				expect(b!.x).toBeGreaterThan(a!.x + a!.width - 1);
				expect(Math.round(a!.height)).toBe(Math.round(b!.height));
			});

		test('stack: a fill-height DataTable keeps a usable height', async ({ h }) => {
			await mount(h, 'stack');
			await vp(h, 390);
			const wrap = h.stage.locator('.tr-table-wrap');
			expect(await H(wrap)).toBeGreaterThan(100);
			expect(await H(h.stage.locator('.split > .pane.first'))).toBeGreaterThanOrEqual(190);
		});
	});

test('server-rendered narrow="second" rule shows only the second pane at 390px without JavaScript', async ({ browser }) => {
	const ctx = await browser.newContext({ baseURL: `http://localhost:${process.env.PW_PORT ?? 5199}`, viewport: { width: 390, height: 844 }, javaScriptEnabled: false });
	try {
		const page = await ctx.newPage();
		await page.goto('/__ssr-splitpane');
		const css = await page.content();
		expect(css).toContain('flex:1 1 auto;min-height:0');
		await expect(page.getByText('First pane')).toBeHidden();
		await expect(page.getByText('Second pane')).toBeVisible();
		const split = (await page.locator('.split').boundingBox())!, pane = (await page.locator('.pane.second').boundingBox())!;
		expect(pane.height).toBeGreaterThan(split.height - 4);
	} finally { await ctx.close(); }
});
