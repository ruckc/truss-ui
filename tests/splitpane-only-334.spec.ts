import { test, expect } from './fixtures';
import { wanted } from './helpers';

// #334: `only` shows a single pane at full size; the other stays mounted (hidden, inert) and size/collapsed/persist are untouched.
const key = 'tr-test-split-334';
const mount = async (h: any, props: Record<string, unknown>, combo: Record<string, unknown> = {}) => {
	await h.mount('SplitPane', { orientation: 'horizontal', size: '200px', ...combo }, { props: { minFirst: 100, ...props }, bind: ['only'] });
	await h.stage.evaluate((e: HTMLElement) => { e.style.height = '300px'; });
};
const split = (h: any) => h.stage.locator('.split');
const pane = (h: any, which: 'first' | 'second') => h.stage.locator(`.pane.${which}`);
const box = async (l: any) => (await l.boundingBox())!;
const stored = (h: any) => h.page.evaluate((k: string) => localStorage.getItem(k), key);

if (wanted('SplitPane'))
	test.describe('SplitPane: only (#334)', () => {
		test.afterEach(async ({ h }) => { await h.page.evaluate((k: string) => localStorage.removeItem(k), key); });

		for (const orientation of ['horizontal', 'vertical'] as const)
			for (const only of ['first', 'second'] as const)
				test(`only="${only}" (${orientation}) fills the container; the other pane is mounted, hidden and inert`, async ({ h }) => {
					await mount(h, { only }, { orientation });
					const other = only === 'first' ? 'second' : 'first';
					const s = await box(split(h));
					const p = await box(pane(h, only));
					expect(Math.abs(p.width - (s.width - 2))).toBeLessThan(2);
					expect(Math.abs(p.height - (s.height - 2))).toBeLessThan(2);
					await expect(h.stage.getByRole('separator')).toHaveCount(0);
					await expect(h.stage.locator('.divider, .toggle, .rail')).toHaveCount(0);
					await expect(pane(h, other)).toHaveCount(1);
					await expect(pane(h, other)).toBeHidden();
					await expect(pane(h, other)).toHaveAttribute('inert', '');
					await expect(pane(h, only)).not.toHaveAttribute('inert', /.*/);
					await expect(h.stage.getByTestId(only)).toBeVisible();
					await h.page.keyboard.press('Tab');
					expect(await h.page.evaluate(() => document.activeElement?.getAttribute('role'))).not.toBe('separator');
				});

		test('sizeFrom="second" works the same', async ({ h }) => {
			await mount(h, { only: 'second', sizeFrom: 'second' });
			const s = await box(split(h));
			expect(Math.abs((await box(pane(h, 'second'))).width - (s.width - 2))).toBeLessThan(2);
			await h.set('only', 'first');
			expect(Math.abs((await box(pane(h, 'first'))).width - (s.width - 2))).toBeLessThan(2);
		});

		test('clearing only restores the exact layout, collapsed and the persisted value are untouched, and nothing is written meanwhile', async ({ h }) => {
			await mount(h, { persist: key, collapsible: 'first', only: 'second' });
			expect(await stored(h)).toBeNull();
			await h.set('only', undefined);
			await expect(h.stage.getByRole('separator')).toHaveCount(1);
			expect(Math.round((await box(pane(h, 'first'))).width)).toBe(200);
			await expect.poll(() => stored(h)).toBe('{"size":"200px","collapsed":false}');
			await h.stage.getByRole('button', { name: 'Collapse first pane' }).click();
			await expect.poll(() => stored(h)).toBe('{"size":"200px","collapsed":true}');
			const saved = await stored(h);
			await h.set('only', 'first');
			await expect(h.stage.getByRole('separator')).toHaveCount(0);
			await h.settle(150);
			expect(await stored(h)).toBe(saved);
			await h.set('only', undefined); await expect(split(h)).toHaveAttribute('data-collapsed', 'first'); await h.set('only', 'first');
			expect(await h.val('size')).toBe('200px');
			await expect(pane(h, 'first')).not.toHaveAttribute('inert', /.*/);
			await h.set('only', undefined);
			await expect(split(h)).toHaveAttribute('data-collapsed', 'first');
			await expect(pane(h, 'first')).toHaveAttribute('inert', '');
			expect(await stored(h)).toBe(saved);
			await h.stage.getByRole('button', { name: 'Expand first pane' }).click();
			await expect.poll(async () => Math.round((await box(pane(h, 'first'))).width)).toBe(200);
		});

		test('with collapsedSize a collapsed pane shows no bar while only is set, and the bar returns afterwards', async ({ h }) => {
			await mount(h, { collapsible: 'first', collapsed: true, collapsedSize: 28, collapsedLabel: 'Layers', only: 'first' });
			await expect(h.stage.locator('.rail')).toHaveCount(0);
			await expect(h.stage.getByRole('button')).toHaveCount(0);
			await expect(h.stage.getByTestId('first')).toBeVisible();
			const s = await box(split(h));
			expect(Math.abs((await box(pane(h, 'first'))).width - (s.width - 2))).toBeLessThan(2);
			await h.set('only', undefined);
			await expect(h.stage.locator('.rail')).toHaveCount(1);
			await h.set('only', 'second');
			await expect(h.stage.locator('.rail')).toHaveCount(0);
			await expect(h.stage.getByTestId('second')).toBeVisible();
		});

		test('only wins over narrow, in both directions', async ({ h }) => {
			await h.page.setViewportSize({ width: 400, height: 800 });
			await mount(h, { only: 'first', narrow: 'second' });
			await expect(h.stage.getByTestId('first')).toBeVisible();
			await expect(h.stage.getByTestId('second')).toBeHidden();
			await h.set('only', 'second');
			await expect(h.stage.getByTestId('second')).toBeVisible();
			await expect(h.stage.getByTestId('first')).toBeHidden();
			await h.set('only', undefined);
			await expect(h.stage.getByTestId('first')).toBeHidden();
			await expect(h.stage.getByTestId('second')).toBeVisible();
			await h.page.setViewportSize({ width: 1000, height: 800 });
			await expect(h.stage.getByTestId('first')).toBeVisible();
			await expect(h.stage.getByTestId('second')).toBeVisible();
			await h.set('only', 'first');
			await expect(h.stage.getByTestId('second')).toBeHidden();
		});

		test('axe is clean', async ({ h }) => {
			await mount(h, { only: 'first', collapsible: 'first', collapsedSize: 28 });
			expect(await h.axe()).toEqual([]);
			await h.set('only', 'second');
			expect(await h.axe()).toEqual([]);
			await h.set('only', undefined);
			expect(await h.axe()).toEqual([]);
		});
	});
