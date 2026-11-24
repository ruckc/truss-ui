import { test, expect } from './fixtures';

// #254: Tag inline actions (icon buttons named "<action> <tag text>"), href, and the leading icon, with colour and intents.
const base = { intent: 'neutral', variant: 'tonal', size: 'md' };
const nested = (l: import('@playwright/test').Locator) => l.locator('a, button').evaluateAll((els) => els.filter((e) => e.querySelector('a, button')).length);

test.describe('Tag actions (#254)', () => {
	test('each action is a real button named by its label and the tag text', async ({ h }) => {
		await h.mount('Tag', { ...base, actions: 'plain', removable: true, icon: true });
		const tag = h.stage.locator('.tag');
		await expect(tag.getByRole('button')).toHaveCount(4);
		await expect(tag.getByRole('button', { name: 'Settings Label' })).toBeVisible();
		await expect(tag.getByRole('button', { name: 'Pin Label' })).toHaveAttribute('aria-pressed', 'false');
		await expect(tag.getByRole('button', { name: 'Add Label' })).toBeDisabled();
		await expect(tag.getByRole('button', { name: 'Remove' })).toBeVisible();
		await tag.getByRole('button', { name: 'Settings Label' }).click();
		await tag.getByRole('button', { name: 'Remove' }).click();
		expect(await h.events('act-settings')).toHaveLength(1);
		expect(await h.events('remove')).toHaveLength(1);
		await tag.getByRole('button', { name: 'Add Label' }).click({ force: true });
		expect(await h.events('act-add')).toHaveLength(0);
		expect(await h.audit()).toEqual([]);
	});
	test('a toggle action exposes aria-pressed and a pressed style', async ({ h }) => {
		await h.mount('Tag', { ...base, actions: 'pressed' });
		const pin = h.stage.getByRole('button', { name: 'Pin Label' });
		await expect(pin).toHaveAttribute('aria-pressed', 'true');
		expect(await pin.evaluate((e) => getComputedStyle(e).boxShadow)).not.toBe('none');
		await pin.click();
		expect(await h.events('act-pin')).toHaveLength(1);
	});
	test('actions are keyboard reachable in order', async ({ h }) => {
		await h.mount('Tag', { ...base, actions: 'pressed', removable: true });
		await h.stage.getByRole('button', { name: 'Settings Label' }).focus();
		await h.page.keyboard.press('Tab');
		await expect(h.stage.getByRole('button', { name: 'Pin Label' })).toBeFocused();
		await h.page.keyboard.press('Space');
		expect(await h.events('act-pin')).toHaveLength(1);
		await h.page.keyboard.press('Tab');
		await expect(h.stage.getByRole('button', { name: 'Remove' })).toBeFocused();
	});
	test('with href or onclick the actions are siblings, never nested in the link or button', async ({ h }) => {
		await h.mount('Tag', { ...base, actions: 'plain', href: true });
		await expect(h.stage.getByRole('link', { name: 'Label' })).toHaveAttribute('href', '#tag');
		expect(await nested(h.stage)).toBe(0);
		await h.mount('Tag', { ...base, actions: 'plain', clickable: true });
		await h.stage.getByRole('button', { name: 'Label', exact: true }).click();
		expect(await h.events('click')).toHaveLength(1);
		await h.stage.getByRole('button', { name: 'Settings Label' }).click();
		expect(await h.events('click')).toHaveLength(1);
		expect(await nested(h.stage)).toBe(0);
	});
	test('works with a custom colour, an intent and the dark theme', async ({ h }) => {
		for (const theme of ['light', 'dark'] as const) {
			await h.theme(theme);
			await h.mount('Tag', { ...base, color: '#e11d48', actions: 'pressed' });
			const tag = h.stage.locator('.tag');
			await expect(tag).toHaveAttribute('data-color', '');
			const x = tag.getByRole('button', { name: 'Settings Label' });
			expect(await x.evaluate((e) => getComputedStyle(e).color)).toBe(await tag.evaluate((e) => getComputedStyle(e).color));
			await h.mount('Tag', { ...base, intent: 'danger', variant: 'outlined', actions: 'plain' });
			expect(await h.stage.getByRole('button', { name: 'Pin Label' }).evaluate((e) => getComputedStyle(e).color)).toBe(await h.stage.locator('.tag').evaluate((e) => getComputedStyle(e).color));
		}
		await h.theme('light');
	});
	test('in a narrow container the label shrinks and the tag stays inside', async ({ h }) => {
		await h.mount('Tag', { ...base, actions: 'plain' }, { width: 40 });
		const tag = h.stage.locator('.tag');
		const [t, s] = await Promise.all([tag.boundingBox(), h.stage.boundingBox()]);
		expect(t!.width).toBeLessThanOrEqual(s!.width + 1);
		await expect(tag.getByRole('button', { name: 'Settings Label' })).toBeVisible();
	});
});
