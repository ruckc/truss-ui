import { test, expect } from './fixtures';

/** #173: fit="width" keeps the zoom controls off the nodes. */
type N = { id: string; label: string; x: number; y: number };
type E = { id: string; from: string; to: string };
const node = (id: string, x = 0, y = 0): N => ({ id, label: id, x, y });
const edge = (from: string, to: string): E => ({ id: `${from}-${to}`, from, to });

test.describe('fit="width" keeps the controls clear of the nodes (#173)', () => {
	// an LR chart: the last column sits in the top-right corner, where the controls float
	const flow = () => ({
		nodes: [node('a', 0, 0), node('b', 270, 0), node('c', 540, 0), node('d', 810, 0), node('e', 810, 120)],
		edges: [edge('a', 'b'), edge('b', 'c'), edge('c', 'd'), edge('c', 'e')]
	});
	for (const [name, width] of [['desktop', 1100], ['phone', 340]] as const) {
		test(`${name}: the controls do not intersect any node`, async ({ h }) => {
			await h.page.setViewportSize({ width: Math.max(width + 40, 390), height: 800 });
			await h.mount('Graph', {}, { width, props: { ...flow(), fit: 'width' } });
			await h.page.waitForTimeout(150);
			const ctl = (await h.stage.locator('.controls').boundingBox())!;
			const boxes = await h.stage.locator('.node').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
			expect(boxes).toHaveLength(5);
			for (const b of boxes) {
				const hit = ctl.x < b.x + b.width && b.x < ctl.x + ctl.width && ctl.y < b.y + b.height && b.y < ctl.y + ctl.height;
				expect(hit).toBe(false);
			}
			// still fitted to the width, and the box wraps the content
			const root = (await h.stage.locator('.trg').boundingBox())!;
			for (const b of boxes) expect(b.y + b.height).toBeLessThanOrEqual(root.y + root.height + 0.5);
		});
	}

	test('a static graph has no controls and keeps the tight top padding', async ({ h }) => {
		await h.mount('Graph', {}, { width: 1100, props: { ...flow(), fit: 'width', interactive: false } });
		await expect(h.stage.locator('.controls')).toHaveCount(0);
		const root = (await h.stage.locator('.trg').boundingBox())!;
		const a = (await h.stage.locator('.node[data-id="a"]').boundingBox())!;
		expect(a.y - root.y).toBeLessThan(24);
	});
});
