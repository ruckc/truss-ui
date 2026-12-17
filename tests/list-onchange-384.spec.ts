import { test, expect, type Harness } from './fixtures';

// #384: `onchange(value)` on MultiSelect and TagInput, like the other value inputs: the user's changes only, after `value` is updated.

/** Records each call with what the bound value is at that moment. */
const onchange = `(ev) => (v) => ev('change', v, window.__h.state().vals.value)`;
const calls = async (h: Harness) => (await h.events('change')).map((e) => e.args);
/** `[next, bound value]` pairs: the binding is written first, so both are the same. */
const pairs = (...lists: string[][]) => lists.map((l) => [l, l]);

test.describe('MultiSelect onchange', () => {
	test('reports picks, removals, Backspace and the comma, after the binding; not programmatic changes', async ({ h }) => {
		await h.mount('MultiSelect', { allowCreate: true, value: [] }, { fns: { onchange } });
		const input = h.stage.getByRole('combobox');
		await input.click();
		await h.stage.getByRole('option').first().click();
		const first = ((await h.val('value')) as string[])[0];
		await expect.poll(() => calls(h)).toEqual(pairs([first]));
		await input.fill('brand new,');
		await expect.poll(() => calls(h)).toEqual(pairs([first], [first, 'brand new']));
		await input.press('Backspace');
		await h.stage.locator('.chip button').click();
		await expect.poll(() => calls(h)).toEqual(pairs([first], [first, 'brand new'], [first], []));
		// nothing to remove, a value set by the owner, and typing a filter (whose native change event must not arrive here) are no changes
		await input.press('Backspace');
		await h.set('value', [first]);
		await input.fill('zz');
		await input.blur();
		await h.settle();
		expect(await calls(h)).toHaveLength(4);
	});

	test('a tag created with Enter while results are pending is reported once', async ({ h }) => {
		await h.mount('MultiSelect', { allowCreate: true, async: true, value: [] }, { props: { debounce: 5000 }, fns: { onchange } });
		const input = h.stage.getByRole('combobox');
		await input.fill('typed');
		await input.press('Enter');
		await expect.poll(() => calls(h)).toEqual(pairs(['typed']));
		await expect(input).toHaveValue('');
	});
});

test.describe('TagInput onchange', () => {
	test('reports typed, pasted and suggested tags and removals, after the binding; not rejected tags or programmatic changes', async ({ h }) => {
		await h.mount('TagInput', { suggestions: true, validate: true, value: [] }, { fns: { onchange } });
		const input = h.stage.locator('input');
		await input.fill('a');
		await input.press('Enter');
		// one call for a whole paste
		await input.evaluate((el) => { const d = new DataTransfer(); d.setData('text', 'b, c\nfar too long'); el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); });
		await h.stage.getByRole('button', { name: '+ read' }).click();
		await expect.poll(() => calls(h)).toEqual(pairs(['a'], ['a', 'b', 'c'], ['a', 'b', 'c', 'read']));
		// a duplicate, and a tag `validate` rejects, change nothing
		await input.fill('a');
		await input.press('Enter');
		await input.fill('much too long');
		await input.press('Enter');
		await h.set('value', ['x', 'y']);
		await h.settle();
		expect(await calls(h)).toHaveLength(3);
		await input.press('Backspace');
		await h.stage.locator('.tag button').first().click();
		await expect.poll(async () => (await calls(h)).slice(3)).toEqual(pairs(['x'], []));
	});
});
