import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { contrast, type RGB } from '../src/lib/color';

// #224: color="#rrggbb" on Tag, ToggleChip and ChipGroup, with text that reads at 4.5:1 in light and dark.
const COLORS = ['#e11d48', '#facc15', '#ffffff', '#000000', '#0ea5e9', '#7c3aed', '#1f2937', '#fde68a'];
const rgb = (s: string): RGB => {
	const m = s.match(/[\d.]+/g)!.map(Number);
	return { r: m[0], g: m[1], b: m[2] };
};
const css = (p: Page, sel: string) => p.locator(sel).first().evaluate((e) => { const s = getComputedStyle(e); return { color: s.color, bg: s.backgroundColor, border: s.boxShadow + '|' + s.borderTopColor, surface: getComputedStyle(document.body).backgroundColor }; });

for (const theme of ['light', 'dark'] as const) {
	test.describe(`color on a Tag (${theme})`, () => {
		test('tonal and outlined text reads at 4.5:1 for every colour', async ({ h }) => {
			await h.theme(theme);
			for (const color of COLORS) {
				await h.mount('Tag', { color, variant: 'tonal' });
				const t = await css(h.page, '.tag');
				expect(contrast(rgb(t.color), rgb(t.bg)), `tonal ${color}`).toBeGreaterThanOrEqual(4.5);
				await h.mount('Tag', { color, variant: 'outlined' });
				const o = await css(h.page, '.tag');
				expect(contrast(rgb(o.color), rgb(o.surface)), `outlined ${color}`).toBeGreaterThanOrEqual(4.5);
				// the border is the colour itself
				const c = rgb(`rgb(${parseInt(color.slice(1, 3), 16)},${parseInt(color.slice(3, 5), 16)},${parseInt(color.slice(5, 7), 16)})`);
				const bd = await h.page.locator('.tag').first().evaluate((e) => getComputedStyle(e).boxShadow);
				expect(bd).toContain(`rgb(${c.r}, ${c.g}, ${c.b})`);
			}
		});
		test('a pressed ToggleChip is filled with the colour and its text reads at 4.5:1', async ({ h }) => {
			await h.theme(theme);
			for (const color of COLORS) {
				await h.mount('ToggleChip', { color, pressed: true });
				const t = await css(h.page, '.chip');
				const hex = (i: number) => parseInt(color.slice(i, i + 2), 16);
				expect(rgb(t.bg), color).toEqual({ r: hex(1), g: hex(3), b: hex(5) });
				expect(contrast(rgb(t.color), rgb(t.bg)), color).toBeGreaterThanOrEqual(4.5);
			}
		});
		test('ChipGroup colours pressed chips, an option colour wins, and every text reads at 4.5:1', async ({ h }) => {
			await h.theme(theme);
			await h.mount('ChipGroup', { multiple: true, value: 'rust', color: '#7c3aed' });
			await h.page.getByRole('button', { name: 'Go' }).click();
			await h.page.mouse.move(0, 0);
			await h.page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))));
			const chips = h.page.locator('.chip[aria-pressed=true]');
			await expect(chips).toHaveCount(2);
			for (let i = 0; i < 2; i++) {
				const s = await chips.nth(i).evaluate((e) => { const c = getComputedStyle(e); return [c.backgroundColor, c.color]; });
				expect(s[0]).toBe('rgb(124, 58, 237)');
				expect(contrast(rgb(s[1]), rgb(s[0]))).toBeGreaterThanOrEqual(4.5);
			}
		});
	});
}

test.describe('color validation', () => {
	test('anything that is not a hex colour is ignored and never reaches the style attribute', async ({ h }) => {
		for (const color of ['red', 'rgb(1,2,3)', '#12', '#12345', '#ggg', '#ff000080', 'url(x)', '#fff;background:red', 'var(--x)']) {
			await h.mount('Tag', { color, intent: 'success' });
			const tag = h.page.locator('.tag');
			await expect(tag, color).not.toHaveAttribute('data-color', /.*/);
			expect(await tag.getAttribute('style'), color).toBeNull();
		}
	});
	test('#rgb is accepted, the colour overrides intent, and a caller style is kept', async ({ h }) => {
		await h.mount('Tag', { color: '#f00', intent: 'success', rest: { style: 'margin-left: 3px' } });
		const tag = h.page.locator('.tag');
		await expect(tag).toHaveAttribute('data-color', '');
		await expect(tag).toHaveAttribute('style', /--chip-c: #ff0000.*margin-left: 3px/);
		expect(await tag.evaluate((e) => getComputedStyle(e).marginLeft)).toBe('3px');
	});
	test('a per-option colour on a ChipGroup beats the group colour', async ({ h }) => {
		await h.mount('ChipGroup', { multiple: true, value: 'rust', color: '#7c3aed', optionColor: '#e11d48' });
		await expect(h.page.locator('.chip').first()).toHaveAttribute('style', /--chip-c: #e11d48/);
		await expect(h.page.locator('.chip').nth(1)).toHaveAttribute('style', /--chip-c: #7c3aed/);
	});
});
