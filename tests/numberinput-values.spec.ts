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
