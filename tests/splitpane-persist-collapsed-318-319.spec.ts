import { test, expect } from './fixtures';
import { wanted } from './helpers';

// #318: `persist` also saves `collapsed` (JSON), and still restores a bare size stored by earlier versions.
// #319: `collapsedSize` keeps a visible bar (with the expand button and `collapsedLabel`) where a collapsed pane would leave a hairline.
const key = 'tr-test-split-318';
const ls = (h: any) => ({
	get: (k: string) => h.page.evaluate((x: string) => localStorage.getItem(x), k),
	set: (k: string, v: string) => h.page.evaluate(([x, y]: string[]) => localStorage.setItem(x, y), [k, v]),
	del: (k: string) => h.page.evaluate((x: string) => localStorage.removeItem(x), k)
});
// the split fills its parent, so give the stage a definite height (a mount resets it)
const mount = async (h: any, props: Record<string, unknown>, combo: Record<string, unknown> = {}) => {
	await h.mount('SplitPane', { orientation: 'horizontal', size: '200px', ...combo }, { props: { minFirst: 100, ...props } });
	await h.stage.evaluate((e: HTMLElement) => { e.style.height = '300px'; });
};
const split = (h: any) => h.stage.locator('.split');
const rail = (h: any) => h.stage.locator('.rail');
const box = async (l: any) => (await l.boundingBox())!;
const vp = (h: any, width: number) => h.page.setViewportSize({ width, height: 800 });

if (wanted('SplitPane'))
	test.describe('SplitPane: persist collapsed (#318)', () => {
		test.afterEach(async ({ h }) => { await ls(h).del(key); });

		test('collapsed is written with the size, restored on mount, and a bare stored size still restores', async ({ h }) => {
			const s = ls(h);
			await s.set(key, JSON.stringify({ size: '260px', collapsed: true }));
			await mount(h, { persist: key, collapsible: 'first' });
			await expect(split(h)).toHaveAttribute('data-collapsed', 'first');
			await expect.poll(() => h.val('size')).toBe('260px');
			await h.stage.getByRole('button', { name: 'Expand first pane' }).click();
			await expect(split(h)).not.toHaveAttribute('data-collapsed', /.*/);
			await expect.poll(() => s.get(key)).toBe('{"size":"260px","collapsed":false}');
			await h.stage.getByRole('button', { name: 'Collapse first pane' }).click();
			await expect.poll(() => s.get(key)).toBe('{"size":"260px","collapsed":true}');

			// the old format: just the size; collapsed keeps what the page gave it
			await s.set(key, '300px');
			await mount(h, { persist: key, collapsible: 'first' });
			await expect.poll(() => h.val('size')).toBe('300px');
			await expect(split(h)).not.toHaveAttribute('data-collapsed', /.*/);
			await expect.poll(() => s.get(key)).toBe('{"size":"300px","collapsed":false}');
			await s.set(key, '35');
			await mount(h, { persist: key }, { size: 50 });
			await expect.poll(() => h.val('size')).toBe(35);

			// only collapsed differs from the page: it is applied, the size is not touched
			await s.set(key, '{"size":"200px","collapsed":true}');
			await mount(h, { persist: key, collapsible: 'second' });
			await expect(split(h)).toHaveAttribute('data-collapsed', 'second');

			// damaged JSON and wrong types are ignored and overwritten
			await s.set(key, '{"size":');
			await mount(h, { persist: key, collapsible: 'first' });
			await expect.poll(() => s.get(key)).toBe('{"size":"200px","collapsed":false}');
			await s.set(key, '{"size":{},"collapsed":"yes"}');
			await mount(h, { persist: key, collapsible: 'first' });
			await expect.poll(() => s.get(key)).toBe('{"size":"200px","collapsed":false}');
			await s.set(key, '{"size":"wide","collapsed":false}');
			await mount(h, { persist: key });
			await expect.poll(() => s.get(key)).toBe('{"size":"200px","collapsed":false}');
			await s.set(key, '{"size":1e999}');
			await mount(h, { persist: key });
			await expect.poll(() => s.get(key)).toBe('{"size":"200px","collapsed":false}');
		});
	});

if (wanted('SplitPane'))
	test.describe('SplitPane: collapsedSize bar (#319)', () => {
		test('without collapsedSize a collapsed pane leaves only the hairline and the divider button', async ({ h }) => {
			await mount(h, { collapsible: 'first', collapsed: true, collapsedLabel: 'Layers' });
			await expect(rail(h)).toHaveCount(0);
			expect((await box(h.stage.getByTestId('first'))).width).toBeLessThan(1);
			await expect(h.stage.getByRole('button', { name: 'Expand first pane' })).toHaveAttribute('tabindex', '-1');
			await expect(h.stage.getByText('Layers')).toHaveCount(0);
		});

		test('horizontal, first collapsed: a bar of that size on the left holds the button and the rotated label; a click expands', async ({ h }) => {
			await mount(h, { collapsible: 'first', collapsed: true, collapsedSize: 32, collapsedLabel: 'Layers' });
			const r = await box(rail(h));
			const sp = await box(split(h));
			expect(r.width).toBeCloseTo(32, 0);
			expect(r.height).toBeCloseTo(sp.height - 2, 0);
			expect(r.x - sp.x).toBeLessThanOrEqual(2);
			const second = await box(h.stage.getByTestId('second'));
			expect(second.x).toBeGreaterThanOrEqual(r.x + r.width);
			await expect(h.stage.getByTestId('first')).toBeHidden();
			const label = h.stage.getByText('Layers');
			await expect(label).toBeVisible();
			expect(await label.evaluate((e: HTMLElement) => getComputedStyle(e).writingMode)).toBe('vertical-rl');
			const btn = h.stage.getByRole('button', { name: 'Expand first pane' });
			await expect(btn).toHaveAttribute('aria-expanded', 'false');
			await expect(btn).not.toHaveAttribute('tabindex', '-1');
			// the label is decorative: it does not rename the button
			await expect(h.stage.getByRole('button', { name: 'Layers' })).toHaveCount(0);
			await rail(h).click({ position: { x: 16, y: 150 } }); // empty part of the bar
			await expect(rail(h)).toHaveCount(0);
			await expect(h.stage.getByTestId('first')).toBeVisible();
			expect((await box(h.stage.locator('.pane.first'))).width).toBeCloseTo(200, 0);
		});

		test('the button is reached by keyboard and Enter expands; the divider still works too', async ({ h }) => {
			await mount(h, { collapsible: 'first', collapsed: true, collapsedSize: '2rem' });
			expect((await box(rail(h))).width).toBeCloseTo(32, 0);
			const btn = h.stage.getByRole('button', { name: 'Expand first pane' });
			await btn.focus();
			await expect(btn).toBeFocused();
			await h.page.keyboard.press('Enter');
			await expect(rail(h)).toHaveCount(0);
			await h.stage.getByRole('button', { name: 'Collapse first pane' }).click();
			await expect(rail(h)).toBeVisible();
			await h.stage.getByRole('separator').focus();
			await h.page.keyboard.press('Enter');
			await expect(rail(h)).toHaveCount(0);
		});

		test('horizontal, second collapsed and sizeFrom="second": the bar sits on the right edge', async ({ h }) => {
			await mount(h, { collapsible: 'second', collapsed: true, collapsedSize: 28, collapsedLabel: 'Details' });
			let r = await box(rail(h));
			const sp = await box(split(h));
			expect(r.width).toBeCloseTo(28, 0);
			expect(sp.x + sp.width - (r.x + r.width)).toBeLessThanOrEqual(2);
			expect((await box(h.stage.locator('.pane.first'))).width).toBeCloseTo(sp.width - 2 - 1 - 28, 0);

			await mount(h, { collapsible: 'second', sizeFrom: 'second', collapsed: true, collapsedSize: 28 });
			r = await box(rail(h));
			expect(r.width).toBeCloseTo(28, 0);
			await expect(h.stage.getByTestId('second')).toBeHidden();
			await h.stage.getByRole('button', { name: 'Expand second pane' }).click();
			expect((await box(h.stage.locator('.pane.second'))).width).toBeCloseTo(200, 0);

			await mount(h, { collapsible: 'first', sizeFrom: 'second', collapsed: true, collapsedSize: 28 });
			expect((await box(rail(h))).x - (await box(split(h))).x).toBeLessThanOrEqual(2);
			await expect(h.stage.getByTestId('first')).toBeHidden();
		});

		test('vertical: a horizontal strip of that height, top or bottom, with an unrotated label', async ({ h }) => {
			await mount(h, { collapsible: 'first', collapsed: true, collapsedSize: 30, collapsedLabel: 'Console' }, { orientation: 'vertical' });
			let r = await box(rail(h));
			const sp = await box(split(h));
			expect(r.height).toBeCloseTo(30, 0);
			expect(r.width).toBeCloseTo(sp.width - 2, 0);
			expect(r.y - sp.y).toBeLessThanOrEqual(2);
			expect(await h.stage.getByText('Console').evaluate((e: HTMLElement) => getComputedStyle(e).writingMode)).toBe('horizontal-tb');
			await h.stage.getByRole('button', { name: 'Expand first pane' }).click();
			await expect(rail(h)).toHaveCount(0);

			await mount(h, { collapsible: 'second', collapsed: true, collapsedSize: 30 }, { orientation: 'vertical' });
			r = await box(rail(h));
			expect(r.height).toBeCloseTo(30, 0);
			const sp2 = await box(split(h));
			expect(sp2.y + sp2.height - (r.y + r.height)).toBeLessThanOrEqual(2);
			expect((await box(h.stage.locator('.pane.first'))).height).toBeCloseTo(sp2.height - 2 - 1 - 30, 0);
		});

		test('narrow="stack": the bar and divider are dropped and both panes show; wide again, the bar is back', async ({ h }) => {
			await mount(h, { collapsible: 'first', collapsed: true, collapsedSize: 32, narrow: 'stack' }, { size: 50 });
			await vp(h, 500);
			await expect(rail(h)).toBeHidden();
			await expect(h.stage.getByTestId('first')).toBeVisible();
			await expect(h.stage.getByTestId('second')).toBeVisible();
			await vp(h, 900);
			await expect(rail(h)).toBeVisible();
			await expect(h.stage.getByTestId('first')).toBeHidden();
		});

		test('the bar has no accessibility violations', async ({ h }) => {
			await mount(h, { collapsible: 'first', collapsed: true, collapsedSize: 32, collapsedLabel: 'Layers' });
			expect(await h.axe()).toEqual([]);
			expect(await h.audit()).toEqual([]);
		});
	});
