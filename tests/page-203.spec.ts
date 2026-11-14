import { test, expect } from './fixtures';
import { wanted } from './helpers';

// ───────────────────────────── Page / PageHeader / IconTile (#203)
if (wanted('Page'))
	test.describe('Page and PageHeader', () => {
		test('header anatomy: tile, heading with data-testid, subtitle, meta, actions, toolbar', async ({ h }) => {
			await h.mount('Page', { icon: true, subtitle: true, meta: true, actions: true, toolbar: true });
			const title = h.stage.getByTestId('page-title');
			await expect(title).toHaveText('Datasets');
			expect(await title.evaluate((e) => e.tagName)).toBe('H1');
			await expect(h.stage.locator('.sub')).toHaveText('acme / main');
			await expect(h.stage.getByTestId('meta')).toBeVisible();
			await expect(h.stage.getByTestId('act')).toBeVisible();
			await expect(h.stage.getByRole('group', { name: 'Views' })).toBeVisible();
			const tile = h.stage.locator('.tile');
			expect((await tile.boundingBox())!.width).toBe(36);
			await expect(tile).toHaveAttribute('aria-hidden', 'true');
			expect(await h.audit()).toEqual([]);
		});

		test('compact: 28px tile, one row, no subtitle line, long title truncates', async ({ h }) => {
			await h.mount('PageHeader', { icon: true, subtitle: true, compact: true, actions: true, toolbar: true, longTitle: true }, { width: 900 });
			expect((await h.stage.locator('.tile').boundingBox())!.width).toBe(28);
			await expect(h.stage.locator('.sub')).toHaveCount(0);
			const t = (await h.stage.getByTestId('page-title').boundingBox())!;
			const a = (await h.stage.getByTestId('act').boundingBox())!;
			const tb = (await h.stage.getByTestId('tb1').boundingBox())!;
			expect(Math.abs(t.y + t.height / 2 - (a.y + a.height / 2))).toBeLessThan(12);
			expect(Math.abs(t.y + t.height / 2 - (tb.y + tb.height / 2))).toBeLessThan(12);
			expect(await h.stage.getByTestId('page-title').evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(true);
		});

		test('data-* goes to the heading, other attributes and class to the root', async ({ h }) => {
			await h.mount('Page', {}, { props: { 'aria-label': 'Datasets page', class: 'extra' } });
			await expect(h.stage.locator('.page.extra')).toHaveAttribute('aria-label', 'Datasets page');
			await expect(h.stage.getByTestId('page-title')).toHaveCount(1);
			await h.mount('PageHeader', { icon: true }, { props: { 'aria-label': 'Hdr', class: 'extra' } });
			await expect(h.stage.locator('header.extra')).toHaveAttribute('aria-label', 'Hdr');
		});

		test('a Page without children has an empty body; IconTile takes a class and attributes', async ({ h }) => {
			await h.mount('Page', {}, { omit: ['children'] });
			await expect(h.stage.locator('.body')).toBeEmpty();
			await h.mount('IconTile', {}, { props: { class: 'extra', 'data-testid': 'tile' } });
			await expect(h.stage.getByTestId('tile')).toHaveClass(/extra/);
			await h.mount('IconTile', {}, { props: { class: null, 'data-testid': 'tile' } });
			await expect(h.stage.getByTestId('tile')).toHaveClass(/^tile /);
			await h.mount('PageHeader', {}, { props: { class: null } });
			await expect(h.stage.locator('header.ph')).toHaveCount(1);
			await h.mount('Page', {}, { props: { class: null } });
			await expect(h.stage.locator('.page')).toHaveCount(1);
		});

		test('level changes the heading element', async ({ h }) => {
			await h.mount('PageHeader', { level: 2 });
			expect(await h.stage.getByTestId('page-title').evaluate((e) => e.tagName)).toBe('H2');
		});

		test('narrow container: actions wrap under the title, the toolbar scrolls and the page does not', async ({ h }) => {
			await h.mount('PageHeader', { icon: true, subtitle: true, actions: true, toolbar: true }, { width: 300 });
			const t = (await h.stage.getByTestId('page-title').boundingBox())!;
			const a = (await h.stage.getByTestId('act').boundingBox())!;
			expect(a.y).toBeGreaterThan(t.y + t.height - 1);
			const m = await h.stage.locator('.tb').evaluate((e) => ({ ow: getComputedStyle(e).overflowX, sw: e.scrollWidth, cw: e.clientWidth }));
			expect(m.ow).toBe('auto');
			expect(m.sw).toBeGreaterThan(m.cw);
			expect(await h.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
			// wide: the actions sit on the title row
			await h.mount('PageHeader', { actions: true }, { width: 900 });
			const t2 = (await h.stage.getByTestId('page-title').boundingBox())!;
			const a2 = (await h.stage.getByTestId('act').boundingBox())!;
			expect(a2.y).toBeLessThan(t2.y + t2.height);
		});

		test('body: padded scrolling column; fill removes padding and scroll', async ({ h }) => {
			await h.mount('Page', {});
			const body = h.stage.locator('.body');
			await expect(body).toHaveCSS('padding-top', '16px');
			await expect(body).toHaveCSS('overflow-y', 'auto');
			await h.mount('Page', { fill: true });
			await expect(h.stage.locator('.body')).toHaveCSS('padding-top', '0px');
			await expect(h.stage.locator('.body')).toHaveCSS('overflow-y', 'hidden');
		});

		test('phones use the smaller body gap', async ({ h }) => {
			await h.mount('Page', {}, { width: 360 });
			await h.page.setViewportSize({ width: 360, height: 800 });
			await expect(h.stage.locator('.body')).toHaveCSS('row-gap', '12px');
		});
	});

if (wanted('PageShell'))
	test.describe('Page inside Shell main', () => {
		test('a tall body scrolls inside the Page; header stays, main does not scroll', async ({ h }) => {
			await h.mount('PageShell', {});
			const main = h.stage.locator('main');
			const body = h.stage.locator('.page .body');
			const m = await main.evaluate((e) => ({ sh: e.scrollHeight, ch: e.clientHeight }));
			expect(m.sh).toBeLessThanOrEqual(m.ch + 1);
			const before = (await h.stage.getByTestId('page-title').boundingBox())!.y;
			await body.evaluate((e) => (e.scrollTop = e.scrollHeight));
			await expect(h.stage.getByTestId('b2')).toBeInViewport();
			expect((await h.stage.getByTestId('page-title').boundingBox())!.y).toBe(before);
		});

		test('fill: the child takes the rest of the page', async ({ h }) => {
			await h.mount('PageShell', { fill: true });
			const page = (await h.stage.locator('.page').boundingBox())!;
			const hd = (await h.stage.locator('.ph').boundingBox())!;
			const fill = (await h.stage.getByTestId('fill').boundingBox())!;
			expect(Math.abs(fill.height - (page.height - hd.height))).toBeLessThanOrEqual(1);
			expect(await h.stage.locator('main').evaluate((e) => e.scrollHeight <= e.clientHeight + 1)).toBe(true);
		});
	});

if (wanted('IconTile'))
	test.describe('IconTile', () => {
		test('sizes', async ({ h }) => {
			await h.mount('IconTile', { size: 'sm' });
			expect((await h.stage.locator('.tile').boundingBox())!.width).toBe(28);
			await h.mount('IconTile', { size: 'md', iconKind: 'snippet' });
			expect((await h.stage.locator('.tile').boundingBox())!.width).toBe(36);
			await expect(h.stage.getByTestId('custom-icon')).toBeVisible();
		});
	});
