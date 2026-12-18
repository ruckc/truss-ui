import { test, expect } from './fixtures';

/** #389 ChatSessions `ondelete`: a menu entry that asks first, and focus that stays in the list when the row goes. */
test.describe('ChatSessions · delete (#389)', () => {
	const list = (h: any) => h.stage.getByTestId('sessions');
	const row = (h: any, title: string) => list(h).locator('li', { hasText: title });
	const mount = (h: any, combo: Record<string, unknown> = {}) => h.mount('ChatSessions', { archived: true, empty: false, titleRow: false, deletable: true, ...combo });
	const dialog = (h: any) => h.page.getByRole('alertdialog', { name: 'Delete conversation?' });
	const ask = async (h: any, title: string) => {
		await row(h, title).getByRole('button', { name: `Actions, ${title}` }).click();
		await h.page.getByRole('menuitem', { name: 'Delete' }).click();
		await expect(dialog(h)).toBeVisible();
	};
	const confirm = (h: any) => dialog(h).getByRole('button', { name: 'Delete' }).click();

	test('no entry without ondelete', async ({ h }) => {
		await mount(h, { deletable: false });
		await row(h, 'Plan the release').getByRole('button', { name: 'Actions, Plan the release' }).click();
		await expect(h.page.getByRole('menuitem', { name: 'Archive', exact: true })).toBeVisible();
		await expect(h.page.getByRole('menuitem', { name: 'Delete' })).toHaveCount(0);
		await expect(h.page.locator('dialog')).toHaveCount(0);
	});

	test('asks with the title; Cancel and Escape keep the conversation and return focus to the row', async ({ h }) => {
		await mount(h);
		await ask(h, 'Plan the release');
		await expect(dialog(h)).toContainText('“Plan the release” will be deleted.');
		// the safe answer has focus
		await expect(dialog(h).getByRole('button', { name: 'Cancel' })).toBeFocused();
		expect(await h.axe()).toEqual([]);
		await dialog(h).getByRole('button', { name: 'Cancel' }).click();
		await expect(dialog(h)).toHaveCount(0);
		const actions = row(h, 'Plan the release').getByRole('button', { name: 'Actions, Plan the release' });
		await expect(actions).toBeFocused();
		await ask(h, 'Plan the release');
		await h.page.keyboard.press('Escape');
		await expect(dialog(h)).toHaveCount(0);
		await expect(actions).toBeFocused();
		expect(await h.events('delete')).toHaveLength(0);
		await expect(list(h).locator('li')).toHaveCount(2);
	});

	test('confirming calls ondelete once; focus goes to the next row, then the previous one, then the heading', async ({ h }) => {
		await mount(h);
		await list(h).getByRole('switch', { name: 'Show archived' }).check();
		await ask(h, 'Plan the release');
		await confirm(h);
		await expect(row(h, 'Plan the release')).toHaveCount(0);
		expect((await h.events('delete')).map((e: any) => e.args)).toEqual([['b']]);
		expect(await h.events('select')).toHaveLength(0);
		await expect(row(h, 'Old experiment').locator('.pick')).toBeFocused();
		await ask(h, 'Old experiment');
		await confirm(h);
		await expect(row(h, 'Fix the login bug').locator('.pick')).toBeFocused();
		await ask(h, 'Fix the login bug');
		await confirm(h);
		await expect(list(h).getByText('No conversations')).toBeVisible();
		await expect(list(h).getByRole('heading', { name: 'Conversations' })).toBeFocused();
	});

	test('a row removed later (the server answered) hands its focus on too, unless focus has moved elsewhere', async ({ h }) => {
		await mount(h, { deleteDelay: 400 });
		await ask(h, 'Fix the login bug');
		await confirm(h);
		await expect(row(h, 'Fix the login bug').getByRole('button', { name: 'Actions, Fix the login bug' })).toBeFocused();
		await expect(row(h, 'Fix the login bug')).toHaveCount(0);
		await expect(row(h, 'Plan the release').locator('.pick')).toBeFocused();

		await mount(h, { deleteDelay: 400 });
		await ask(h, 'Fix the login bug');
		await confirm(h);
		await h.stage.getByTestId('start').focus();
		await expect(row(h, 'Fix the login bug')).toHaveCount(0);
		await expect(h.stage.getByTestId('start')).toBeFocused();
	});

	test('archiving a row away keeps focus in the list', async ({ h }) => {
		await mount(h);
		await row(h, 'Fix the login bug').getByRole('button', { name: 'Actions, Fix the login bug' }).click();
		await h.page.getByRole('menuitem', { name: 'Archive', exact: true }).click();
		await expect(row(h, 'Fix the login bug')).toHaveCount(0);
		await expect(row(h, 'Plan the release').locator('.pick')).toBeFocused();
	});

	test('a promise keeps the row busy and its Delete disabled; a second press cannot delete twice', async ({ h }) => {
		// the delete stays in flight until the test finishes it: with a fixed delay a slow runner reached the menu after the row was gone
		await mount(h, { deleteAs: 'held' });
		await ask(h, 'Plan the release');
		await dialog(h).getByRole('button', { name: 'Delete' }).evaluate((b: HTMLElement) => { b.click(); b.click(); });
		await expect(dialog(h)).toHaveCount(0);
		await expect(row(h, 'Plan the release')).toHaveAttribute('aria-busy', 'true');
		await expect(row(h, 'Fix the login bug')).not.toHaveAttribute('aria-busy', /./);
		await expect(list(h).getByRole('status')).toHaveText('Deleting “Plan the release”…');
		await row(h, 'Plan the release').getByRole('button', { name: 'Actions, Plan the release' }).click();
		await expect(h.page.getByRole('menuitem', { name: 'Delete' })).toBeDisabled();
		await h.page.keyboard.press('Escape');
		await expect(row(h, 'Plan the release')).toHaveAttribute('aria-busy', 'true');
		await h.page.evaluate(() => { const w = window as unknown as { __finishDelete?: () => void }; w.__finishDelete!(); delete w.__finishDelete; });
		await expect(row(h, 'Plan the release')).toHaveCount(0);
		await expect(list(h).getByRole('status')).toHaveText('');
		await expect(row(h, 'Fix the login bug').locator('.pick')).toBeFocused();
		expect(await h.events('delete')).toHaveLength(1);
	});

	for (const deleteAs of ['reject', 'throw'])
		test(`a failed delete (${deleteAs}) is announced, not thrown, and can be tried again`, async ({ h }) => {
			const errors: string[] = [];
			h.page.on('pageerror', (e: Error) => errors.push(String(e)));
			await mount(h, { deleteAs, deleteDelay: 100 });
			for (let n = 1; n < 3; n++) {
				await ask(h, 'Plan the release');
				await confirm(h);
				await expect(list(h).getByRole('status')).toHaveText('“Plan the release” was not deleted');
				await expect(row(h, 'Plan the release')).not.toHaveAttribute('aria-busy', /./);
				await expect(row(h, 'Plan the release').getByRole('button', { name: 'Actions, Plan the release' })).toBeFocused();
				expect(await h.events('delete')).toHaveLength(n);
			}
			expect(errors).toEqual([]);
			// a throw is a mistake in the app's code: it is in the console
			expect(h.errors).toHaveLength(deleteAs === 'throw' ? 2 : 0);
			h.errors.length = 0;
		});

	test('a delete that finishes does not wipe the failure of another', async ({ h }) => {
		await mount(h, { deleteAs: 'mixed', deleteDelay: 3000 });
		await ask(h, 'Fix the login bug');
		await confirm(h);
		await expect(row(h, 'Fix the login bug')).toHaveAttribute('aria-busy', 'true');
		await ask(h, 'Plan the release');
		await confirm(h);
		await expect(list(h).getByRole('status')).toHaveText('“Plan the release” was not deleted');
		await expect(row(h, 'Fix the login bug')).toHaveCount(0);
		await expect(list(h).getByRole('status')).toHaveText('“Plan the release” was not deleted');
	});

	test('a conversation that goes away while its dialog is open closes the dialog and hands focus on', async ({ h }) => {
		await mount(h);
		await ask(h, 'Plan the release');
		await h.stage.getByTestId('gone').evaluate((b: HTMLElement) => b.click());
		await expect(dialog(h)).toHaveCount(0);
		await expect(row(h, 'Fix the login bug').locator('.pick')).toBeFocused();
		expect(await h.events('delete')).toHaveLength(0);
		// another one's dialog stays
		await mount(h);
		await ask(h, 'Fix the login bug');
		await h.stage.getByTestId('gone').evaluate((b: HTMLElement) => b.click());
		await expect(row(h, 'Plan the release')).toHaveCount(0);
		await expect(dialog(h)).toBeVisible();
	});

	test('French texts', async ({ h }) => {
		await mount(h, { labels: true });
		await row(h, 'Plan the release').getByRole('button', { name: 'Actions, Plan the release' }).click();
		await h.page.getByRole('menuitem', { name: 'Supprimer' }).click();
		const d = h.page.getByRole('alertdialog', { name: 'Supprimer la conversation ?' });
		await expect(d).toContainText('« Plan the release » sera supprimée.');
		await expect(d.getByRole('button', { name: 'Annuler' })).toBeVisible();
	});
});
