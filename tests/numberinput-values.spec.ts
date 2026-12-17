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
		for (const [text, value] of [['2.5', 2.5], ['0.0000001', 1e-7], ['3.14159265358979', 3.14159265358979], ['1,0.25', 10.25], ['250', 100], ['-9.5', -5]] as const) expect(await type(h, text), text).toBe(value);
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
