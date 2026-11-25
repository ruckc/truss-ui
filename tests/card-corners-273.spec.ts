import { test, expect } from './fixtures';
import type { Locator } from '@playwright/test';

// #273: the header/footer background must not paint over the card's rounded border.
const corners = (loc: Locator) =>
	loc.first().evaluate((el) => {
		const s = getComputedStyle(el);
		return { tl: s.borderTopLeftRadius, tr: s.borderTopRightRadius, br: s.borderBottomRightRadius, bl: s.borderBottomLeftRadius };
	});
const inner = async (stage: Locator) => (await stage.locator('.card').first().evaluate((el) => parseFloat(getComputedStyle(el).borderTopLeftRadius))) - 1;
const SQ = '0px';

for (const theme of ['light', 'dark'] as const) {
	test.describe(`Card header/footer corners (${theme})`, () => {
		for (const kind of ['static', 'link', 'button'] as const) {
			test(`${kind}: header-only rounds all four corners`, async ({ h }) => {
				await h.theme(theme);
				await h.mount('Card', { kind, header: true });
				const r = await inner(h.stage);
				expect(r).toBeGreaterThan(0);
				expect(await corners(h.stage.locator('.hd'))).toEqual({ tl: `${r}px`, tr: `${r}px`, br: `${r}px`, bl: `${r}px` });
			});

			test(`${kind}: header + body rounds only the top`, async ({ h }) => {
				await h.theme(theme);
				await h.mount('Card', { kind, header: true, children: true });
				const r = await inner(h.stage);
				expect(await corners(h.stage.locator('.hd'))).toEqual({ tl: `${r}px`, tr: `${r}px`, br: SQ, bl: SQ });
			});

			test(`${kind}: footer after body rounds only the bottom`, async ({ h }) => {
				await h.theme(theme);
				await h.mount('Card', { kind, footer: true, children: true });
				const r = await inner(h.stage);
				expect(await corners(h.stage.locator('.ft'))).toEqual({ tl: SQ, tr: SQ, br: `${r}px`, bl: `${r}px` });
			});

			test(`${kind}: header + footer`, async ({ h }) => {
				await h.theme(theme);
				await h.mount('Card', { kind, header: true, footer: true, children: true, padding: 'sm' });
				const r = await inner(h.stage);
				expect(await corners(h.stage.locator('.hd'))).toEqual({ tl: `${r}px`, tr: `${r}px`, br: SQ, bl: SQ });
				expect(await corners(h.stage.locator('.ft'))).toEqual({ tl: SQ, tr: SQ, br: `${r}px`, bl: `${r}px` });
			});
		}

		test('header under media is square', async ({ h }) => {
			await h.theme(theme);
			await h.mount('Card', { kind: 'static', media: true, header: true, children: true });
			expect(await corners(h.stage.locator('.hd'))).toEqual({ tl: SQ, tr: SQ, br: SQ, bl: SQ });
		});

		test('header under a media placeholder keeps square top corners', async ({ h }) => {
			await h.theme(theme);
			await h.mount('Card', { kind: 'static', placeholder: true, header: true });
			const c = await corners(h.stage.locator('.hd'));
			expect(c.tl).toBe(SQ);
			expect(c.tr).toBe(SQ);
		});

		test('footer above actions is square', async ({ h }) => {
			await h.theme(theme);
			await h.mount('Card', { kind: 'static', footer: true, actions: true, children: true });
			expect(await corners(h.stage.locator('.ft'))).toEqual({ tl: SQ, tr: SQ, br: SQ, bl: SQ });
		});

		test('footer-only static card rounds all four corners', async ({ h }) => {
			await h.theme(theme);
			await h.mount('Card', { kind: 'static', footer: true });
			const r = await inner(h.stage);
			expect(await corners(h.stage.locator('.ft'))).toEqual({ tl: `${r}px`, tr: `${r}px`, br: `${r}px`, bl: `${r}px` });
		});
	});
}

test('inner radius follows a custom --tr-radius-md', async ({ h }) => {
	await h.mount('Card', { kind: 'static', header: true, children: true });
	await h.stage.locator('.card').first().evaluate((el) => (el as HTMLElement).style.setProperty('--tr-radius-md', '20px'));
	expect(await corners(h.stage.locator('.hd'))).toEqual({ tl: '19px', tr: '19px', br: SQ, bl: SQ });
});
