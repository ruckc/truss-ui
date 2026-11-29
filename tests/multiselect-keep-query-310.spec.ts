import { test, expect } from './fixtures';

// #310: `keepQuery` keeps the filter text, the filtered results and the open list while several matches are picked.
const options = [
	{ value: 'op', label: 'Oak Park' },
	{ value: 'oh', label: 'Oak Hill' },
	{ value: 'ol', label: 'Oakland' },
	{ value: 'od', label: 'Oakdale' },
	{ value: 'pv', label: 'Pine View' }
];
const OAK = ['Oak Park', 'Oak Hill', 'Oakland', 'Oakdale'];

test.describe('MultiSelect · keepQuery (#310)', () => {
	for (const async of [false, true]) {
		test.describe(async ? 'loadOptions' : 'options', () => {
			const go = (h: any, keepQuery: boolean) =>
				async
					? h.mount('MultiSelect', {}, {
							props: { value: [], ariaLabel: 'Tags', keepQuery, debounce: 10 },
							fns: { loadOptions: `() => async (q) => ${JSON.stringify(options)}.filter((o) => o.label.toLowerCase().includes(q.toLowerCase()))` }
						})
					: h.mount('MultiSelect', {}, { props: { options, value: [], ariaLabel: 'Tags', keepQuery } });

			test('two picks by click and two by Enter keep the text, results and open list', async ({ h }) => {
				await go(h, true);
				const input = h.stage.getByRole('combobox');
				const opts = h.stage.getByRole('option');
				await input.click();
				await input.fill('oak');
				await expect(opts).toHaveText(OAK);

				await opts.nth(0).click();
				await expect(input).toHaveValue('oak');
				await expect(opts).toHaveText(OAK);
				await expect(h.stage.getByRole('listbox')).toBeVisible();
				await opts.nth(1).click();
				await expect(input).toHaveValue('oak');
				await expect(opts).toHaveText(OAK);
				await expect(input).toBeFocused();
				expect(await h.val('value')).toEqual(['op', 'oh']);

				// keyboard: the active option stays where it was after each Enter
				// (the last click left the pointer on option 1, which is the active one)
				await expect(input).toHaveAttribute('aria-activedescendant', /-opt-1$/);
				await input.press('ArrowDown');
				await expect(input).toHaveAttribute('aria-activedescendant', /-opt-2$/);
				await input.press('Enter');
				await expect(input).toHaveValue('oak');
				await expect(input).toHaveAttribute('aria-activedescendant', /-opt-2$/);
				await input.press('ArrowDown');
				await input.press('Enter');
				await expect(input).toHaveValue('oak');
				await expect(input).toHaveAttribute('aria-activedescendant', /-opt-3$/);
				await expect(opts).toHaveText(OAK);
				await expect(h.stage.getByRole('listbox')).toBeVisible();
				expect(await h.val('value')).toEqual(['op', 'oh', 'ol', 'od']);

				// picking a selected option again removes it, and still keeps the query
				await input.press('Enter');
				await expect(input).toHaveValue('oak');
				expect(await h.val('value')).toEqual(['op', 'oh', 'ol']);
			});

			test('Escape clears the text', async ({ h }) => {
				await go(h, true);
				const input = h.stage.getByRole('combobox');
				await input.click();
				await input.fill('oak');
				await input.press('Enter');
				await expect(input).toHaveValue('oak');
				await input.press('Escape');
				await expect(h.stage.getByRole('listbox')).toBeHidden();
				await expect(input).toHaveValue('');
			});

			test('blur clears the text', async ({ h }) => {
				await go(h, true);
				const input = h.stage.getByRole('combobox');
				await input.click();
				await input.fill('oak');
				await input.press('Enter');
				await expect(input).toHaveValue('oak');
				await input.blur();
				await expect(input).toHaveValue('');
			});

			test('clearing the text by hand shows the full list again', async ({ h }) => {
				await go(h, true);
				const input = h.stage.getByRole('combobox');
				await input.click();
				await input.fill('oak');
				await input.press('Enter');
				await input.fill('');
				await expect(h.stage.getByRole('option')).toHaveCount(options.length);
			});

			test('without keepQuery a pick clears the text and resets the list', async ({ h }) => {
				await go(h, false);
				const input = h.stage.getByRole('combobox');
				const opts = h.stage.getByRole('option');
				await input.click();
				await input.fill('oak');
				await expect(opts).toHaveText(OAK);
				await opts.nth(1).click();
				await expect(input).toHaveValue('');
				await expect(opts).toHaveCount(options.length);
				await input.fill('oak');
				await expect(opts).toHaveText(OAK);
				await input.press('Enter');
				await expect(input).toHaveValue('');
				expect(await h.val('value')).toEqual(['oh', 'op']);
			});
		});
	}
});
