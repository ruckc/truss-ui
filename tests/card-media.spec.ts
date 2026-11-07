import { test, expect } from './fixtures';

// ───────────────────────────── Card with media only (padding="none", no children)
test.describe('Card media-only', () => {
	test('padding="none" with media and no children has no body element and the media fills the card width', async ({ h }) => {
		await h.mount('Card', { kind: 'static', elevation: 1, padding: 'none', media: true });
		const card = h.stage.locator('.card');
		await expect(card.locator('.bd')).toHaveCount(0);

		const cb = (await card.boundingBox())!;
		const mb = (await h.stage.getByTestId('media').boundingBox())!;
		// the media spans the card's inner width: only the 1px border on each side
		expect(Math.round(mb.x - cb.x)).toBe(1);
		expect(Math.round(cb.x + cb.width - (mb.x + mb.width))).toBe(1);
		expect(Math.round(mb.width)).toBe(Math.round(cb.width - 2));
		expect(await h.audit()).toEqual([]);
	});
});
