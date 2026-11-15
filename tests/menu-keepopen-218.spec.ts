import { test, expect } from './fixtures';
import { wanted } from './helpers';

// ───────────────────────────── Menu checkbox items: keepOpen for multi-select (#218)
if (wanted('Menu'))
	test.describe('Menu keepOpen', () => {
		const menu = (h: any) => h.page.getByRole('menu', { name: 'Layers' });

		test('a checkbox item without keepOpen closes the menu and returns focus to the trigger (the default)', async ({ h }) => {
			await h.mount('MenuLayers', { keepOpen: false });
			await h.stage.getByTestId('mb').click();
			const roads = menu(h).getByRole('menuitemcheckbox', { name: 'Roads' });
			await expect(roads).toHaveAttribute('aria-checked', 'true');
			await roads.click();
			await expect(menu(h)).toBeHidden();
			await expect(h.stage.getByTestId('mb')).toBeFocused();
			await expect(h.stage.getByTestId('state')).toHaveText('');
		});

		test('keepOpen: several items toggle in one visit, the menu stays open and focus stays on the item', async ({ h }) => {
			await h.mount('MenuLayers', {});
			await h.stage.getByTestId('mb').click();
			const m = menu(h);
			await expect(m.getByRole('menuitemcheckbox')).toHaveCount(3);
			await m.getByRole('menuitemcheckbox', { name: 'Rivers' }).click();
			await expect(m).toBeVisible();
			await expect(m.getByRole('menuitemcheckbox', { name: 'Rivers' })).toHaveAttribute('aria-checked', 'true');
			await expect(m.getByRole('menuitemcheckbox', { name: 'Rivers' })).toBeFocused();
			await m.getByRole('menuitemcheckbox', { name: 'Roads' }).click();
			await expect(m.getByRole('menuitemcheckbox', { name: 'Roads' })).toHaveAttribute('aria-checked', 'false');
			await expect(h.stage.getByTestId('state')).toHaveText('Rivers');
			expect((await h.events('layer')).map((e: any) => e.args[0])).toEqual(['Rivers', 'Roads']);
			expect(await h.audit()).toEqual([]);
		});

		test('keepOpen: keyboard toggles with Space and Enter, arrows keep moving, Escape closes and refocuses the trigger', async ({ h }) => {
			await h.mount('MenuLayers', {});
			await h.stage.getByTestId('mb').focus();
			await h.page.keyboard.press('Enter');
			const m = menu(h);
			await expect(m.getByRole('menuitemcheckbox', { name: 'Roads' })).toBeFocused();
			await h.page.keyboard.press('ArrowDown');
			await h.page.keyboard.press('Space');
			await expect(m.getByRole('menuitemcheckbox', { name: 'Rivers' })).toHaveAttribute('aria-checked', 'true');
			await h.page.keyboard.press('ArrowDown');
			await h.page.keyboard.press('Enter');
			await expect(m.getByRole('menuitemcheckbox', { name: 'Parcels' })).toHaveAttribute('aria-checked', 'true');
			await expect(m).toBeVisible();
			await expect(h.stage.getByTestId('state')).toHaveText('Roads,Rivers,Parcels');
			await h.page.keyboard.press('Escape');
			await expect(m).toBeHidden();
			await expect(h.stage.getByTestId('mb')).toBeFocused();
		});

		test('keepOpen also holds in a context menu', async ({ h }) => {
			await h.mount('MenuLayers', {});
			await h.stage.getByTestId('ctx-target').click({ button: 'right' });
			const m = menu(h);
			await m.getByRole('menuitemcheckbox', { name: 'Parcels' }).click();
			await expect(m).toBeVisible();
			await expect(m.getByRole('menuitemcheckbox', { name: 'Parcels' })).toHaveAttribute('aria-checked', 'true');
			await h.page.keyboard.press('Escape');
		});
	});
