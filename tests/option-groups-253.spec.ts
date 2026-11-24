import { test, expect } from './fixtures';
import type { Harness } from './fixtures';

// #253: grouped options in Select, Combobox and MultiSelect (one shared renderer for the latter two).
const groups = [
	{ value: 'none', label: 'No repository' },
	{ group: 'enzarb', options: [{ value: 'e/web', label: 'web' }, { value: 'e/api', label: 'api' }] },
	{ label: 'ruckc', options: [{ value: 'r/truss', label: 'truss' }, { value: 'r/site', label: 'site', disabled: true }] },
	{ group: 'locked', disabled: true, options: [{ value: 'l/one', label: 'one' }] },
	{ group: 'empty', options: [] }
];
const many = (n: number) => Array.from({ length: n }, (_, i) => ({ value: `v${i}`, label: `Item ${i}` }));
const bigGroups = [{ group: 'big', options: many(150) }];

for (const kind of ['Select', 'Combobox', 'MultiSelect'] as const) {
	test.describe(`${kind} groups`, () => {
		const open = async (h: Harness, extra: Record<string, unknown> = {}) => {
			await h.mount(kind, {}, { props: { options: groups, ...(kind === 'MultiSelect' ? { value: [] } : {}), ...extra } });
			await h.stage.getByRole('combobox').click();
		};
		const input = (h: Harness) => (kind === 'Select' ? h.page.getByRole('textbox', { name: 'Filter options' }) : h.stage.getByRole('combobox'));

		test('renders labelled groups, skips empty ones, and passes the audit', async ({ h }) => {
			await open(h);
			const list = h.page.getByRole('listbox');
			await expect(list.getByRole('group')).toHaveCount(3);
			await expect(list.getByRole('group', { name: 'enzarb' }).getByRole('option')).toHaveCount(2);
			await expect(list.getByRole('group', { name: 'ruckc' })).toBeVisible();
			await expect(list.getByRole('group', { name: 'empty' })).toHaveCount(0);
			await expect(list.getByRole('option')).toHaveCount(6);
			await expect(list.getByRole('option', { name: 'enzarb' })).toHaveCount(0); // the heading is not an option
			expect(await h.audit()).toEqual([]);
		});

		test('typing hides groups with no match and keeps the ones that match', async ({ h }) => {
			await open(h);
			await input(h).fill('tru');
			const list = h.page.getByRole('listbox');
			await expect(list.getByRole('group')).toHaveCount(1);
			await expect(list.getByRole('group', { name: 'ruckc' }).getByRole('option')).toHaveCount(1);
			await expect(list.getByRole('option', { name: 'No repository' })).toHaveCount(0);
			await input(h).fill('zzz');
			await expect(list.getByRole('group')).toHaveCount(0);
			await input(h).fill('');
			await expect(list.getByRole('group')).toHaveCount(3);
		});

		test('arrow keys move across options only and the active descendant follows the flat index', async ({ h }) => {
			await open(h);
			const list = h.page.getByRole('listbox');
			const active = () => list.locator('[role=option][data-active=true]');
			await expect(active()).toHaveText('No repository');
			await input(h).press('ArrowDown');
			await expect(active()).toHaveText('web');
			await input(h).press('ArrowDown');
			await input(h).press('ArrowDown');
			await expect(active()).toHaveText('truss'); // crossed the "ruckc" heading
			const id = await active().getAttribute('id');
			await expect(input(h)).toHaveAttribute('aria-activedescendant', id!);
			await input(h).press('ArrowUp');
			await input(h).press('ArrowUp');
			await input(h).press('ArrowUp');
			await expect(active()).toHaveText('No repository');
		});

		test('choosing an option sets the option value, not the group', async ({ h }) => {
			await open(h);
			await h.page.getByRole('option', { name: 'api', exact: true }).click();
			expect(await h.val('value')).toEqual(kind === 'MultiSelect' ? ['e/api'] : 'e/api');
			if (kind !== 'MultiSelect') {
				await open(h);
				await input(h).press('ArrowDown');
				await input(h).press('Enter');
				expect(await h.val('value')).toBe('e/web');
			}
		});

		test('group disabled and option disabled are honoured; the label alias names a group', async ({ h }) => {
			await open(h);
			const list = h.page.getByRole('listbox');
			await expect(list.getByRole('option', { name: 'one', exact: true })).toHaveAttribute('aria-disabled', 'true');
			await expect(list.getByRole('option', { name: 'site', exact: true })).toHaveAttribute('aria-disabled', 'true');
			await expect(list.getByRole('group', { name: 'ruckc' })).toBeVisible();
		});

		test('a grouped list longer than virtualizeAbove is rendered in full (not virtualized)', async ({ h }) => {
			await open(h, { options: bigGroups, virtualizeAbove: 20 });
			await expect(h.page.getByRole('listbox').getByRole('option')).toHaveCount(150);
			await expect(h.page.getByRole('listbox').getByRole('option').first()).not.toHaveAttribute('aria-setsize', /.+/);
		});

		test('a flat list over the threshold is still virtualized', async ({ h }) => {
			await open(h, { options: many(150), virtualizeAbove: 20 });
			expect(await h.page.getByRole('listbox').getByRole('option').count()).toBeLessThan(150);
			await expect(h.page.getByRole('listbox').getByRole('option').first()).toHaveAttribute('aria-setsize', '150');
		});
	});
}

test.describe('Combobox / MultiSelect groups: forms, create, async', () => {
	test('Combobox hidden input carries the option value', async ({ h }) => {
		await h.mount('Combobox', {}, { props: { options: groups, name: 'repo', value: 'r/truss' } });
		await expect(h.stage.locator('input[type=hidden][name=repo]')).toHaveValue('r/truss');
		await expect(h.stage.getByRole('combobox')).toHaveValue('truss');
	});

	test('MultiSelect hidden inputs, one per picked value, and a create row after the groups', async ({ h }) => {
		await h.mount('MultiSelect', {}, { props: { options: groups, name: 'repos', allowCreate: true, value: ['e/web', 'r/truss'] } });
		await expect(h.stage.locator('input[type=hidden][name=repos]')).toHaveCount(2);
		const input = h.stage.getByRole('combobox');
		await input.fill('web2');
		const opts = h.page.getByRole('listbox').getByRole('option');
		await expect(opts).toHaveCount(1);
		await expect(opts.first()).toContainText('Create');
		await input.press('Enter');
		expect(await h.val('value')).toEqual(['e/web', 'r/truss', 'web2']);
	});

	test('Combobox loadOptions can return groups', async ({ h }) => {
		await h.mount('Combobox', { async: true }, { fns: { loadOptions: `() => async (q) => [{ group: 'A', options: [{ value: 'a1', label: 'alpha ' + q }] }, { group: 'B', options: [{ value: 'b1', label: 'beta' }] }]` } });
		const input = h.stage.getByRole('combobox');
		await input.click();
		await expect(h.page.getByRole('group', { name: 'A' }).getByRole('option')).toHaveCount(1);
		await expect(h.page.getByRole('group')).toHaveCount(2);
		await h.page.getByRole('option', { name: 'beta' }).click();
		expect(await h.val('value')).toBe('b1');
		await expect(input).toHaveValue('beta');
	});
});

test.describe('Select groups: form value and naming', () => {
	const nullable = [{ value: null, label: 'None' }, ...groups];
	test('the hidden input is empty for no value or null, and carries the option value otherwise', async ({ h }) => {
		const hidden = h.stage.locator('input[type=hidden][name=repo]');
		await h.mount('Select', {}, { props: { options: nullable, name: 'repo', value: undefined } });
		await expect(hidden).toHaveValue('');
		await h.mount('Select', {}, { props: { options: nullable, name: 'repo', value: null } });
		await expect(hidden).toHaveValue('');
		await h.mount('Select', {}, { props: { options: nullable, name: 'repo', value: 'r/truss' } });
		await expect(hidden).toHaveValue('r/truss');
		await expect(h.stage.getByRole('combobox')).toContainText('truss');
	});

	test('a visible label names the grouped listbox unless an explicit name is set', async ({ h }) => {
		await h.mount('Select', { label: true }, { props: { options: groups, ariaLabel: undefined } });
		await h.stage.getByRole('combobox').click();
		await expect(h.page.getByRole('listbox', { name: 'Pick' })).toBeVisible();
		await expect(h.page.getByRole('group', { name: 'enzarb' })).toBeVisible();
		await h.mount('Select', { label: true }, { props: { options: groups, ariaLabel: 'Repo list' } });
		await h.stage.getByRole('combobox').click();
		await expect(h.page.getByRole('listbox', { name: 'Repo list' })).toBeVisible();
	});

	test('Escape closes the grouped list and returns focus to the trigger', async ({ h }) => {
		await h.mount('Select', {}, { props: { options: groups } });
		const trigger = h.stage.getByRole('combobox');
		await trigger.click();
		await h.page.getByRole('textbox', { name: 'Filter options' }).press('Escape');
		await expect(h.page.getByRole('listbox')).toHaveCount(0);
		await expect(trigger).toBeFocused();
	});
});
