import { test, expect } from './fixtures';
import { wanted } from './helpers';

if (wanted('StatTile'))
	test.describe('StatTile · size auto', () => {
		const mountTile = (h: any, props: Record<string, unknown>) =>
			h.mount('StatTile', { value: 'number', format: false, delta: 'up', good: 'up', spark: false }, { props: { label: 'Revenue', value: 12480, size: 'auto', ...props } });
		const px = (h: any, sel: string, prop: string) => h.stage.locator(sel).first().evaluate((el: Element, p: string) => parseFloat(getComputedStyle(el).getPropertyValue(p)), prop);
		const width = (h: any, w: number) => h.stage.evaluate((el: HTMLElement, v: number) => (el.style.width = `${v}px`), w);

		test('value size and padding follow the container width, within the clamp', async ({ h }) => {
			await mountTile(h, {});
			await width(h, 120);
			expect(await px(h, '.value', 'font-size')).toBe(20);
			const smallPad = await px(h, '.tile', 'padding-left');
			await width(h, 300);
			const mid = await px(h, '.value', 'font-size');
			expect(mid).toBeGreaterThan(20);
			expect(mid).toBeLessThan(56);
			await width(h, 800);
			expect(await px(h, '.value', 'font-size')).toBe(56);
			expect(await px(h, '.tile', 'padding-left')).toBeGreaterThan(smallPad);
			expect((await h.stage.locator('.tile').boundingBox())!.height).toBeGreaterThan(40);
		});
		test('--trc-stat-value-size still overrides', async ({ h }) => {
			await width(h, 800);
			await h.stage.evaluate((el: HTMLElement) => el.style.setProperty('--trc-stat-value-size', '30px'));
			await mountTile(h, {});
			expect(await px(h, '.value', 'font-size')).toBe(30);
		});
		test('fills a grid cell of fixed height', async ({ h }) => {
			await h.stage.evaluate((el: HTMLElement) => {
				el.style.width = '300px';
				el.style.display = 'grid';
				el.style.gridTemplateRows = '200px';
			});
			await mountTile(h, {});
			expect((await h.stage.locator('.tile').boundingBox())!.height).toBeCloseTo(200, 0);
		});
	});
