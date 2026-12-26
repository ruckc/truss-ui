import { test, expect, type Harness } from './fixtures';

// #425: the form-level error of <FormDialog> carries `<testid>-error` under a `testid` prefix, and a textarea field takes `rows`
// (in the FormDialog, in dialogs.form() and in the Wizard).

const BASE = { mode: 'declarative', theme: 'light', density: 'default', description: false, required: false, hint: false, withCustom: true, size: 'md' };
const dlg = (h: Harness) => h.stage.getByRole('dialog', { name: 'Create token' });
const F = `() => [{ name: 'a', type: 'text', label: 'A' }, { name: 'note', type: 'textarea', label: 'Note', rows: 7 }, { name: 'plain', type: 'textarea', label: 'Plain' }]`;
const fail = `() => () => ({ error: 'Could not save' })`;

test.describe('FormDialog: the form-level error test id (#425)', () => {
	test('a testid prefix gives the form-level error <testid>-error', async ({ h }) => {
		await h.mount('FormDialog', BASE, { props: { testid: 'relationship' }, fns: { fields: F, onsubmit: fail } });
		const d = dlg(h);
		await expect(d.getByTestId('relationship-error')).toHaveCount(0);
		await d.getByRole('button', { name: 'Save' }).click();
		await expect(d.getByTestId('relationship-error')).toHaveText('Could not save');
		await expect(d.getByTestId('relationship-error')).toHaveAttribute('role', 'alert');
		expect(await h.axe()).toEqual([]);
	});

	test('without a prefix the error has no test id', async ({ h }) => {
		await h.mount('FormDialog', BASE, { fns: { fields: F, onsubmit: fail } });
		const d = dlg(h);
		await d.getByRole('button', { name: 'Save' }).click();
		await expect(d.getByRole('alert')).toHaveText('Could not save');
		await expect(d.getByRole('alert')).not.toHaveAttribute('data-testid');
	});
});

test.describe('textarea rows (#425)', () => {
	test('a FormDialog textarea field takes rows; without it the textarea keeps 3', async ({ h }) => {
		await h.mount('FormDialog', BASE, { fns: { fields: F } });
		const d = dlg(h);
		await expect(d.getByLabel('Note', { exact: true })).toHaveAttribute('rows', '7');
		await expect(d.getByLabel('Plain', { exact: true })).toHaveAttribute('rows', '3');
		const [tall, short] = await Promise.all([d.getByLabel('Note', { exact: true }), d.getByLabel('Plain', { exact: true })].map((l) => l.evaluate((el) => el.getBoundingClientRect().height)));
		expect(tall).toBeGreaterThan(short * 1.8);
		expect(await h.axe()).toEqual([]);
	});

	test('dialogs.form() passes rows too', async ({ h }) => {
		await h.mount('FormDialog', { ...BASE, mode: 'imperative' }, { fns: { fields: F } });
		await expect(dlg(h).getByLabel('Note', { exact: true })).toHaveAttribute('rows', '7');
	});

	test('a Wizard textarea field takes rows', async ({ h }) => {
		await h.mount('Wizard', { orientation: 'horizontal', cancel: false, initial: false }, {
			fns: { fields: `() => [{ name: 'note', type: 'textarea', label: 'Note', rows: 6 }, { name: 'plain', type: 'textarea', label: 'Plain' }]` },
			props: { steps: [{ title: 'Only', fields: ['note', 'plain'] }] }
		});
		await expect(h.stage.getByTestId('wizard-field-note')).toHaveAttribute('rows', '6');
		await expect(h.stage.getByTestId('wizard-field-plain')).toHaveAttribute('rows', '3');
		expect(await h.axe()).toEqual([]);
	});
});
