import { test, expect } from './fixtures';

// New built-in glyphs (#86): each renders path content and stays inside the 16×16 viewBox.
test.describe('icons: sun, moon, monitor, chat, sign-in, sign-out', () => {
	for (const name of ['sun', 'moon', 'monitor', 'chat', 'sign-out', 'sign-in']) {
		test(`${name} renders and fits the 16x16 box`, async ({ h }) => {
			for (const size of [16, 24, 32]) {
				await h.mount('Icon', { name, size, title: false });
				const svg = h.stage.locator('svg.tr-icon');
				await expect(svg).toHaveAttribute('viewBox', '0 0 16 16');
				const r = await svg.evaluate((e: SVGSVGElement) => {
					const b = e.getBBox();
					return { n: e.children.length, len: e.innerHTML.length, x: b.x, y: b.y, r: b.x + b.width, b: b.y + b.height };
				});
				expect(r.n).toBeGreaterThan(0);
				expect(r.len).toBeGreaterThan(20);
				// half the 1.5px stroke (0.75) must still fit inside the box
				expect(r.x).toBeGreaterThanOrEqual(0.75);
				expect(r.y).toBeGreaterThanOrEqual(0.75);
				expect(r.r).toBeLessThanOrEqual(15.25);
				expect(r.b).toBeLessThanOrEqual(15.25);
			}
		});
	}
});
