import { test, expect, type Harness } from './fixtures';

// What NumberInput writes for what was typed, stepped or only passed through.

const mount = (h: Harness, value: number | null, props: Record<string, unknown> = {}) =>
	h.mount('NumberInput', {}, { props: { ...props, value }, bind: ['value'], fns: { onchange: `(ev) => (v) => ev('change', v)` } });
const input = (h: Harness) => h.stage.getByRole('spinbutton');
const changes = async (h: Harness) => (await h.events('change')).map((e) => e.args[0]);

test.describe('NumberInput: passing through', () => {
	for (const [name, value, props] of [['above max', 500, { max: 10 }], ['below min', -3, { min: 0 }], ['between steps', 2.5, {}]] as const) {
		test(`a value ${name} is kept when nothing is typed`, async ({ h }) => {
			await mount(h, value, props);
			await input(h).focus();
			await h.page.keyboard.press('Enter');
			await h.page.keyboard.press('Tab');
			await h.settle();
			expect(await h.val('value')).toBe(value);
			await expect(input(h)).toHaveValue(String(value));
			expect(await changes(h)).toEqual([]);
			// what is typed still has to fit
			await input(h).fill('7.4');
			await input(h).blur();
			expect(await h.val('value')).toBe(7);
			expect(await changes(h)).toEqual([7]);
		});
	}
});

test.describe('NumberInput: step and decimals', () => {
	const type = async (h: Harness, text: string) => { await input(h).fill(text); await input(h).blur(); return h.val('value'); };

	test('step="any" keeps what was typed within min / max, and the arrows step by 1', async ({ h }) => {
		await mount(h, 0, { step: 'any', min: -5, max: 100 });
		for (const [text, value] of [['2.5', 2.5], ['0.0000001', 1e-7], ['3.14159265358979', 3.14159265358979], ['1,000.25', 100], ['250', 100], ['-9.5', -5]] as const) expect(await type(h, text), text).toBe(value);
		await type(h, '2.3');
		await input(h).press('ArrowDown');
		expect(await h.val('value')).toBe(1.3);
		await h.stage.getByRole('button', { name: 'Increase' }).click();
		expect(await h.val('value')).toBe(2.3);
	});

	test('the default step still rounds to a whole number', async ({ h }) => {
		await mount(h, 0);
		expect(await type(h, '2.5')).toBe(3);
	});

	test('a step written with an exponent has its decimals', async ({ h }) => {
		await mount(h, 0, { step: 1e-7 });
		expect(await type(h, '0.5')).toBe(0.5);
		expect(await type(h, '0.12345678')).toBe(0.1234568);
		await input(h).press('ArrowUp');
		expect(await h.val('value')).toBe(0.1234569);
		await mount(h, 0, { step: 2.5e-8 });
		await input(h).press('ArrowUp');
		expect(await h.val('value')).toBe(2.5e-8);
		await mount(h, 0, { step: 1e21 });
		await input(h).press('ArrowUp');
		expect(await h.val('value')).toBe(1e21);
	});

	test('Slider: a step written with an exponent has its decimals', async ({ h }) => {
		await h.mount('Slider', { label: true }, { props: { value: 0, min: 0, max: 1e-6, step: 1e-7 }, bind: ['value'] });
		const thumb = h.stage.getByRole('slider');
		await thumb.focus();
		await thumb.press('ArrowRight');
		await thumb.press('ArrowRight');
		expect(await h.val('value')).toBe(2e-7);
	});

	test('a schema number keeps its decimals, in SchemaForm too', async ({ h }) => {
		const schema = { type: 'object', properties: { ratio: { type: 'number', title: 'Ratio' }, tiny: { type: 'number', title: 'Tiny', multipleOf: 1e-7 }, n: { type: 'integer', title: 'N' } } };
		await h.mount('SchemaForm', {}, { props: { schema, value: {} }, fns: { onsubmit: `(ev) => (v) => ev('submit', v)` } });
		const d = h.stage.getByRole('dialog');
		for (const [name, text] of [['ratio', '2.5'], ['tiny', '12345.6789012'], ['n', '7']]) await d.getByTestId(`sf-field-${name}`).fill(text);
		await d.getByTestId('sf-submit').click();
		await expect.poll(async () => (await h.events('submit')).map((e) => e.args[0])).toEqual([{ ratio: 2.5, tiny: 12345.6789012, n: 7 }]);
	});
});

test.describe('NumberInput: decimal comma', () => {
	const type = async (h: Harness, text: string) => { await input(h).fill(text); await input(h).blur(); return h.val('value'); };

	test('2,5 is two and a half, not 25, and 1,000 is still a thousand', async ({ h }) => {
		await mount(h, null, { step: 'any' });
		expect(await type(h, '2,5')).toBe(2.5);
		await expect(input(h)).toHaveValue('2.5');
		expect(await type(h, '1,000')).toBe(1000);
		expect(await type(h, '1.234,5')).toBe(1234.5);
		expect(await changes(h)).toEqual([2.5, 1000, 1234.5]);
	});

	test('what is read from either separator, grouping and spaces', async ({ h }) => {
		await mount(h, null, { step: 'any' });
		const cases = [['0,125', 0.125], ['-1,5', -1.5], ['+3,25', 3.25], [',5', 0.5], ['1,5000', 1.5], ['1,000,000', 1e6], ['1.000.000', 1e6],
			['-1,234,567.25', -1234567.25], ['1 000', 1000], ["1'000", 1000], ['1_000', 1000], ['−2,5', -2.5], ['1,5e2', 150], ['1.000', 1]] as const;
		for (const [text, value] of cases) expect(await type(h, text), text).toBe(value);
		// not a number: the value stays
		for (const text of ['abc', '1,2,3', '1.2.3', '1,00,0', "'", '_', '1,2.3', '1.2,3', '1,234.5.6']) expect(await type(h, text), text).toBe(1);
	});

	test('the default step rounds 2,5 as it rounds 2.5', async ({ h }) => {
		await mount(h, null);
		expect(await type(h, '2,5')).toBe(3);
	});

	test('with a locale, the value is shown with its separator and a lone one before three digits follows it', async ({ h }) => {
		await mount(h, 2.5, { step: 'any', locale: 'de-DE' });
		await expect(input(h)).toHaveValue('2,5');
		expect(await type(h, '1.000')).toBe(1000);
		await expect(input(h)).toHaveValue('1000');
		expect(await type(h, '1,000')).toBe(1);
		expect(await type(h, '0,75')).toBe(0.75);
		await expect(input(h)).toHaveValue('0,75');
		// passing through does not rewrite the shown value
		await input(h).focus();
		await input(h).blur();
		expect(await h.val('value')).toBe(0.75);
		// text that is no number puts the value back, with the locale's separator
		expect(await type(h, '1,2,3')).toBe(0.75);
		await expect(input(h)).toHaveValue('0,75');
	});

	test('a locale with its own separators (ar-EG): its decimal separator and digits are read, and shown back', async ({ h }) => {
		await mount(h, 2.5, { step: 'any', locale: 'ar-EG' });
		await expect(input(h)).toHaveValue('2٫5');
		expect(await type(h, '3٫75')).toBe(3.75);
		await expect(input(h)).toHaveValue('3٫75');
		expect(await type(h, '١٬٢٣٤٫٥')).toBe(1234.5);
		expect(await type(h, '0.5')).toBe(0.5);
		// passing through keeps the value
		await input(h).focus();
		await input(h).blur();
		expect(await h.val('value')).toBe(0.5);
	});

	test('DataTable: an editable number cell takes the table locale', async ({ h }) => {
		await h.mount('DataTableEdit', { host: 'flex', fill: 'none', virtual: false, count: 3, hostH: 700, locale: 'de-DE' });
		const cell = h.stage.locator('tbody tr[data-index="0"] td[data-ci="2"]');
		await cell.focus();
		await h.page.keyboard.press('Enter');
		const ed = h.stage.getByRole('spinbutton', { name: 'Qty' });
		await ed.fill('2,5');
		await h.page.keyboard.press('Enter');
		await expect.poll(async () => (await h.events('commit')).map((e) => e.args)).toEqual([[1, 'qty', 2.5]]);
		await cell.focus();
		await h.page.keyboard.press('Enter');
		await expect(ed).toHaveValue('2,5');
	});
});
