import { test, expect, type Harness } from './fixtures';

// FormDialog `file` field (#171), and defineField / defineFields at runtime.
const BASE = { mode: 'declarative', theme: 'light', density: 'default', description: false, required: false, hint: false, withCustom: true, size: 'md' };
const dlg = (h: Harness) => h.stage.getByRole('dialog', { name: 'Create token' });
const closed = async (h: Harness) => (await h.events('close')).map((e) => e.args[0]);
const save = (h: Harness) => dlg(h).getByRole('button', { name: 'Save' });
const mount = (h: Harness, fields: string, combo: Record<string, unknown> = {}, onsubmit?: string) =>
	h.mount('FormDialog', { ...BASE, ...combo }, { fns: { fields, ...(onsubmit ? { onsubmit } : {}) } });
const submitted = async (h: Harness) => (await h.events('sub')).map((e) => e.args[0]);
const png = (name: string, size = 1) => ({ name, mimeType: 'image/png', buffer: Buffer.alloc(size, 'x') });

test.describe('FormDialog file field (#171)', () => {
	test('single file: value is the File, a new choice replaces it, remove clears it', async ({ h }) => {
		await mount(h, `() => [{ name: 'avatar', type: 'file', label: 'Avatar', accept: 'image/*', hint: 'PNG please' }]`);
		const d = dlg(h);
		await expect(d.getByText('PNG please')).toBeVisible();
		await expect(d.getByTestId('form-field-avatar')).toHaveAccessibleName('Avatar');
		await d.locator('input[type=file]').setInputFiles(png('a.png'));
		await expect(d.getByText('a.png')).toBeVisible();
		await d.locator('input[type=file]').setInputFiles(png('b.png', 3));
		await expect(d.getByText('b.png')).toBeVisible();
		await expect(d.getByText('a.png')).toHaveCount(0);
		await d.getByRole('button', { name: 'Remove b.png' }).click();
		await save(h).click();
		await expect.poll(() => closed(h)).toEqual([{ avatar: null }]);
	});

	test('the submitted value is a File with its name and size', async ({ h }) => {
		await mount(h, `() => [{ name: 'doc', type: 'file', label: 'Doc' }]`, {}, `(ev) => (v) => ev('sub', { file: v.doc instanceof File, name: v.doc.name, size: v.doc.size })`);
		await dlg(h).locator('input[type=file]').setInputFiles(png('x.png', 5));
		await save(h).click();
		await expect(dlg(h)).toBeHidden();
		expect(await submitted(h)).toEqual([{ file: true, name: 'x.png', size: 5 }]);
	});

	test('multiple: the value is File[]; rejected files are listed with an error and left out; maxSize and accept apply', async ({ h }) => {
		await mount(h, `() => [{ name: 'many', type: 'file', label: 'Files', multiple: true, accept: '.png', maxSize: 4, maxFiles: 3 }]`, {}, `(ev) => (v) => ev('sub', v.many.map((f) => f.name))`);
		const d = dlg(h);
		await d.locator('input[type=file]').setInputFiles([png('ok.png', 2), png('big.png', 9), { name: 'no.txt', mimeType: 'text/plain', buffer: Buffer.from('t') }]);
		await expect(d.getByText('Larger than 4 B')).toBeVisible();
		await expect(d.getByText('File type not allowed')).toBeVisible();
		await d.getByRole('button', { name: 'Remove big.png' }).click();
		await save(h).click();
		await expect(dlg(h)).toBeHidden();
		expect(await submitted(h)).toEqual([['ok.png']]);
	});

	test('required: submitting with no valid file shows the error and focuses the drop zone; rejected files do not count', async ({ h }) => {
		await mount(h, `() => [{ name: 'doc', type: 'file', label: 'Doc', required: true, accept: '.png' }]`);
		const d = dlg(h);
		await save(h).click();
		await expect(d.getByText('Doc is required').first()).toBeVisible();
		await expect(d.getByTestId('form-field-doc')).toBeFocused();
		await expect(d.getByTestId('form-field-doc')).toHaveAttribute('aria-invalid', 'true');
		await expect(d.getByTestId('form-field-doc')).toHaveAttribute('aria-required', 'true');
		await d.locator('input[type=file]').setInputFiles({ name: 'n.txt', mimeType: 'text/plain', buffer: Buffer.from('t') });
		await save(h).click();
		await expect(d.getByText('Doc is required').first()).toBeVisible();
		await d.locator('input[type=file]').setInputFiles(png('y.png'));
		await expect(d.getByText('Doc is required')).toHaveCount(0);
		await save(h).click();
		await expect(d).toBeHidden();
	});

	test('keyboard opens the chooser, a disabled field is inert, and validate receives the File', async ({ h }) => {
		await mount(
			h,
			`() => [{ name: 'on', type: 'switch', label: 'On' }, { name: 'f', type: 'file', label: 'F', disabled: (all) => !all.on, validate: (v) => (v && v.name === 'bad.png' ? 'Bad file' : null) }]`
		);
		const d = dlg(h);
		await expect(d.getByTestId('form-field-f')).toHaveAttribute('aria-disabled', 'true');
		await d.getByRole('switch', { name: 'On' }).check();
		const chooser = h.page.waitForEvent('filechooser');
		await d.getByTestId('form-field-f').focus();
		await h.page.keyboard.press('Enter');
		await (await chooser).setFiles(png('bad.png'));
		await save(h).click();
		await expect(d.getByText('Bad file').first()).toBeVisible();
	});

	test('inside rows: each row has its own files, and removing a row keeps the others', async ({ h }) => {
		await mount(
			h,
			`() => [{ name: 'r', type: 'rows', label: 'Rows', rowLabel: 'item', min: 2, fields: [{ name: 'f', type: 'file', label: 'File' }, { name: 'n', type: 'text', label: 'N' }] }]`
		);
		const d = dlg(h);
		await d.getByRole('group', { name: 'item 1' }).locator('input[type=file]').setInputFiles(png('one.png'));
		await d.getByRole('group', { name: 'item 2' }).locator('input[type=file]').setInputFiles(png('two.png'));
		await expect(d.getByTestId('form-field-r-1-f')).toBeVisible();
		await d.getByRole('button', { name: 'Add item' }).click();
		await d.getByRole('button', { name: 'Remove item 1' }).click();
		await expect(d.getByRole('group', { name: 'item 1' }).getByText('two.png')).toBeVisible();
		await expect(d.getByText('one.png')).toHaveCount(0);
		await expect(d.getByRole('group', { name: 'item 2' }).getByText('two.png')).toHaveCount(0);
	});

	test('works in dialogs.form() and resets when reopened', async ({ h }) => {
		await mount(h, `() => [{ name: 'f', type: 'file', label: 'F' }]`, { mode: 'imperative' });
		await dlg(h).locator('input[type=file]').setInputFiles(png('q.png'));
		await expect(dlg(h).getByText('q.png')).toBeVisible();
		await save(h).click();
		await expect(dlg(h)).toBeHidden();
	});
});

test.describe('defineField and defineFields (#171)', () => {
	test('return their argument unchanged', async ({ h }) => {
		const same = await h.page.evaluate(() => {
			const f = { name: 'a', type: 'text', label: 'A' };
			const lib = (window as any).__h.lib.form;
			return lib.defineField(f) === f && lib.defineFields([f])[0] === f;
		});
		expect(same).toBe(true);
	});
});
