import type { Locator } from '@playwright/test';
import { test, expect } from './fixtures';
import type { Harness } from './fixtures';
import { wanted } from './helpers';

// EditableText at-rest affordance (#226)
const view = (h: Harness) => h.stage.getByRole('button', { name: /Title/ });
const op = (l: Locator) => l.evaluate((e) => Number(getComputedStyle(e).opacity));
const deco = (l: Locator) => l.evaluate((e) => getComputedStyle(e).textDecorationLine + ' ' + getComputedStyle(e).textDecorationStyle);

if (wanted('EditableText'))
	test.describe('EditableText affordance', () => {
		test('icon (default) shows a faint decorative pencil at rest, brighter on hover', async ({ h }) => {
			await h.mount('EditableText', { value: 'hello world' });
			const b = view(h);
			await expect(b).toHaveAttribute('data-affordance', 'icon');
			expect(await op(b.locator('svg'))).toBeGreaterThan(0.3);
			expect(await op(b.locator('svg'))).toBeLessThan(1);
			await expect(b.locator('.tr-icon')).toHaveAttribute('aria-hidden', 'true');
			await expect(b).toHaveAccessibleName('Title: hello world');
			await b.hover();
			await expect.poll(() => op(b.locator('svg'))).toBe(1);
		});
		test('underline draws a dotted line and no icon', async ({ h }) => {
			await h.mount('EditableText', { value: 'hello world', affordance: 'underline' });
			const b = view(h);
			await expect(b.locator('svg')).toHaveCount(0);
			expect(await deco(b.locator('.tx'))).toBe('underline dotted');
			await expect(b).toHaveAccessibleName('Title: hello world');
		});
		test('none shows nothing at rest but the hover pencil', async ({ h }) => {
			await h.mount('EditableText', { value: 'hello world', affordance: 'none' });
			const b = view(h);
			expect(await op(b.locator('svg'))).toBe(0);
			expect((await deco(b.locator('.tx'))).startsWith('none')).toBe(true);
			await expect(b).toHaveAccessibleName('Title: hello world');
		});
		test('disabled shows no affordance', async ({ h }) => {
			await h.mount('EditableText', { value: 'hello world', affordance: 'underline', disabled: true });
			expect((await deco(view(h).locator('.tx'))).startsWith('none')).toBe(true);
			await expect(view(h).locator('svg')).toHaveCount(0);
		});
	});
