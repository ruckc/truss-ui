import { test, expect } from './fixtures';
import type { Harness } from './fixtures';
import { wanted } from './helpers';

/** Mounted icons of the given source kind: a snippet shows its own marker, a `{ path }` definition renders the circle. */
async function expectIcon(h: Harness, kind: string, root = h.stage) {
	if (kind === 'snippet') await expect(root.getByTestId('custom-icon')).toHaveCount(1);
	else await expect(root.locator('svg.tr-icon circle[cx="8"][r="5"]')).toHaveCount(1);
}

const KINDS = ['def', 'snippet'];

// ───────────────────────────── #55: IconSource everywhere an icon prop exists
if (wanted('Panel') || wanted('Callout') || wanted('Input') || wanted('SegmentedControl') || wanted('Select') || wanted('Menu'))
	test.describe('IconSource', () => {
		for (const kind of KINDS) {
			if (wanted('Panel'))
				test(`Panel icon as ${kind}`, async ({ h }) => {
					await h.mount('Panel', { icon: true, iconKind: kind, open: true });
					await expectIcon(h, kind);
				});
			if (wanted('Callout'))
				test(`Callout icon as ${kind}`, async ({ h }) => {
					await h.mount('Callout', { intent: 'primary', icon: true, iconKind: kind });
					await expectIcon(h, kind);
				});
			if (wanted('Input'))
				test(`Input icon as ${kind}`, async ({ h }) => {
					await h.mount('Input', { icon: true, iconKind: kind, size: 'md', value: '' });
					await expectIcon(h, kind);
				});
			if (wanted('SegmentedControl'))
				test(`SegmentedControl option icon as ${kind}`, async ({ h }) => {
					await h.mount('SegmentedControl', { size: 'md', icons: true, labels: true, iconKind: kind });
					await expectIcon(h, kind);
				});
			if (wanted('Select'))
				test(`Select option icon as ${kind}`, async ({ h }) => {
					await h.mount('Select', { nullOption: true, iconOptions: true, iconKind: kind, value: 'a', searchable: true });
					await expectIcon(h, kind, h.stage.locator('.trigger'));
					await h.stage.locator('.trigger').click();
					await expectIcon(h, kind, h.stage.locator('ul[role=listbox]'));
				});
			if (wanted('Menu'))
				test(`Menu item icon as ${kind}`, async ({ h }) => {
					await h.mount('Menu', { icons: true, iconKind: kind });
					await expectIcon(h, kind);
				});
		}
	});

// ───────────────────────────── #59: Select with a null option value
if (wanted('Select'))
	test.describe('Select nullable value', () => {
		const trigger = (h: Harness) => h.stage.locator('.trigger');
		const nullCombo = { nullOption: true, searchable: true, placeholder: true, label: true };

		test('undefined shows the placeholder; null shows the None option label', async ({ h }) => {
			await h.mount('Select', nullCombo);
			await expect(trigger(h)).toContainText('Choose one…');
			await expect(trigger(h).locator('.value')).toHaveAttribute('data-placeholder', 'true');
			await h.mount('Select', { ...nullCombo, value: 'null' });
			await expect(trigger(h)).toContainText('None');
			await expect(trigger(h).locator('.value')).toHaveAttribute('data-placeholder', 'false');
		});

		test('picking None binds null; picking another option binds its value', async ({ h }) => {
			await h.mount('Select', { ...nullCombo, value: 'a' });
			await trigger(h).click();
			await h.page.getByRole('option', { name: 'None' }).click();
			expect(await h.val('value')).toBeNull();
			await expect(trigger(h)).toContainText('None');
			await trigger(h).click();
			await expect(h.page.getByRole('option', { name: 'None' })).toHaveAttribute('aria-selected', 'true');
			await h.page.getByRole('option', { name: 'Bravo' }).click();
			expect(await h.val('value')).toBe('b');
		});

		test('keyboard and the filter reach the None option', async ({ h }) => {
			await h.mount('Select', { ...nullCombo, value: 'a' });
			await trigger(h).click();
			await h.page.keyboard.type('non');
			await expect(h.page.getByRole('option')).toHaveCount(1);
			await h.page.keyboard.press('Enter');
			expect(await h.val('value')).toBeNull();
			await expect(trigger(h)).toContainText('None');
		});
	});
