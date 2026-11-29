import { test, expect } from './fixtures';
import { sample, title, wanted } from './helpers';

// ───────────────────────────── Select
if (wanted('Select'))
	test.describe('Select', () => {
		for (const [i, c] of sample('Select').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Select', c);
				const trigger = h.stage.getByRole('combobox', { name: 'Pick' });
				await expect(trigger).toHaveCount(1);
				if (c.error) await expect(h.stage.getByText('Required')).toBeVisible();
				// what the closed control shows
				if (c.value === 'a') await expect(trigger).toContainText(c.many ? 'Option 0' : 'Alpha');
				else await expect(trigger).toContainText(c.placeholder ? 'Choose one…' : 'Select…');
				if (c.disabled) {
					await expect(trigger).toBeDisabled();
					return;
				}
				// open → listbox with every option, filter box only when searchable
				await trigger.click();
				const list = h.stage.getByRole('listbox');
				await expect(list).toBeVisible();
				await expect(list.getByRole('option')).toHaveCount(c.many ? 30 : 4);
				await expect(h.stage.getByRole('textbox', { name: 'Filter options' })).toHaveCount(c.searchable ? 1 : 0);
				await expect(trigger).toHaveAttribute('aria-expanded', 'true');

				// choosing an option sets the value and closes
				await list.getByRole('option', { name: /Option 3$|Bravo/ }).first().click();
				expect(await h.val('value')).toBe(c.many ? 'o3' : 'b');
				await expect(h.stage.getByRole('listbox')).toHaveCount(0);
				await expect(trigger).toContainText(c.many ? 'Option 3' : 'Bravo');

				// a disabled option cannot be chosen
				if (!c.many) {
					await trigger.click();
					await h.stage.getByRole('option', { name: 'Charlie' }).click({ force: true });
					expect(await h.val('value')).toBe('b');
					await expect(h.stage.getByRole('option', { name: 'Charlie' })).toHaveAttribute('aria-disabled', 'true');
					await h.page.keyboard.press('Escape');
				}

				// keyboard: ArrowDown opens, arrows move, Enter chooses, Escape closes and returns focus
				await trigger.focus();
				await trigger.press('ArrowDown');
				await expect(h.stage.getByRole('listbox')).toBeVisible();
				const active = c.searchable ? h.stage.getByRole('textbox', { name: 'Filter options' }) : h.stage.getByRole('listbox');
				await active.press('ArrowDown');
				await active.press('Enter');
				await expect(h.stage.getByRole('listbox')).toHaveCount(0);
				expect(await h.val('value')).toBeTruthy();
				await trigger.press('ArrowDown');
				await h.page.keyboard.press('Escape');
				await expect(h.stage.getByRole('listbox')).toHaveCount(0);
				await expect(trigger).toBeFocused();

				// filtering
				if (c.searchable) {
					await trigger.click();
					const filter = h.stage.getByRole('textbox', { name: 'Filter options' });
					await filter.fill(c.many ? 'Option 2' : 'del');
					await expect(h.stage.getByRole('option')).toHaveCount(c.many ? 11 : 1); // Option 2, 20–29  /  Delta
					await filter.fill('zzzz');
					await expect(h.stage.getByText('No matches')).toBeVisible();
					await filter.fill('');
					await expect(h.stage.getByRole('option')).toHaveCount(c.many ? 30 : 4);
					// pointer outside closes
					await h.page.mouse.click(5, 5);
					await expect(h.stage.getByRole('listbox')).toHaveCount(0);
				}
			});
		}
	});

// ───────────────────────────── Combobox
if (wanted('Combobox'))
	test.describe('Combobox', () => {
		for (const [i, c] of sample('Combobox').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Combobox', c);
				const input = h.stage.getByRole('combobox');
				if (c.error) await expect(h.stage.getByText('Required')).toBeVisible();
				if (c.placeholder && c.value === 'none') await expect(input).toHaveAttribute('placeholder', 'Search…');
				if (c.disabled) { await expect(input).toBeDisabled(); return; }
				if (c.value === 'a') expect((await input.inputValue()).length).toBeGreaterThan(0);

				// typing opens a filtered list; Enter picks the active option
				await input.fill('bra');
				const opt = h.stage.getByRole('option', { name: /Bravo/ });
				await expect(opt).toHaveCount(1);
				await expect(h.stage.getByRole('option')).toHaveCount(1);
				await input.press('Enter');
				expect(await h.val('value')).toBe('b');
				await expect(input).toHaveValue(c.async ? /Bravo|b/ : 'Bravo');

				// a clear button appears once there is a value
				await h.stage.getByRole('button', { name: 'Clear' }).click();
				expect(await h.val('value')).toBeUndefined();
				await expect(input).toHaveValue('');

				// clicking opens everything
				await input.click();
				await expect(h.stage.getByRole('option').first()).toBeVisible();
				await h.stage.getByRole('option', { name: /Delta/ }).click();
				expect(await h.val('value')).toBe('d');

				// free text
				await input.fill('something custom');
				if (c.allowCustom) {
					await input.press('Enter');
					expect(await h.val('value')).toBe('something custom');
				} else {
					await input.press('Escape');
					expect(await h.val('value')).toBe('d'); // reverts
					await expect(input).toHaveValue(c.async ? /Delta|d/ : 'Delta');
				}
				// no matches
				await input.fill('zzzz');
				await expect(h.stage.getByText(c.allowCustom ? 'Press Enter to use this text' : 'No matches')).toBeVisible();
				// keyboard open
				await input.press('Escape');
				await input.press('ArrowDown');
				await expect(h.stage.getByRole('listbox')).toBeVisible();
			});
		}
	});

// ───────────────────────────── MultiSelect
if (wanted('MultiSelect'))
	test.describe('MultiSelect', () => {
		for (const [i, c] of sample('MultiSelect').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('MultiSelect', c);
				const input = h.stage.getByRole('combobox');
				const chips = h.stage.locator('.chip');
				if (c.error) await expect(h.stage.getByText('Required')).toBeVisible();
				if (c.disabled) { await expect(input).toBeDisabled(); return; }
				const start = (c.value as string[]).length;
				await expect(chips).toHaveCount(start);
				if (c.placeholder && start === 0) await expect(input).toHaveAttribute('placeholder', 'Add…');

				// choose from the list; chosen options show as selected, choosing again removes
				await input.click();
				const alpha = h.stage.getByRole('option', { name: /Alpha/ });
				await expect(alpha).toHaveCount(1);
				const had = (c.value as string[]).includes('a');
				await alpha.click();
				expect(await h.val('value')).toEqual(had ? (c.value as string[]).filter((v) => v !== 'a') : [...(c.value as string[]), 'a']);
				await alpha.click();
				expect((await h.val('value')).includes('a')).toBe(had);

				// typing filters
				await input.fill('del');
				await expect(h.stage.getByRole('option', { name: /Delta/ })).toHaveCount(1);
				await expect(h.stage.getByRole('option', { name: /Alpha/ })).toHaveCount(0); // results for “del” have replaced the full list
				await input.press('Enter');
				expect((await h.val('value')).includes('d')).toBe(true);

				// create
				const before = (await h.val('value')).length;
				await input.fill('zeta');
				if (c.allowCreate) {
					await expect(h.stage.getByRole('option', { name: /(Create “zeta”|Créer « zeta »)/ })).toBeVisible();
					await input.press('Enter');
					expect(await h.val('value')).toContain('zeta');
					await input.fill('eta,');
					expect(await h.val('value')).toContain('eta');
				} else {
					await expect(h.stage.getByRole('option')).toHaveCount(0);
					await input.press('Enter');
					expect((await h.val('value')).length).toBe(before);
				}
				// Backspace on empty removes the last chip; the × button removes a specific one
				await input.fill('');
				const n = (await h.val('value')).length;
				await input.press('Backspace');
				expect((await h.val('value')).length).toBe(n - 1);
				const rm = h.stage.getByRole('button', { name: /^Remove / }).first();
				if (await rm.count()) { const m = (await h.val('value')).length; await rm.click(); expect((await h.val('value')).length).toBe(m - 1); }
			});
		}
	});
