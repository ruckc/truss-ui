import { test, expect } from './fixtures';
import { wanted } from './helpers';

if (wanted('DataTableCells') || wanted('DataTable'))
	test.describe('DataTable: per-column cell and default fallback', () => {
		test('Column.cell renders only its column; the rest keep default rendering', async ({ h }) => {
			await h.mount('DataTableCells', { mode: 'column' });
			const T = h.stage;
			await expect(T.getByTestId('col-cell')).toHaveCount(3);
			await expect(T.getByTestId('col-cell').first()).toHaveText('Alpha!');
			const row = T.locator('tbody tr').first();
			await expect(row.locator('td[data-type="date"]')).toHaveText('Mar 1, 2024');
			await expect(row.locator('td[data-type="number"]').nth(1)).toHaveText('1,234.5');
			await expect(row.locator('td').nth(1).locator('.cell')).not.toHaveAttribute('title', /.+/);
			await expect(row.locator('td').nth(2).locator('.cell')).toHaveAttribute('title', /.+/);
		});

		test('Column.cell wins over the table-level cell', async ({ h }) => {
			await h.mount('DataTableCells', { mode: 'both' });
			await expect(h.stage.getByTestId('col-cell')).toHaveCount(3);
			await expect(h.stage.getByTestId('tbl-cell')).toHaveCount(0);
			await expect(h.stage.locator('tbody tr').first().locator('td').nth(2)).toHaveText('-');
		});

		test('table-level cell receives the default text as its third argument', async ({ h }) => {
			await h.mount('DataTableCells', { mode: 'fallback' });
			const row = h.stage.locator('tbody tr').first();
			await expect(row.getByTestId('tbl-cell')).toHaveText('Alpha?');
			await expect(row.getByTestId('fb').nth(1)).toHaveText('Mar 1, 2024');
			await expect(row.getByTestId('fb').nth(2)).toHaveText('1,234.5');
			await expect(h.stage.locator('tbody tr').nth(1).getByTestId('fb').nth(2)).toHaveText('');
		});

		test('table-level cell alone and no cell at all; displayValue is exported', async ({ h }) => {
			await h.mount('DataTableCells', { mode: 'table' });
			await expect(h.stage.getByTestId('tbl-cell')).toHaveCount(3);
			await h.mount('DataTableCells', { mode: 'none' });
			await expect(h.stage.locator('tbody tr').first()).toContainText('Alpha');
			await expect(h.stage.getByTestId('dv')).toHaveText('1,234.5');
		});

		test('sorting uses the raw value, not the custom cell', async ({ h }) => {
			await h.mount('DataTableCells', { mode: 'column' });
			await h.stage.getByRole('columnheader', { name: /Name/ }).locator('button.head').click();
			await h.stage.getByRole('columnheader', { name: /Name/ }).locator('button.head').click();
			await expect(h.stage.getByTestId('col-cell').first()).toHaveText('Gamma!');
		});
	});

if (wanted('NumberInput'))
	test.describe('NumberInput: onchange and allowEmpty', () => {
		const rec = { onchange: '(rec) => (v) => rec("change", v)' };
		const input = (h: any) => h.stage.getByRole('spinbutton');

		test('onchange fires on commit (blur, Enter), not per keystroke or when unchanged', async ({ h }) => {
			await h.mount('NumberInput', { value: 5 }, { fns: rec, bind: ['value'] });
			const i = input(h);
			await i.focus();
			await i.pressSequentially('1');
			expect(await h.events('change')).toHaveLength(0);
			await i.press('Enter');
			expect((await h.events('change')).map((e: any) => e.args[0])).toEqual([51]);
			await i.press('Enter'); // unchanged
			expect(await h.events('change')).toHaveLength(1);
			await i.fill('7');
			await i.blur();
			expect((await h.events('change')).map((e: any) => e.args[0])).toEqual([51, 7]);
			await i.fill('abc'); // invalid: reverted, no event
			await i.blur();
			await expect(i).toHaveValue('7');
			expect(await h.events('change')).toHaveLength(2);
		});

		test('arrow keys and step buttons fire onchange', async ({ h }) => {
			await h.mount('NumberInput', { value: 5, min: 0, max: 10, step: 1 }, { fns: rec, bind: ['value'] });
			const i = input(h);
			await i.focus();
			await i.press('ArrowUp');
			await h.stage.getByRole('button', { name: 'Decrease' }).click();
			await h.stage.getByRole('button', { name: 'Decrease' }).click();
			expect((await h.events('change')).map((e: any) => e.args[0])).toEqual([6, 5, 4]);
		});

		test('clearing commits null by default', async ({ h }) => {
			await h.mount('NumberInput', { value: 5 }, { fns: rec, bind: ['value'] });
			const i = input(h);
			await i.fill('');
			await i.blur();
			expect(await h.val('value')).toBeNull();
			expect((await h.events('change')).map((e: any) => e.args[0])).toEqual([null]);
		});

		test('allowEmpty={false} commits min ?? 0 on clear', async ({ h }) => {
			await h.mount('NumberInput', { value: 5, min: 2 }, { props: { allowEmpty: false }, fns: rec, bind: ['value'] });
			const i = input(h);
			await i.fill('');
			await i.blur();
			expect(await h.val('value')).toBe(2);
			await expect(i).toHaveValue('2');
			await h.mount('NumberInput', { value: 5 }, { props: { allowEmpty: false }, fns: rec, bind: ['value'] });
			await input(h).fill('');
			await input(h).press('Enter');
			expect(await h.val('value')).toBe(0);
		});
	});
