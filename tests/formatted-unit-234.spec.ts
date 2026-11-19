import { test, expect, type Harness } from './fixtures';

// The pure helpers behind the masks and the phone / currency / card inputs (#234), run in the harness page so the library code is covered.

const run = <T>(h: Harness, mod: 'maskMod' | 'formatted', body: string, arg?: unknown): Promise<T> =>
	h.page.evaluate(([m, src, a]) => new Function('m', 'arg', `return (${src})(m, arg)`)((window as any).__h.lib[m], a), [mod, `(m, arg) => { ${body} }`, arg] as const) as Promise<T>;
const mask = <T>(h: Harness, body: string, arg?: unknown) => run<T>(h, 'maskMod', body, arg);
const fmt = <T>(h: Harness, body: string, arg?: unknown) => run<T>(h, 'formatted', body, arg);

test.describe('mask helpers', () => {
	test('applyMask formats, skips input a slot rejects, drops extras and keeps the caret after the same characters', async ({ h }) => {
		expect(await mask(h, "return m.applyMask('5551234567', '(999) 999-9999');")).toMatchObject({ text: '(555) 123-4567', raw: '5551234567', complete: true, caret: 14 });
		expect(await mask(h, "return m.applyMask('55x5', '(999) 999-9999');")).toMatchObject({ text: '(555', raw: '555', complete: false });
		expect(await mask(h, "return m.applyMask('5551234567890', '(999) 999-9999');")).toMatchObject({ text: '(555) 123-4567' });
		expect(await mask(h, "return m.applyMask('', '(999) 999-9999');")).toMatchObject({ text: '', caret: 0, complete: false });
		// a digit typed after the third one, caret in the middle
		expect(await mask(h, "return m.applyMask('(5559) 123-4567', '(999) 999-9999', 5);")).toMatchObject({ text: '(555) 912-3456', caret: 7 });
		// letters and alphanumerics
		expect(await mask(h, "return m.applyMask('ab12', 'aa-99');")).toMatchObject({ text: 'ab-12', raw: 'ab12', complete: true });
		expect(await mask(h, "return m.applyMask('a1b2c3', '***-***');")).toMatchObject({ text: 'a1b-2c3' });
		expect(await mask(h, "return m.applyMask('1-2', '9\\\\-9\\\\-9');")).toMatchObject({ text: '1-2' });
	});

	test('deleting a separator removes the character beside it', async ({ h }) => {
		// Backspace over the space of "(555) 123": the text became "(555)123" with the caret after ")"
		expect(await mask(h, "return m.applyMask('(555)123', '(999) 999-9999', 5, '(555) 123', 'back');")).toMatchObject({ text: '(551) 23', caret: 3 });
		// Delete forward over the same separator
		expect(await mask(h, "return m.applyMask('(555)123', '(999) 999-9999', 5, '(555) 123', 'forward');")).toMatchObject({ text: '(555) 23', caret: 4 });
		// nothing before the caret: nothing to remove; a caret at the end for forward
		expect(await mask(h, "return m.applyMask(')123', '(999) 999-9999', 0, ') 123', 'back');")).toMatchObject({ raw: '123' });
		expect(await mask(h, "return m.applyMask('(555)', '(999) 999-9999', 5, '(555) ', 'forward');")).toMatchObject({ text: '(555' });
		// an edit that changed a digit is not a separator deletion
		expect(await mask(h, "return m.applyMask('(55) 123', '(999) 999-9999', 3, '(555) 123', 'back');")).toMatchObject({ text: '(551) 23' });
	});

	test('caretAfter, significant and reformat', async ({ h }) => {
		expect(await mask(h, "const d = (c) => c >= '0' && c <= '9'; return [m.caretAfter('(555) 123', 0, d), m.caretAfter('(555) 123', 3, d), m.caretAfter('(555) 123', 4, d), m.caretAfter('(555) 123', 99, d), m.significant('a1b2', d)];")).toEqual([0, 4, 7, 9, '12']);
		expect(await mask(h, "return m.reformat('1234', 2, (s) => s.replace(/(..)/, '$1-'), (c) => c >= '0' && c <= '9');")).toEqual({ text: '12-34', caret: 2 });
		// the formatter dropped characters that did not fit: the caret clamps to what is left
		expect(await mask(h, "return m.reformat('12345', 5, (s) => s.slice(0, 3), (c) => c >= '0' && c <= '9');")).toEqual({ text: '123', caret: 3 });
	});

	test('compileMask counts slots', async ({ h }) => {
		expect(await mask(h, "const c = m.compileMask('(99) a\\\\9'); return [c.size, c.slots.map((s) => s.kind ?? s.lit).join('')];")).toEqual([3, '(99) a9']);
	});
});

test.describe('phone formatting', () => {
	test('groups national and international numbers and builds E.164', async ({ h }) => {
		const out = await fmt<unknown[]>(h, `return [
			m.formatNanp(''), m.formatNanp('55'), m.formatNanp('5551'), m.formatNanp('5551234567'), m.formatNanp('555123456789'),
			m.formatGeneric('2071838750'), m.formatGeneric('20'),
			m.formatPhoneDigits('5551234567', false), m.formatPhoneDigits('5551234567', false, '44'), m.formatPhoneDigits('', true), m.formatPhoneDigits('1', true), m.formatPhoneDigits('15551234567', true), m.formatPhoneDigits('442071838750', true),
			m.phoneValue('5551234567', false), m.phoneValue('', false), m.phoneValue('442071838750', true), m.phoneValue('2071838750', false, '44'),
			m.phoneText('+15551234567'), m.phoneText('+442071838750'), m.phoneText('+442071838750', '44'), m.phoneText(''), m.phoneText(undefined),
			m.isInternational('  +1'), m.isInternational('1')
		];`);
		expect(out).toEqual([
			'', '(55', '(555) 1', '(555) 123-4567', '(555) 123-4567',
			'207 183 875 0', '20',
			'(555) 123-4567', '555 123 456 7', '+', '+1', '+1 (555) 123-4567', '+442 071 838 750',
			'+15551234567', '', '+442071838750', '+442071838750',
			'(555) 123-4567', '+442 071 838 750', '207 183 875 0', '', '',
			true, false
		]);
	});

	test('editPhone keeps the caret and the value', async ({ h }) => {
		expect(await fmt(h, "return m.editPhone('5', 1);")).toEqual({ text: '(5', caret: 2, value: '+15' });
		expect(await fmt(h, "return m.editPhone('+', 1);")).toEqual({ text: '+', caret: 1, value: '' });
		expect(await fmt(h, "return m.editPhone('+15551234567', 11);")).toEqual({ text: '+1 (555) 123-4567', caret: 16, value: '+15551234567' });
		expect(await fmt(h, "return m.editPhone('(5559) 123-4567', 5);")).toEqual({ text: '(555) 912-3456', caret: 7, value: '+15559123456' });
		expect(await fmt(h, "return m.editPhone('2071838750', 10, '44');")).toEqual({ text: '207 183 875 0', caret: 13, value: '+442071838750' });
	});
});

test.describe('currency formatting', () => {
	test('reads the separators and decimals of a locale and currency', async ({ h }) => {
		expect(await fmt(h, "const i = m.currencyInfo(); return [i.group, i.decimal, i.fraction, i === m.currencyInfo('en-US', 'USD')];")).toEqual([',', '.', 2, true]);
		expect(await fmt(h, "const i = m.currencyInfo('de-DE', 'EUR'); return [i.group, i.decimal, i.fraction];")).toEqual(['.', ',', 2]);
		expect(await fmt(h, "return m.currencyInfo('ja-JP', 'JPY').fraction;")).toBe(0);
	});

	test('formats, edits and parses', async ({ h }) => {
		expect(await fmt(h, "return [m.formatCurrency(1234.5), m.formatCurrency(null), m.formatCurrency(NaN), m.formatCurrency(1234.5, 'en-US', 'EUR')];")).toEqual(['$1,234.50', '', '', '€1,234.50']);
		expect(await fmt(h, "const i = m.currencyInfo(); return [m.currencyEditText(1234.5, i), m.currencyEditText(-5, i), m.currencyEditText(null, i), m.currencyEditText(NaN, i)];")).toEqual(['1,234.5', '-5', '', '']);
		expect(await fmt(h, "const i = m.currencyInfo(); return [m.parseCurrency('1,234.5', i), m.parseCurrency('-', i), m.parseCurrency('', i), m.parseCurrency('1.2.3', i), m.parseCurrency('-0.5', i), m.parseCurrency('−1', i)];")).toEqual([1234.5, null, null, null, -0.5, -1]);
		expect(await fmt(h, "const i = m.currencyInfo('de-DE', 'EUR'); return [m.parseCurrency('1.234,5', i), m.currencyEditText(1234.5, i)];")).toEqual([1234.5, '1.234,5']);
	});

	test('editCurrency groups digits live, limits decimals and keeps the caret', async ({ h }) => {
		const e = (args: string) => fmt(h, `const i = m.currencyInfo(); return m.editCurrency(${args});`);
		expect(await e("'1234', 4, i")).toEqual({ text: '1,234', caret: 5, value: 1234 });
		expect(await e("'1,2345', 6, i")).toEqual({ text: '12,345', caret: 6, value: 12345 });
		expect(await e("'1,2.345', 5, i")).toEqual({ text: '12.34', caret: 4, value: 12.34 });
		expect(await e("'.5', 2, i")).toEqual({ text: '.5', caret: 2, value: 0.5 });
		expect(await e("'007', 3, i")).toEqual({ text: '7', caret: 1, value: 7 });
		expect(await e("'-12', 3, i")).toEqual({ text: '-12', caret: 3, value: -12 });
		expect(await e("'-12', 3, i, false")).toEqual({ text: '12', caret: 2, value: 12 });
		expect(await e("'-', 1, i")).toEqual({ text: '-', caret: 1, value: null });
		expect(await e("'1x', 2, i")).toEqual({ text: '1', caret: 1, value: 1 });
		expect(await e("'1.', 2, i")).toEqual({ text: '1.', caret: 2, value: 1 });
		expect(await e("'', 0, i")).toEqual({ text: '', caret: 0, value: null });
		expect(await e("'12345678901234567890', 20, i")).toMatchObject({ text: '12,345,678,901,234,567,890' });
		// the decimal separator of de-DE, and "." typed as it
		expect(await fmt(h, "return m.editCurrency('1234,5', 6, m.currencyInfo('de-DE', 'EUR'));")).toEqual({ text: '1.234,5', caret: 7, value: 1234.5 });
		expect(await fmt(h, "return m.editCurrency('12.5', 4, m.currencyInfo('fr-FR', 'EUR'));")).toMatchObject({ text: '12,5', value: 12.5 });
		// "." is de-DE's group separator, not a decimal point
		expect(await fmt(h, "return m.editCurrency('12.5', 4, m.currencyInfo('de-DE', 'EUR'));")).toMatchObject({ text: '125', value: 125 });
		// a currency without minor units takes no decimals
		expect(await fmt(h, "return m.editCurrency('1.5', 3, m.currencyInfo('ja-JP', 'JPY'));")).toMatchObject({ text: '15', value: 15 });
	});
});

test.describe('card formatting', () => {
	test('detects the brand from the leading digits', async ({ h }) => {
		const cases: [string, string][] = [
			['4242424242424242', 'visa'], ['5555555555554444', 'mastercard'], ['2221000000000009', 'mastercard'], ['378282246310005', 'amex'], ['341111111111111', 'amex'],
			['6011111111111117', 'discover'], ['6500000000000002', 'discover'], ['30569309025904', 'diners'], ['36227206271667', 'diners'], ['3530111333300000', 'jcb'], ['6200000000000005', 'unionpay'], ['9', 'unknown'], ['', 'unknown'], ['4242 4242', 'visa']
		];
		expect(await fmt<string[]>(h, 'return arg.map(([n]) => m.detectCardBrand(n));', cases)).toEqual(cases.map((c) => c[1]));
		expect(await fmt(h, "return ['visa', 'amex', 'diners', 'jcb', 'mastercard', 'discover', 'unionpay', 'unknown'].map(m.cardBrandLabel);")).toEqual(['Visa', 'American Express', 'Diners Club', 'JCB', 'Mastercard', 'Discover', 'UnionPay', '']);
	});

	test('groups digits by brand and caps the length', async ({ h }) => {
		expect(await fmt(h, "return [m.formatCard('4242424242424242'), m.formatCard('378282246310005'), m.formatCard('30569309025904'), m.formatCard('42424'), m.formatCard(''), m.formatCard('99999999999999999999999'), m.formatCard('37828224631000599')];")).toEqual(['4242 4242 4242 4242', '3782 822463 10005', '3056 930902 5904', '4242 4', '', '9999 9999 9999 9999 999', '3782 822463 10005']);
	});

	test('the Luhn check and card validity', async ({ h }) => {
		expect(await fmt(h, "return [m.luhn('4242424242424242'), m.luhn('4242424242424241'), m.luhn(''), m.cardValid('4242424242424242'), m.cardValid('4242424242424241'), m.cardValid('42424242'), m.cardValid('378282246310005')];")).toEqual([true, false, false, true, false, false, true]);
	});

	test('editCard keeps the caret while grouping', async ({ h }) => {
		expect(await fmt(h, "return m.editCard('42424', 5);")).toEqual({ text: '4242 4', caret: 6, value: '42424' });
		expect(await fmt(h, "return m.editCard('4242 9 4242', 6);")).toEqual({ text: '4242 9424 2', caret: 6, value: '424294242' });
		expect(await fmt(h, "return m.editCard('4242424', 7, '4242 4242', 'back');")).toMatchObject({ value: '4242424' });
	});
});
