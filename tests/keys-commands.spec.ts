import { test, expect } from './fixtures';
import { wanted } from './helpers';

const ran = async (h: any) => (await h.events('ran')).map((e: any) => e.args[0]);

if (wanted('KeysCommands')) {
	test.describe('keys utilities', () => {
		test('parseCombo normalises aliases and modifiers', async ({ h }) => {
			expect(await h.lib('keys.parseCombo', 'Mod+Shift+P')).toMatchObject({ key: 'p', mod: true, shift: true, ctrl: false });
			expect(await h.lib('keys.parseCombo', 'esc')).toMatchObject({ key: 'escape' });
			expect(await h.lib('keys.parseCombo', 'ctrl+up')).toMatchObject({ key: 'arrowup', ctrl: true });
			expect(await h.lib('keys.parseSequence', 'g  h')).toHaveLength(2);
		});
		test('formatCombo is platform aware', async ({ h }) => {
			expect(await h.lib('keys.formatCombo', 'mod+shift+p', 'apple')).toEqual(['⇧', '⌘', 'P']);
			expect(await h.lib('keys.formatCombo', 'mod+shift+p', 'other')).toEqual(['Ctrl', 'Shift', 'P']);
			expect(await h.lib('keys.formatCombo', 'alt+enter', 'other')).toEqual(['Alt', '↵']);
			expect(await h.lib('keys.ariaKeyShortcuts', 'mod+k', 'apple')).toBe('Meta+K');
			expect(await h.lib('keys.ariaKeyShortcuts', 'mod+k', 'other')).toBe('Control+K');
			expect(await h.lib('keys.ariaKeyShortcuts', 'g h')).toBeUndefined();
		});
		test('matches compares modifiers exactly and ignores shift for symbol keys', async ({ h }) => {
			const ev = (o: object) => ({ key: 'k', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...o });
			expect(await h.lib('keys.matches', ev({ ctrlKey: true }), 'mod+k', false)).toBe(true);
			expect(await h.lib('keys.matches', ev({ metaKey: true }), 'mod+k', true)).toBe(true);
			expect(await h.lib('keys.matches', ev({ metaKey: true }), 'mod+k', false)).toBe(false);
			expect(await h.lib('keys.matches', ev({ ctrlKey: true, shiftKey: true }), 'mod+k', false)).toBe(false);
			expect(await h.lib('keys.matches', ev({ key: 'K', ctrlKey: true }), 'mod+k', false)).toBe(true);
			expect(await h.lib('keys.matches', ev({ key: '?', shiftKey: true }), '?', false)).toBe(true);
			expect(await h.lib('keys.matches', ev({ key: 'Escape' }), 'esc', false)).toBe(true);
		});
	});

	test.describe('shortcuts and commands', () => {
		test('Button shortcut: tooltip with label and keys, button stays a direct child of ButtonGroup', async ({ h }) => {
			await h.mount('KeysCommands');
			const btn = h.stage.getByRole('button', { name: 'Save' });
			await expect(btn).toHaveAttribute('aria-keyshortcuts', 'Control+S');
			expect(await btn.evaluate((el) => el.parentElement!.classList.contains('bg'))).toBe(true);
			await btn.hover();
			const tip = h.page.getByRole('tooltip');
			await expect(tip).toContainText('Save', { timeout: 2000 });
			await expect(tip.locator('kbd')).toHaveText(['Ctrl', 'S']);
			await expect(btn).toHaveAttribute('aria-describedby', /.+/);
			await h.page.keyboard.press('Escape');
			await expect(tip).toHaveCount(0);
			await expect(btn).not.toHaveAttribute('aria-describedby', /.+/);
			// no tooltip for buttons without a shortcut
			await h.stage.getByRole('button', { name: 'Other' }).hover();
			await h.page.waitForTimeout(500);
			await expect(tip).toHaveCount(0);
		});

		test('Menu renders its shortcut as keys', async ({ h }) => {
			await h.mount('KeysCommands');
			await expect(h.stage.getByRole('menu').locator('kbd')).toHaveText(['Ctrl', 'N']);
		});

		test('sequences fire, time out and restart on a stray key', async ({ h }) => {
			await h.mount('KeysCommands');
			await h.page.keyboard.press('g');
			await h.page.keyboard.press('h');
			expect(await ran(h)).toEqual(['go-home']);
			await h.page.keyboard.press('g');
			await h.page.keyboard.press('x'); // breaks the sequence
			await h.page.keyboard.press('h');
			expect(await ran(h)).toEqual(['go-home']);
			await h.page.keyboard.press('g');
			await h.page.waitForTimeout(1200); // timed out
			await h.page.keyboard.press('s');
			expect(await ran(h)).toEqual(['go-home']);
			await h.page.keyboard.press('g');
			await h.page.keyboard.press('g'); // a repeated prefix restarts rather than cancels
			await h.page.keyboard.press('s');
			expect(await ran(h)).toEqual(['go-home', 'go-settings']);
		});

		test('shortcuts are suppressed while typing unless the binding opts in', async ({ h }) => {
			await h.mount('KeysCommands');
			await h.stage.getByTestId('field').focus();
			await h.page.keyboard.press('g');
			await h.page.keyboard.press('h');
			expect(await ran(h)).toEqual([]);
			await expect(h.stage.getByTestId('field')).toHaveValue('gh');
			await h.page.keyboard.press('Control+s'); // allowInInput
			expect(await ran(h)).toEqual(['save']);
		});

		test('palette: opens on mod+k, filters, announces the count, runs the choice and remembers it', async ({ h }) => {
			await h.mount('KeysCommands');
			await h.page.evaluate(() => localStorage.removeItem('truss-command-recents'));
			const dlg = h.page.locator('dialog[open]');
			await expect(dlg).toHaveCount(0);
			await h.page.keyboard.press('Control+k');
			await expect(dlg).toHaveCount(1);
			const box = h.page.getByRole('combobox', { name: 'Command palette' });
			await expect(box).toBeFocused();
			await expect(box).toHaveAttribute('aria-expanded', 'true');
			// hidden (when: false) commands are not listed
			await expect(h.page.getByRole('option')).toHaveCount(3);
			await expect(h.page.getByRole('option', { name: /Hidden/ })).toHaveCount(0);
			await expect(h.page.getByRole('status')).toHaveText('3 results');
			// fuzzy + keywords, plus the async provider's result
			await box.fill('hme');
			await expect(h.page.getByRole('option')).toHaveCount(1 + 1);
			await expect(h.page.getByRole('option').first()).toHaveText(/Go to home/);
			await expect(h.page.getByRole('status')).toHaveText('2 results');
			await box.fill('start');
			await expect(h.page.getByRole('option', { name: /Go to home/ })).toHaveCount(1);
			await box.fill('zzzz');
			await expect(h.page.getByRole('option', { name: /Go to home/ })).toHaveCount(0);
			await box.fill('settings');
			await expect(h.page.getByRole('option', { name: /Go to settings/ })).toHaveAttribute('aria-selected', 'true');
			await expect(box).toHaveAttribute('aria-activedescendant', /.+/);
			await h.page.keyboard.press('Enter');
			await expect(dlg).toHaveCount(0);
			await expect.poll(() => ran(h)).toEqual(['go-settings']);
			// recents come first next time
			await h.page.keyboard.press('Control+k');
			await expect(h.page.getByRole('group', { name: 'Recent' }).getByRole('option')).toHaveText([/Go to settings/]);
			// mod+k toggles it closed again, and Escape does too
			await h.page.keyboard.press('Control+k');
			await expect(dlg).toHaveCount(0);
			await h.page.keyboard.press('Control+k');
			await h.page.keyboard.press('Escape');
			await expect(dlg).toHaveCount(0);
		});

		test('palette: arrow keys move the selection and providers add grouped results', async ({ h }) => {
			await h.mount('KeysCommands');
			await h.page.keyboard.press('Control+k');
			const box = h.page.getByRole('combobox', { name: 'Command palette' });
			await box.fill('go');
			await expect(h.page.getByRole('group', { name: 'Documents' }).getByRole('option')).toHaveText([/Document about go/]);
			await expect(h.page.getByRole('option').first()).toHaveAttribute('aria-selected', 'true');
			await h.page.keyboard.press('ArrowDown');
			await expect(h.page.getByRole('option').nth(1)).toHaveAttribute('aria-selected', 'true');
			await h.page.keyboard.press('ArrowUp');
			await h.page.keyboard.press('ArrowUp'); // wraps to the last
			await h.page.keyboard.press('Enter');
			await expect.poll(() => ran(h)).toEqual(['doc:go']);
		});

		test('global shortcuts pause while the palette is open', async ({ h }) => {
			await h.mount('KeysCommands');
			await h.page.keyboard.press('Control+k');
			await h.page.keyboard.press('Control+s');
			expect(await ran(h)).toEqual([]);
		});

		test('ShortcutSheet opens with ? and lists registered shortcuts as keys', async ({ h }) => {
			await h.mount('KeysCommands');
			await h.page.keyboard.press('?');
			const dlg = h.page.getByRole('dialog', { name: 'Keyboard shortcuts' });
			await expect(dlg).toBeVisible();
			await expect(dlg.getByText('Go to home')).toBeVisible();
			await expect(dlg.getByText('Go to home').locator('xpath=following-sibling::dd[1]').locator('kbd')).toHaveText(['G', 'H']);
			await expect(dlg.getByText('Save document').locator('xpath=following-sibling::dd[1]').locator('kbd')).toHaveText(['Ctrl', 'S']);
			await expect(dlg.getByText('Open command palette')).toBeVisible();
			await expect(dlg.getByText('Hidden command')).toHaveCount(0);
			await h.page.keyboard.press('?');
			await expect(dlg).toHaveCount(0);
		});

		test('light and dark themes render the key caps', async ({ h }) => {
			await h.mount('Tooltip', { placement: 'top', delay: 0, shortcut: true, rich: false });
			for (const t of ['light', 'dark'] as const) {
				await h.theme(t);
				await h.page.mouse.move(5, 5);
				await h.stage.getByTestId('tip-target').hover();
				const k = h.page.getByRole('tooltip').locator('kbd').first();
				await expect(k).toBeVisible();
				const [fg, bd] = await k.evaluate((el) => { const s = getComputedStyle(el); return [s.color, s.borderTopColor]; });
				expect(fg).not.toBe('rgba(0, 0, 0, 0)');
				expect(bd).not.toBe(fg); // the cap border is a tint of the text colour, not the same value
			}
		});
	});
}
