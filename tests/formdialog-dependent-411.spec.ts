import { test, expect } from './fixtures';
import type { Harness } from './fixtures';
import { wanted } from './helpers';

// #411: FormDialog fields that depend on others. A combobox's `loadOptions` receives the form's current values, and `dependsOn` clears
// (or, with `dependencyChange: 'revalidate'`, re-validates) a field and drops its loaded options when a field it depends on changes.

const dlg = (h: Harness) => h.stage.getByRole('dialog', { name: 'Relationship' });
const pick = async (h: Harness, field: string, option: string) => {
	await dlg(h).getByRole('combobox', { name: field }).click();
	await h.page.getByRole('option', { name: option, exact: true }).click();
};
const other = (h: Harness) => dlg(h).getByRole('combobox', { name: 'Other entity *' });
const listed = (h: Harness) => h.page.getByRole('listbox').getByRole('option').allInnerTexts();
type Call = { query: string; relType?: string; direction?: string };
const calls = async (h: Harness) => (await h.events('loadOptions')).map((e) => e.args[0] as Call);

if (wanted('FormDialogDependent')) {
	test('loadOptions sees the other fields, and a change clears the choice and reloads (#411)', async ({ h }) => {
		await h.mount('FormDialogDependent', {});
		await pick(h, 'Relationship type *', 'Employs');
		await other(h).click();
		await expect.poll(() => listed(h)).toEqual(['Ada (person)', 'Grace (person)']);
		expect((await calls(h)).at(-1)).toEqual({ query: '', relType: 'employs', direction: 'out' });
		await h.page.getByRole('option', { name: 'Grace (person)' }).click();
		await expect(other(h)).toHaveValue('Grace (person)');

		// the direction flips what the far end may be: the stale choice goes, the next open asks with the new values
		await pick(h, 'Direction *', 'Incoming');
		await expect(other(h)).toHaveValue('');
		await other(h).click();
		await expect.poll(() => listed(h)).toEqual(['Acme (org)']);
		expect((await calls(h)).at(-1)).toEqual({ query: '', relType: 'employs', direction: 'in' });
		// typing passes the values too
		await other(h).fill('ac');
		await expect.poll(async () => (await calls(h)).at(-1)).toEqual({ query: 'ac', relType: 'employs', direction: 'in' });
		await h.page.getByRole('option', { name: 'Acme (org)' }).click();

		// a field that depends on relType only: its function default runs again with the new type
		await expect(dlg(h).getByLabel('Note')).toHaveValue('about employs');
		await pick(h, 'Relationship type *', 'Owns');
		await expect(dlg(h).getByLabel('Note')).toHaveValue('about owns');
		await expect(other(h)).toHaveValue('');
		expect(h.errors).toEqual([]);
	});

	test('the test id and ARIA of a restarted combobox are applied again (#411)', async ({ h }) => {
		await h.mount('FormDialogDependent', {});
		await dlg(h).getByRole('button', { name: 'Save' }).click();
		await expect(other(h)).toHaveAttribute('aria-invalid', 'true');
		await expect(other(h)).toHaveAttribute('data-testid', 'rel-field-other');
		await pick(h, 'Relationship type *', 'Member of');
		// cleared, error gone, and the new input carries the field's attributes
		await expect(other(h)).not.toHaveAttribute('aria-invalid');
		await expect(dlg(h).getByTestId('rel-field-other')).toBeVisible();
		await expect(other(h)).toHaveAttribute('aria-required', 'true');
		expect(await h.axe()).toEqual([]);
	});

	test("dependencyChange: 'revalidate' keeps the value and checks it again (#411)", async ({ h }) => {
		await h.mount('FormDialogDependent', {});
		const until = dlg(h).getByLabel('Until');
		const since = dlg(h).getByLabel('Since');
		await until.fill('2026-03-01');
		await until.press('Tab');
		await since.fill('2026-04-01');
		await since.press('Tab');
		const wrap = dlg(h).locator('[data-field="until"]');
		await expect(wrap).toContainText('Must be on or after the start');
		await expect(until).toHaveValue('2026-03-01');
		await since.fill('2026-02-01');
		await since.press('Tab');
		await expect(wrap).not.toContainText('Must be on or after the start');
		await expect(until).toHaveValue('2026-03-01');
	});

	test('inside rows the dependency is a sibling in the same row (#411)', async ({ h }) => {
		await h.mount('FormDialogDependent', {});
		const target0 = dlg(h).getByTestId('rel-field-links-0-target');
		await target0.fill('a@b.c');
		await dlg(h).getByRole('button', { name: 'Add link' }).click();
		const target1 = dlg(h).getByTestId('rel-field-links-1-target');
		await target1.fill('keep me');
		await dlg(h).locator('[data-row="0"]').getByRole('combobox', { name: 'Kind' }).click();
		await h.page.getByRole('option', { name: 'Mail' }).click();
		await expect(target0).toHaveValue('');
		await expect(target1).toHaveValue('keep me');
	});

	test('values from load clear nothing; an edit afterwards does (#411)', async ({ h }) => {
		await h.mount('FormDialogDependent', { mode: 'load' });
		await expect(dlg(h).getByLabel('Note')).toHaveValue('saved');
		await expect(other(h)).toHaveValue('p2');
		await other(h).click();
		await expect.poll(() => listed(h)).toEqual(['Ada (person)', 'Grace (person)', 'Acme (org)']);
		expect((await calls(h)).at(-1)).toEqual({ query: '', relType: 'owns', direction: 'in' });
		await h.page.keyboard.press('Escape');
		await pick(h, 'Direction *', 'Outgoing');
		await expect(other(h)).toHaveValue('');
		await expect(dlg(h).getByLabel('Note')).toHaveValue('saved');
	});

	test('the submitted values are the cleared ones (#411)', async ({ h }) => {
		await h.mount('FormDialogDependent', {});
		await pick(h, 'Relationship type *', 'Member of');
		await other(h).click();
		await h.page.getByRole('option', { name: 'Acme (org)' }).click();
		await dlg(h).getByRole('button', { name: 'Save' }).click();
		await expect(dlg(h)).toBeHidden();
		const [r] = await h.events('result');
		expect(r.args[0]).toMatchObject({ relType: 'member', direction: 'out', other: 'o1', note: 'about member' });
	});

	test('a slow revalidation started for an old value is dropped once the field is edited (#411)', async ({ h }) => {
		await h.mount('FormDialogDependent', { slow: 600 });
		const until = dlg(h).getByLabel('Until');
		const since = dlg(h).getByLabel('Since');
		const wrap = dlg(h).locator('[data-field="until"]');
		await until.fill('2026-03-01');
		await until.press('Tab');
		// the start moves past the end: a revalidation of "until" starts, and answers with an error 600 ms later
		await since.fill('2026-04-01');
		await since.press('Tab');
		await expect.poll(async () => (await h.events('validate')).length).toBe(1);
		// before it answers, the user fixes the end date: the answer about 2026-03-01 must not land on 2026-05-01
		await until.fill('2026-05-01');
		await until.press('Tab');
		await h.page.waitForTimeout(900);
		await expect(wrap).not.toContainText('Must be on or after the start');
		await expect(until).not.toHaveAttribute('aria-invalid');
		expect(h.errors).toEqual([]);
	});

	test('removing a row keeps a slow revalidation of a field outside the rows (#411)', async ({ h }) => {
		await h.mount('FormDialogDependent', { slow: 600 });
		const until = dlg(h).getByLabel('Until');
		const since = dlg(h).getByLabel('Since');
		const wrap = dlg(h).locator('[data-field="until"]');
		await dlg(h).getByRole('button', { name: 'Add link' }).click();
		await expect(dlg(h).getByTestId('rel-field-links-1-target')).toBeVisible();
		await until.fill('2026-03-01');
		await until.press('Tab');
		await since.fill('2026-04-01');
		await since.press('Tab');
		await expect.poll(async () => (await h.events('validate')).length).toBe(1);
		// a row is removed while the check of "until" is on its way: its answer still lands
		await dlg(h).getByTestId('rel-field-links-remove-1').click();
		await expect(dlg(h).getByTestId('rel-field-links-1-target')).toHaveCount(0);
		await expect(wrap).toContainText('Must be on or after the start', { timeout: 3000 });
		await expect(until).toHaveAttribute('aria-invalid', 'true');
		expect(h.errors).toEqual([]);
	});

	test('a dependsOn that names no field warns in development (#411)', async ({ h }) => {
		await h.mount('FormDialogDependent', { badDep: true });
		await expect(dlg(h).getByLabel('Extra')).toBeVisible();
		await expect.poll(() => h.warnings.filter((w) => w.includes('dependsOn "sinse"')).length).toBe(1);
		h.warnings.length = 0; // expected
	});
}
