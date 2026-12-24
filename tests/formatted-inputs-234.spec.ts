import { test, expect, type Harness } from './fixtures';
import type { Locator } from '@playwright/test';

// PhoneInput, CurrencyInput, CardInput and the `mask` action (#234): live formatting with the caret kept in place, the bound value, native form posts.

const caret = (el: Locator) => el.evaluate((e: HTMLInputElement) => [e.selectionStart, e.selectionEnd]);
const setCaret = (el: Locator, at: number) => el.evaluate((e: HTMLInputElement, n) => e.setSelectionRange(n, n), at);
const phone = (h: Harness) => h.stage.getByLabel('Phone');
const amount = (h: Harness) => h.stage.getByLabel('Amount');
const card = (h: Harness) => h.stage.getByLabel('Card number');
const onchange = { onchange: '(ev) => (v) => ev("change", v)' };

test.describe('PhoneInput', () => {
	test('groups as you type and holds the E.164 value', async ({ h }) => {
		await h.mount('PhoneInput', { label: true, value: '' });
		const el = phone(h);
		await expect(el).toHaveAttribute('type', 'tel');
		await expect(el).toHaveAttribute('autocomplete', 'tel');
		await el.click();
		await el.pressSequentially('5551234567');
		await expect(el).toHaveValue('(555) 123-4567');
		expect(await h.val('value')).toBe('+15551234567');
		await el.pressSequentially('99x');
		await expect(el).toHaveValue('(555) 123-4567');
	});

	test('typing and pasting in the middle keeps the caret after the same digits', async ({ h }) => {
		await h.mount('PhoneInput', { label: true, value: '+15551234567' });
		const el = phone(h);
		await expect(el).toHaveValue('(555) 123-4567');
		await el.click();
		await setCaret(el, 4);
		await el.press('9');
		await expect(el).toHaveValue('(555) 912-3456');
		expect(await caret(el)).toEqual([7, 7]);
		await el.press('Backspace');
		await expect(el).toHaveValue('(555) 123-456');
		expect(await caret(el)).toEqual([4, 4]);
	});

	test('Backspace and Delete over a separator remove the neighbouring digit', async ({ h }) => {
		await h.mount('PhoneInput', { label: true, value: '+15551234567' });
		const el = phone(h);
		await el.click();
		await setCaret(el, 6);
		await el.press('Backspace');
		await expect(el).toHaveValue('(551) 234-567');
		expect(await caret(el)).toEqual([3, 3]);
		await setCaret(el, 5);
		await el.press('Delete');
		await expect(el).toHaveValue('(551) 345-67');
	});

	test('a leading + starts an international number', async ({ h }) => {
		await h.mount('PhoneInput', { label: true, value: '' });
		const el = phone(h);
		await el.click();
		await el.pressSequentially('+');
		await expect(el).toHaveValue('+');
		expect(await caret(el)).toEqual([1, 1]);
		await el.pressSequentially('442071838750');
		await expect(el).toHaveValue('+442 071 838 750');
		expect(await h.val('value')).toBe('+442071838750');
		await el.fill('+15551234567');
		await expect(el).toHaveValue('+1 (555) 123-4567');
	});

	test('the country prop sets the calling code of a national number', async ({ h }) => {
		await h.mount('PhoneInput', { label: true, value: '+442071838750', country: '44' });
		const el = phone(h);
		await expect(el).toHaveValue('207 183 875 0');
		await expect(el).toHaveAttribute('placeholder', '+44 207 183 8750');
		await el.fill('');
		await el.pressSequentially('2079460000');
		expect(await h.val('value')).toBe('+442079460000');
	});

	test('follows the bound value, fires onchange and posts the E.164 value through a hidden input', async ({ h }) => {
		await h.mount('PhoneInput', { label: true, value: '' }, { fns: onchange, props: { name: 'tel' } });
		const el = phone(h);
		await el.click();
		await el.pressSequentially('55');
		expect((await h.events('change')).map((e) => e.args[0])).toEqual(['+15', '+155']);
		await expect(h.stage.locator('input[type=hidden][name=tel]')).toHaveValue('+155');
		await expect(el).not.toHaveAttribute('name', /.+/);
		await h.set('value', '+15550001111');
		await expect(el).toHaveValue('(555) 000-1111');
		await h.set('value', '');
		await expect(el).toHaveValue('');
		await expect(h.stage.locator('input[type=hidden][name=tel]')).toHaveValue('');
	});

	test('error, hint, disabled and an aria-label name', async ({ h }) => {
		await h.mount('PhoneInput', { hint: true, error: true, disabled: true, value: '' });
		const el = h.stage.getByRole('textbox', { name: 'Phone' });
		await expect(el).toBeDisabled();
		await expect(el).toHaveAttribute('aria-invalid', 'true');
		await expect(h.stage.getByText('Bad number')).toBeVisible();
		await h.mount('PhoneInput', { hint: true, value: '' });
		await expect(h.stage.getByText('Include area code')).toBeVisible();
	});
});

test.describe('CurrencyInput', () => {
	test('groups digits live, formats on blur and unformats on focus', async ({ h }) => {
		await h.mount('CurrencyInput', { label: true, value: null }, { fns: onchange });
		const el = amount(h);
		await expect(el).toHaveAttribute('placeholder', '$0.00');
		await el.click();
		await el.pressSequentially('1234.567');
		await expect(el).toHaveValue('1,234.56');
		expect(await h.val('value')).toBe(1234.56);
		await el.blur();
		await expect(el).toHaveValue('$1,234.56');
		await el.focus();
		await expect(el).toHaveValue('1,234.56');
		expect((await h.events('change')).at(-1)!.args[0]).toBe(1234.56);
	});

	test('typing in the middle keeps the caret', async ({ h }) => {
		await h.mount('CurrencyInput', { label: true, value: 1234 });
		const el = amount(h);
		await el.focus();
		await expect(el).toHaveValue('1,234');
		await setCaret(el, 1);
		await el.press('5');
		await expect(el).toHaveValue('15,234');
		expect(await caret(el)).toEqual([2, 2]);
		await el.press('Backspace');
		await expect(el).toHaveValue('1,234');
		expect(await caret(el)).toEqual([1, 1]);
	});

	test('locale and currency set the separators and the decimals', async ({ h }) => {
		await h.mount('CurrencyInput', { label: true, value: null, locale: 'de-DE', currency: 'EUR' });
		const el = amount(h);
		await el.click();
		await el.pressSequentially('1234,5');
		await expect(el).toHaveValue('1.234,5');
		expect(await h.val('value')).toBe(1234.5);
		await el.blur();
		expect((await el.inputValue()).replace(/\s/g, ' ')).toBe('1.234,50 €');
		await h.mount('CurrencyInput', { label: true, value: null, currency: 'JPY' });
		await amount(h).click();
		await amount(h).pressSequentially('12.5');
		await expect(amount(h)).toHaveValue('125');
	});

	test('negative amounts, and allowNegative off', async ({ h }) => {
		await h.mount('CurrencyInput', { label: true, value: null });
		await amount(h).click();
		await amount(h).pressSequentially('-5');
		await expect(amount(h)).toHaveValue('-5');
		expect(await h.val('value')).toBe(-5);
		await amount(h).fill('');
		expect(await h.val('value')).toBe(null);
		await h.mount('CurrencyInput', { label: true, value: null }, { props: { allowNegative: false } });
		await amount(h).click();
		await amount(h).pressSequentially('-5');
		await expect(amount(h)).toHaveValue('5');
	});

	test('min and max clamp on blur; a numeric string is read as a number', async ({ h }) => {
		await h.mount('CurrencyInput', { label: true, value: null }, { props: { min: 10, max: 100 }, fns: onchange });
		const el = amount(h);
		await el.click();
		await el.pressSequentially('500');
		await el.blur();
		await expect(el).toHaveValue('$100.00');
		expect(await h.val('value')).toBe(100);
		expect((await h.events('change')).at(-1)!.args[0]).toBe(100);
		await el.focus();
		await el.fill('2');
		await el.blur();
		await expect(el).toHaveValue('$10.00');
		await el.focus();
		await el.fill('');
		await el.blur();
		await expect(el).toHaveValue('');
		await h.mount('CurrencyInput', { label: true, value: null }, { props: { value: '12.5' } });
		await expect(amount(h)).toHaveValue('$12.50');
		await h.mount('CurrencyInput', { label: true, value: null }, { props: { value: 'abc' } });
		await expect(amount(h)).toHaveValue('');
	});

	test('posts the plain number through a hidden input and follows the bound value', async ({ h }) => {
		await h.mount('CurrencyInput', { label: true, value: 1234.5 }, { props: { name: 'price' } });
		await expect(h.stage.locator('input[type=hidden][name=price]')).toHaveValue('1234.5');
		await expect(amount(h)).toHaveValue('$1,234.50');
		await h.set('value', null);
		await expect(amount(h)).toHaveValue('');
		await expect(h.stage.locator('input[type=hidden][name=price]')).toHaveValue('');
	});
});

test.describe('CardInput', () => {
	test('groups by brand, shows the brand and binds the digits', async ({ h }) => {
		await h.mount('CardInput', { label: true, value: '' });
		const el = card(h);
		await expect(el).toHaveAttribute('autocomplete', 'cc-number');
		await expect(el).toHaveAttribute('inputmode', 'numeric');
		await el.click();
		await el.pressSequentially('4242424242424242');
		await expect(el).toHaveValue('4242 4242 4242 4242');
		await expect(h.stage.getByText('Visa', { exact: true })).toBeVisible();
		await expect(el).toHaveAccessibleDescription('Visa');
		expect(await h.val('value')).toBe('4242424242424242');
		expect(await h.val('brand')).toBe('visa');
		await el.fill('');
		await el.pressSequentially('378282246310005');
		await expect(el).toHaveValue('3782 822463 10005');
		expect(await h.val('brand')).toBe('amex');
		await expect(h.stage.getByText('American Express')).toBeVisible();
		await el.fill('');
		await expect(h.stage.locator('[data-brand]')).toHaveCount(0);
		expect(await h.val('brand')).toBe('unknown');
	});

	test('typing in the middle keeps the caret', async ({ h }) => {
		await h.mount('CardInput', { label: true, value: '4242424242' });
		const el = card(h);
		await expect(el).toHaveValue('4242 4242 42');
		await el.click();
		await setCaret(el, 2);
		await el.press('9');
		await expect(el).toHaveValue('4294 2424 242');
		expect(await caret(el)).toEqual([3, 3]);
		await setCaret(el, 5);
		await el.press('Backspace');
		await expect(el).toHaveValue('4292 4242 42');
	});

	test('checks the Luhn digit after blur and only then', async ({ h }) => {
		await h.mount('CardInput', { label: true, value: '' });
		const el = card(h);
		await el.click();
		await el.pressSequentially('4242424242424241');
		await expect(el).not.toHaveAttribute('aria-invalid', 'true');
		await el.blur();
		await expect(el).toHaveAttribute('aria-invalid', 'true');
		await expect(h.stage.getByText('Check the card number')).toBeVisible();
		await el.focus();
		await expect(el).not.toHaveAttribute('aria-invalid', 'true');
		await el.fill('4242424242424242');
		await el.blur();
		await expect(el).not.toHaveAttribute('aria-invalid', 'true');
		await h.mount('CardInput', { label: true, value: '4242424242424241' }, { props: { checkDigit: false } });
		await card(h).focus();
		await card(h).blur();
		await expect(card(h)).not.toHaveAttribute('aria-invalid', 'true');
		await h.mount('CardInput', { label: true, value: '4242424242424241', error: true });
		await card(h).focus();
		await card(h).blur();
		await expect(h.stage.getByText('Declined')).toBeVisible();
		await expect(h.stage.getByText('Check the card number')).toHaveCount(0);
	});

	test('posts the digits through a hidden input and follows the bound value', async ({ h }) => {
		await h.mount('CardInput', { label: true, value: '4242 4242' }, { props: { name: 'card' } });
		await expect(card(h)).toHaveValue('4242 4242');
		await expect(h.stage.locator('input[type=hidden][name=card]')).toHaveValue('42424242');
		await h.set('value', '5555555555554444');
		await expect(card(h)).toHaveValue('5555 5555 5555 4444');
		await expect(h.stage.getByText('Mastercard')).toBeVisible();
	});

	test('never logs or stores the number', async ({ h }) => {
		await h.mount('CardInput', { label: true, value: '' });
		await h.page.evaluate(() => {
			const w = window as any;
			w.__logged = [];
			for (const k of ['log', 'info', 'debug', 'warn', 'error']) { const o = (console as any)[k]; (console as any)[k] = (...a: unknown[]) => { w.__logged.push(a.join(' ')); o.apply(console, a); }; w.__orig = w.__orig ?? {}; w.__orig[k] ??= o; }
		});
		await card(h).click();
		await card(h).pressSequentially('4242424242424242');
		await card(h).blur();
		const seen = await h.page.evaluate(() => {
			const w = window as any;
			for (const k of Object.keys(w.__orig)) (console as any)[k] = w.__orig[k];
			return { logged: w.__logged.join('|'), local: localStorage.length, session: sessionStorage.length, attrs: [...document.querySelectorAll('#stage *')].flatMap((e) => [...e.attributes].filter((a) => a.name !== 'value').map((a) => a.value)).join('|') };
		});
		expect(seen.logged).not.toContain('4242');
		expect(seen.local).toBe(0);
		expect(seen.session).toBe(0);
		expect(seen.attrs).not.toContain('4242');
	});
});

test.describe('mask action', () => {
	test('masks the initial value and every edit, and reports the result', async ({ h }) => {
		await h.mount('Mask', { value: '5551234567' });
		const el = h.stage.getByLabel('Masked');
		await expect(el).toHaveValue('(555) 123-4567');
		await el.click();
		await setCaret(el, 4);
		await el.press('9');
		await expect(el).toHaveValue('(555) 912-3456');
		expect(await caret(el)).toEqual([7, 7]);
		await el.press('Backspace');
		expect((await h.events('mask')).at(-1)!.args).toEqual(['(555) 123-456', '555123456', false]);
		await el.press('End');
		await el.pressSequentially('7');
		expect((await h.events('mask')).at(-1)!.args).toEqual(['(555) 123-4567', '5551234567', true]);
		await el.fill('55a');
		await expect(el).toHaveValue('(55');
		expect((await h.events('mask')).at(-1)!.args).toEqual(['(55', '55', false]);
	});

	test('a separator deleted with Backspace takes the digit before it', async ({ h }) => {
		await h.mount('Mask', { value: '5551234567' });
		const el = h.stage.getByLabel('Masked');
		await el.click();
		await setCaret(el, 6);
		await el.press('Backspace');
		await expect(el).toHaveValue('(551) 234-567');
		await setCaret(el, 5);
		await el.press('Delete');
		await expect(el).toHaveValue('(551) 345-67');
	});

	test('another pattern', async ({ h }) => {
		await h.mount('Mask', { pattern: '99/99/9999', value: '' });
		const el = h.stage.getByLabel('Masked');
		await el.click();
		await el.pressSequentially('31122026');
		await expect(el).toHaveValue('31/12/2026');
		// a new pattern re-masks what is there
		await h.set('pattern', '99-99');
		await expect(el).toHaveValue('31-12');
	});

	test('a pattern edited in place on a $state options object re-masks too', async ({ h }) => {
		await h.mount('Mask', { pattern: '99/99/9999', value: '', inPlace: true });
		const el = h.stage.getByLabel('Masked');
		await el.click();
		await el.pressSequentially('31122026');
		await expect(el).toHaveValue('31/12/2026');
		await h.set('pattern', '99-99');
		await expect(el).toHaveValue('31-12');
	});

	test('an input type without a selection (email) is masked too', async ({ h }) => {
		await h.mount('Mask', { pattern: 'aa-99', value: '', type: 'email' });
		const el = h.stage.getByLabel('Masked');
		await el.fill('ab12');
		await expect(el).toHaveValue('ab-12');
	});
});
