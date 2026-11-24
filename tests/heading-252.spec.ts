import { test, expect } from './fixtures';

// #252: Heading `size` is independent of `level`, and levels 3 to 6 default to compact sizes (1 and 2 stay display sizes).
test.describe('Heading size (#252)', () => {
	test('size="sm" keeps the semantic level at a small size', async ({ h }) => {
		const px = async (combo: Record<string, unknown>) => {
			await h.mount('Heading', combo);
			return h.stage.locator('.hd').evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
		};
		expect(await px({ level: 3, size: 'sm' })).toBe(12);
		await expect(h.stage.getByRole('heading', { level: 3 })).toHaveText('Heading');
		expect(await px({ level: 3, size: 'md' })).toBe(14);
	});
	test('level 3 to 6 default to compact sizes; levels 1 and 2 stay display sizes', async ({ h }) => {
		const sizes: number[] = [];
		for (const level of [1, 2, 3, 4, 5, 6]) {
			await h.mount('Heading', { level, size: 'none' });
			sizes.push(await h.stage.locator('.hd').evaluate((e) => parseFloat(getComputedStyle(e).fontSize)));
		}
		expect(sizes.slice(2)).toEqual([20, 16, 14, 12]);
		expect(sizes[1]).toBeGreaterThan(24);
		expect(sizes[0]).toBeGreaterThan(sizes[1]);
		await h.mount('Heading', { level: 3, size: 'none' });
		await expect(h.stage.locator('.hd')).toHaveAttribute('data-size', 'xl');
	});
});
