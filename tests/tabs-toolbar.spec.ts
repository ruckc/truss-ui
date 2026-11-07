import { test, expect } from './fixtures';
import { sample, title, wanted } from './helpers';

// ───────────────────────────── Toolbar
if (wanted('Toolbar'))
	test.describe('Toolbar', () => {
		for (const [i, c] of sample('Toolbar').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Toolbar', c);
				const vertical = c.orientation === 'vertical';
				const bar = h.stage.getByRole('toolbar', { name: 'Formatting' });
				await expect(bar).toHaveAttribute('aria-orientation', c.orientation as string);
				await expect(bar.getByRole('separator')).toHaveCount(1);
				await expect(bar.getByRole('separator')).toHaveAttribute('aria-orientation', vertical ? 'horizontal' : 'vertical');
				const next = vertical ? 'ArrowDown' : 'ArrowRight';
				const prev = vertical ? 'ArrowUp' : 'ArrowLeft';

				// the whole bar is a single tab stop
				const stops = bar.locator('[tabindex="0"], button:not([tabindex="-1"]):not(:disabled), input:not([tabindex="-1"])');
				await expect(stops).toHaveCount(1);
				await h.stage.getByRole('button', { name: 'Before', exact: true }).focus();
				await h.page.keyboard.press('Tab');
				await expect(bar.getByRole('button', { name: 'Cut' })).toBeFocused();
				await h.page.keyboard.press('Tab');
				await expect(h.stage.getByRole('button', { name: 'After', exact: true })).toBeFocused();
				await h.page.keyboard.press('Shift+Tab');
				await expect(bar.getByRole('button', { name: 'Cut' })).toBeFocused(); // the roving stop is remembered

				// arrows move, skipping a disabled item
				await h.page.keyboard.press(next);
				if (c.disabledItem) {
					await expect(bar.getByRole('button', { name: 'Copy' })).toBeDisabled();
					await expect(bar.getByRole('button', { name: 'Cut' })).not.toBeFocused();
				} else await expect(bar.getByRole('button', { name: 'Copy' })).toBeFocused();
				await h.page.keyboard.press('End');
				await expect(bar.getByRole('button', { name: 'Paste' })).toBeFocused();
				await h.page.keyboard.press(next); // wraps
				await expect(bar.getByRole('button', { name: 'Cut' })).toBeFocused();
				await h.page.keyboard.press(prev);
				await expect(bar.getByRole('button', { name: 'Paste' })).toBeFocused();
				await h.page.keyboard.press('Home');
				await expect(bar.getByRole('button', { name: 'Cut' })).toBeFocused();
				// still one tab stop after moving
				await h.page.keyboard.press('End');
				await h.page.keyboard.press('Tab');
				await expect(h.stage.getByRole('button', { name: 'After', exact: true })).toBeFocused();
				// the cross-axis arrow is not ours
				await bar.getByRole('button', { name: 'Cut' }).focus();
				await h.page.keyboard.press(vertical ? 'ArrowRight' : 'ArrowDown');
				await expect(bar.getByRole('button', { name: 'Cut' })).toBeFocused();

				// items stay activatable
				await bar.getByRole('button', { name: 'Paste' }).click();
				expect((await h.events('click')).map((e) => e.args[0])).toContain('paste');

				if (c.input) {
					const find = bar.getByRole('textbox', { name: 'Find' });
					await find.focus();
					await find.press('End');
					await h.page.keyboard.press('ArrowLeft'); // caret moves inside the text, focus stays
					await expect(find).toBeFocused();
					await h.page.keyboard.press('Home');
					await expect(find).toBeFocused();
					await h.page.keyboard.type('X');
					await expect(find).toHaveValue('Xhello');
				}
				if (c.segmented) {
					// the segmented control keeps its own arrows; the toolbar treats it as one item
					const edit = bar.getByRole('radio', { name: 'Edit' });
					await edit.focus();
					await h.page.keyboard.press(next === 'ArrowRight' ? 'ArrowRight' : 'ArrowDown');
					await expect(bar.getByRole('radio', { name: 'Preview' })).toBeFocused();
					expect(await bar.locator('[tabindex="0"]').count()).toBeGreaterThanOrEqual(1);
				}
			});
		}
	});
