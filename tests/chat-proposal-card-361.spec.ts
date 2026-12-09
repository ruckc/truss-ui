import { test, expect, type Harness } from './fixtures';
import { FR } from '../src/harness/french';

// #361: ProposalCard, an agent-proposed action (a comment to post) that the user posts, edits or discards.
const full = { title: true, busy: false, editable: true, discard: true, actions: false, host: 'none', labels: false };
const card = (h: Harness, name = 'Proposed comment') => h.stage.getByRole('article', { name });
const btn = (h: Harness, name: string) => h.stage.getByRole('button', { name, exact: true });
const editor = (h: Harness) => h.stage.getByRole('textbox', { name: 'Edit the proposal' });
const body = (h: Harness) => h.stage.locator('.pc .body');
const args = async (h: Harness, name: string) => (await h.events(name)).map((e) => e.args);
const call = (h: Harness, m: string) => h.page.evaluate((x) => (window as any).__h.call(x), m);
/** Activates a button twice in the same task, as a fast double activation does before any re-render. */
const twice = (h: Harness, name: string) => btn(h, name).evaluate((b: HTMLElement) => { b.click(); b.click(); });
const status = (h: Harness) => h.stage.locator('.pc > [role=status]');
const TEXT = /^Reply to the reporter:\n\nThe export \*\*times out\*\*/;

test.describe('ProposalCard · #361', () => {
	test('is an article named by its title, renders Markdown, posts once and then shows "Posted"', async ({ h }) => {
		await h.mount('ProposalCard', full);
		const c = card(h);
		await expect(c).toHaveCount(1);
		await expect(c.locator('strong.title')).toHaveText('Proposed comment');
		await expect(body(h).locator('strong')).toHaveText('times out');
		await expect(c).not.toHaveAttribute('aria-busy');
		await expect(c).not.toHaveAttribute('data-busy');
		expect(await h.audit()).toEqual([]);
		expect(await h.axe()).toEqual([]);
		await btn(h, 'Post').click();
		const posted = await args(h, 'post');
		expect(posted).toHaveLength(1);
		expect(posted[0][0]).toMatch(TEXT);
		await expect(c.locator('.posted')).toHaveText('Posted');
		await expect(c.locator('.posted')).toBeFocused();
		await expect(c.getByRole('button', { name: /^(Post|Edit|Discard)$/ })).toHaveCount(0);
		await expect(status(h)).toHaveText('Posted');
		expect(await h.val('posted')).toBe(true);
		expect(await h.axe()).toEqual([]);
		// the consumer offers the actions again
		await h.set('posted', false);
		await expect(btn(h, 'Post')).toBeEnabled();
		await btn(h, 'Discard').click();
		expect(await args(h, 'discard')).toEqual([[]]);
	});

	test('without a title it is named "Proposed action"; a consumer aria-label wins; no Edit or Discard without them', async ({ h }) => {
		await h.mount('ProposalCard', { ...full, title: false, discard: false, editable: false });
		await expect(card(h, 'Proposed action')).toHaveCount(1);
		await expect(h.stage.locator('strong.title')).toHaveCount(0);
		for (const name of ['Edit', 'Discard']) await expect(btn(h, name)).toHaveCount(0);
		await h.mount('ProposalCard', { ...full, named: true });
		await expect(card(h, 'Reply suggestion')).toHaveCount(1);
		await expect(card(h, 'Reply suggestion')).not.toHaveAttribute('aria-labelledby');
		await h.mount('ProposalCard', { ...full, title: false, named: true });
		await expect(card(h, 'Reply suggestion')).toHaveCount(1);
	});

	test('double submit: a synchronous onpost posts once', async ({ h }) => {
		await h.mount('ProposalCard', full);
		await twice(h, 'Post');
		expect(await args(h, 'post')).toHaveLength(1);
		await h.set('posted', false);
		await btn(h, 'Post').dblclick();
		expect(await args(h, 'post')).toHaveLength(2);
	});

	test('a promise keeps the card busy and focus on Post; two activations post once; the resolve marks it posted', async ({ h }) => {
		await h.mount('ProposalCard', { ...full, async: true, actions: true });
		const c = card(h);
		await btn(h, 'Post').focus();
		await h.page.keyboard.press('Enter');
		await twice(h, 'Post');
		await h.page.keyboard.press('Enter');
		expect(await args(h, 'post')).toHaveLength(1);
		await expect(c).toHaveAttribute('data-busy', 'true');
		await expect(c).not.toHaveAttribute('aria-busy');
		const post = btn(h, 'Post');
		await expect(post).toBeFocused();
		await expect(post).toHaveAttribute('aria-disabled', 'true');
		await expect(post).toHaveAttribute('aria-busy', 'true');
		await expect(post.locator('.spinner')).toBeVisible();
		for (const name of ['Edit', 'Discard', 'Copy']) {
			await expect(btn(h, name)).toHaveAttribute('aria-disabled', 'true');
			await expect(btn(h, name)).not.toHaveAttribute('disabled');
		}
		await h.page.keyboard.press('Tab');
		await expect(btn(h, 'Edit')).toBeFocused();
		await h.page.keyboard.press('Enter');
		await expect(editor(h)).toHaveCount(0);
		await btn(h, 'Post').focus();
		await expect(status(h)).toHaveText('Posting…');
		const lastArgs = async () => (await args(h, 'extra')).at(-1)?.[0];
		expect(await h.axe()).toEqual([]);
		await call(h, 'resolve');
		await expect(c).not.toHaveAttribute('data-busy');
		await expect(c.locator('.posted')).toBeFocused();
		await expect(status(h)).toHaveText('Posted');
		await btn(h, 'Copy').click();
		expect(await lastArgs()).toMatchObject({ busy: false, editing: false, posted: true });
		expect(h.errors).toEqual([]);
	});

	test('a rejection clears busy, is announced and does not escape as an unhandled rejection; `error` shows as an alert', async ({ h }) => {
		await h.mount('ProposalCard', { ...full, async: true });
		await h.page.evaluate(() => { (window as any).__unhandled = 0; addEventListener('unhandledrejection', () => (window as any).__unhandled++); });
		await btn(h, 'Post').click();
		await expect(card(h)).toHaveAttribute('data-busy', 'true');
		await call(h, 'reject');
		await expect(card(h)).not.toHaveAttribute('data-busy');
		await expect(btn(h, 'Post')).toBeFocused();
		await expect(btn(h, 'Post')).not.toHaveAttribute('aria-disabled');
		await expect(status(h)).toHaveText('Posting failed');
		await h.settle(100);
		expect(await h.page.evaluate(() => (window as any).__unhandled)).toBe(0);
		expect(h.errors).toEqual([]);
		expect(await h.val('posted')).toBe(false);
		await h.set('error', 'The server said no');
		await expect(card(h).getByRole('alert')).toHaveText('The server said no');
		expect(await h.axe()).toEqual([]);
		// a retry posts again
		await btn(h, 'Post').click();
		expect(await args(h, 'post')).toHaveLength(2);
	});

	test('Edit opens a prefilled, focused editor; Save keeps a changed edit, calls onsave and returns focus', async ({ h }) => {
		await h.mount('ProposalCard', full);
		await btn(h, 'Edit').click();
		await expect(editor(h)).toBeFocused();
		await expect(editor(h)).toHaveValue(TEXT);
		expect(await h.val('editing')).toBe(true);
		await expect(btn(h, 'Post')).toHaveCount(0);
		expect(await h.axe()).toEqual([]);
		// unchanged: no onsave
		await btn(h, 'Save').click();
		await expect(btn(h, 'Edit')).toBeFocused();
		expect(await args(h, 'save')).toEqual([]);
		await btn(h, 'Edit').click();
		await editor(h).fill('   ');
		await expect(btn(h, 'Save')).toHaveAttribute('aria-disabled', 'true');
		await editor(h).press('Control+Enter');
		await expect(editor(h)).toBeVisible();
		await editor(h).fill('Thanks, **fixed** in v2.');
		expect(await h.val('draft')).toBe('Thanks, **fixed** in v2.');
		await btn(h, 'Save').click();
		await expect(btn(h, 'Edit')).toBeFocused();
		await expect(editor(h)).toHaveCount(0);
		await expect(body(h).locator('strong')).toHaveText('fixed');
		expect(await args(h, 'save')).toEqual([['Thanks, **fixed** in v2.']]);
		await btn(h, 'Post').click();
		expect(await args(h, 'post')).toEqual([['Thanks, **fixed** in v2.']]);
	});

	test('Cancel drops the edit and returns focus to Edit; without onsave Save still keeps it', async ({ h }) => {
		await h.mount('ProposalCard', { ...full, save: false });
		await btn(h, 'Edit').click();
		await editor(h).fill('Something else');
		await btn(h, 'Cancel').click();
		await expect(btn(h, 'Edit')).toBeFocused();
		await expect(body(h)).toContainText('Reply to the reporter:');
		await expect(body(h)).not.toContainText('Something else');
		await btn(h, 'Edit').click();
		await editor(h).fill('Kept');
		await btn(h, 'Save').click();
		await expect(body(h)).toHaveText('Kept');
		// a second edit that is cancelled goes back to the saved draft
		await btn(h, 'Edit').click();
		await editor(h).fill('Dropped');
		await btn(h, 'Cancel').click();
		await expect(body(h)).toHaveText('Kept');
	});

	test('keyboard: Escape cancels, Ctrl+Enter and Cmd+Enter save, plain Enter adds a line, IME composition is left alone', async ({ h }) => {
		await h.mount('ProposalCard', full);
		await btn(h, 'Edit').focus();
		await h.page.keyboard.press('Enter');
		await expect(editor(h)).toBeFocused();
		await h.page.keyboard.press('Control+a');
		await h.page.keyboard.type('One');
		await h.page.keyboard.press('Escape');
		await expect(btn(h, 'Edit')).toBeFocused();
		await expect(body(h)).toContainText('Reply to the reporter:');

		await h.page.keyboard.press('Enter');
		await h.page.keyboard.press('Control+a');
		await h.page.keyboard.type('Two');
		await h.page.keyboard.press('Enter');
		await h.page.keyboard.type('lines');
		await expect(editor(h)).toHaveValue('Two\nlines');
		await editor(h).evaluate((el) => el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', isComposing: true, bubbles: true })));
		await expect(editor(h)).toBeFocused();
		await h.page.keyboard.press('Control+Enter');
		await expect(btn(h, 'Edit')).toBeFocused();
		await expect(body(h)).toHaveText(/^Two\s*lines$/);

		await h.page.keyboard.press('Enter');
		await h.page.keyboard.press('Control+a');
		await h.page.keyboard.type('Three');
		await h.page.keyboard.press('Meta+Enter');
		await expect(btn(h, 'Edit')).toBeFocused();
		await expect(body(h)).toHaveText('Three');
	});

	test('while busy the editor is read-only, Escape and Ctrl+Enter are used up but do nothing', async ({ h }) => {
		await h.mount('ProposalCard', { ...full, busy: true });
		await expect(card(h)).toHaveAttribute('data-busy', 'true');
		for (const name of ['Post', 'Edit', 'Discard']) await expect(btn(h, name)).toHaveAttribute('aria-disabled', 'true');
		await h.set('busy', false);
		await btn(h, 'Edit').click();
		await h.set('busy', true);
		await expect(editor(h)).toHaveAttribute('readonly', '');
		for (const name of ['Save', 'Cancel']) await expect(btn(h, name)).toHaveAttribute('aria-disabled', 'true');
		const prevented = await editor(h).evaluate((el) => ['Escape', 'Enter'].map((key) => { const e = new KeyboardEvent('keydown', { key, ctrlKey: key === 'Enter', bubbles: true, cancelable: true }); el.dispatchEvent(e); return e.defaultPrevented; }));
		expect(prevented).toEqual([true, true]);
		await expect(editor(h)).toBeVisible();
		await h.set('busy', false);
		await editor(h).press('Escape');
		await expect(editor(h)).toHaveCount(0);
	});

	test('Escape in the editor closes the editor, not a surrounding Dialog', async ({ h }) => {
		await h.mount('ProposalCard', { ...full, host: 'dialog' });
		const dialog = h.page.getByRole('dialog', { name: 'Review' });
		await expect(dialog).toBeVisible();
		await dialog.getByRole('button', { name: 'Edit', exact: true }).click();
		await dialog.getByRole('textbox', { name: 'Edit the proposal' }).press('Escape');
		await expect(dialog.getByRole('textbox')).toHaveCount(0);
		await expect(dialog).toBeVisible();
		expect(await args(h, 'dialogclose')).toEqual([]);
		// Escape outside the editor still closes the dialog
		await h.page.keyboard.press('Escape');
		await expect(dialog).toBeHidden();
	});

	test('a new text replaces the draft and leaves the posted state; during an edit Cancel shows it and Save wins', async ({ h }) => {
		await h.mount('ProposalCard', full);
		await h.set('text', 'Revised by the agent');
		await expect(body(h)).toHaveText('Revised by the agent');
		await btn(h, 'Edit').click();
		await h.set('text', 'Revised again');
		await expect(editor(h)).toHaveValue('Revised by the agent');
		await btn(h, 'Cancel').click();
		await expect(body(h)).toHaveText('Revised again');
		await btn(h, 'Edit').click();
		await editor(h).fill('Mine');
		await h.set('text', 'Third version');
		await btn(h, 'Save').click();
		await expect(body(h)).toHaveText('Mine');
		await btn(h, 'Post').click();
		await expect(btn(h, 'Post')).toHaveCount(0);
		await h.set('text', 'Fourth version');
		await expect(body(h)).toHaveText('Fourth version');
		await expect(btn(h, 'Post')).toBeEnabled();
		expect(await h.val('posted')).toBe(false);
	});

	test('a bound draft and editing restore an edit in progress', async ({ h }) => {
		await h.mount('ProposalCard', full, { props: {} });
		await h.set('draft', 'Work in progress');
		await h.set('editing', true);
		await expect(editor(h)).toHaveValue('Work in progress');
		await btn(h, 'Cancel').click();
		await expect(body(h)).toContainText('Reply to the reporter:');
		expect(await h.val('draft')).toBeUndefined();
	});

	test('inside a CommentThread it is a list item and passes axe', async ({ h }) => {
		await h.mount('ProposalCard', { ...full, host: 'comments' });
		const list = h.stage.getByRole('region', { name: 'Issue 42' }).getByRole('list');
		await expect(list.locator('> li')).toHaveCount(2);
		await expect(list.locator('> li > article[data-tr-proposal-card]')).toHaveCount(1);
		expect(await h.axe()).toEqual([]);
	});

	test('inside a ChatThread: the thread code snippet, announcements through the thread, focus to the log when removed', async ({ h }) => {
		await h.mount('ProposalCard', { ...full, host: 'thread', actions: true });
		await expect(h.stage.getByTestId('thread-code')).toHaveText('npm run export');
		await expect(status(h)).toHaveCount(0);
		await btn(h, 'Copy').click();
		expect((await args(h, 'extra'))[0][0]).toMatchObject({ busy: false, editing: false, posted: false });
		expect(((await args(h, 'extra'))[0][0] as { text: string }).text).toMatch(TEXT);
		await btn(h, 'Post').click();
		await expect(h.stage.locator('.thread > [role=status]')).toHaveText('Posted');
		await expect(h.stage.locator('.posted')).toBeFocused();
		expect(await h.axe()).toEqual([]);
		await call(h, 'remove');
		await expect(h.stage.getByRole('log')).toBeFocused();
		// removed without focus: the log is left alone
		await h.mount('ProposalCard', { ...full, host: 'thread' });
		await call(h, 'remove');
		await h.settle(50);
		await expect(h.stage.getByRole('log')).not.toBeFocused();
	});

	test('the README wiring: a rejection shows the error and is not "Posted"; a retry clears it; success removes the card', async ({ h }) => {
		await h.mount('ProposalCard', { ...full, readme: true });
		await btn(h, 'Post').click();
		await call(h, 'reject');
		await expect(card(h).getByRole('alert')).toHaveText('The server said no');
		await expect(card(h).locator('.posted')).toHaveCount(0);
		expect(await h.val('posted')).toBe(false);
		await expect(btn(h, 'Post')).toBeFocused();
		await expect(status(h)).toHaveText('Posting failed');
		expect(h.errors).toEqual([]);
		await btn(h, 'Post').click();
		await expect(card(h).getByRole('alert')).toHaveCount(0);
		await call(h, 'resolve');
		await expect(card(h)).toHaveCount(0);
		expect(await args(h, 'removed')).toHaveLength(1);
		expect(await args(h, 'post')).toHaveLength(2);
	});

	test('an unchanged Save restores the draft: the agent text still flows, and an old text never comes back through onsave', async ({ h }) => {
		await h.mount('ProposalCard', full);
		await btn(h, 'Edit').click();
		await btn(h, 'Save').click();
		expect(await h.val('draft')).toBeUndefined();
		await h.set('text', 'Version 2');
		await expect(body(h)).toHaveText('Version 2');
		await btn(h, 'Edit').click();
		await btn(h, 'Save').click();
		await btn(h, 'Post').click();
		expect(await args(h, 'post')).toEqual([['Version 2']]);
		expect(await args(h, 'save')).toEqual([]);
		// the agent revises while the editor is open: an unchanged Save shows the new text and does not report the old one
		await h.set('posted', false);
		await btn(h, 'Edit').click();
		await h.set('text', 'Version 3');
		await btn(h, 'Save').click();
		await expect(body(h)).toHaveText('Version 3');
		expect(await args(h, 'save')).toEqual([]);
	});

	test("in a CommentThread's composer slot it stays an article (not a list item) and passes axe", async ({ h }) => {
		await h.mount('ProposalCard', { ...full, host: 'composer' });
		await expect(h.stage.locator('.reply > article[data-tr-proposal-card]')).toHaveCount(1);
		await expect(h.stage.locator('li.pc-item')).toHaveCount(0);
		await expect(card(h)).toHaveCount(1);
		expect(await h.axe()).toEqual([]);
	});

	test('nested in a Comment, or in a Dialog opened from one, it stays an article (not a list item)', async ({ h }) => {
		await h.mount('ProposalCard', { ...full, host: 'nested' });
		await expect(h.stage.locator('li.pc-item')).toHaveCount(0);
		await expect(card(h)).toHaveCount(1);
		expect(await h.axe()).toEqual([]);
		await h.mount('ProposalCard', { ...full, host: 'nested-dialog' });
		await expect(h.page.getByRole('dialog', { name: 'Review' }).getByRole('article', { name: 'Proposed comment' })).toBeVisible();
		await expect(h.page.locator('li.pc-item')).toHaveCount(0);
		expect(await h.axe({ include: 'page' })).toEqual([]);
	});

	test('leaving the posted state moves focus from the "Posted" status to Post', async ({ h }) => {
		await h.mount('ProposalCard', full);
		await btn(h, 'Post').click();
		await expect(h.stage.locator('.posted')).toBeFocused();
		await h.set('posted', false);
		await expect(btn(h, 'Post')).toBeFocused();
		await btn(h, 'Post').click();
		await expect(h.stage.locator('.posted')).toBeFocused();
		await h.set('text', 'Revised');
		await expect(btn(h, 'Post')).toBeFocused();
		// without focus on the status, nothing is moved
		await btn(h, 'Post').click();
		await h.page.locator('body').click({ position: { x: 1, y: 1 } });
		await h.set('posted', false);
		await h.settle(50);
		await expect(btn(h, 'Post')).not.toBeFocused();
	});

	test('a resolve after focus left the card does not pull focus back', async ({ h }) => {
		await h.mount('ProposalCard', { ...full, async: true });
		await btn(h, 'Post').click();
		await h.page.locator('body').click({ position: { x: 1, y: 1 } });
		await call(h, 'resolve');
		await expect(h.stage.locator('.posted')).toBeVisible();
		await h.settle(50);
		await expect(h.stage.locator('.posted')).not.toBeFocused();
	});

	test('removed while a post is pending: no errors and nothing announced afterwards', async ({ h }) => {
		await h.mount('ProposalCard', { ...full, async: true });
		await btn(h, 'Post').click();
		await call(h, 'remove');
		await call(h, 'resolve');
		await h.settle(100);
		expect(h.errors).toEqual([]);
		await h.mount('ProposalCard', { ...full, async: true });
		await btn(h, 'Post').click();
		await call(h, 'remove');
		await call(h, 'reject');
		await h.settle(100);
		expect(h.errors).toEqual([]);
	});

	test('a bound draft and editing survive a real remount', async ({ h }) => {
		await h.mount('ProposalCard', full);
		await btn(h, 'Edit').click();
		await editor(h).fill('Work in progress');
		await call(h, 'remount');
		await expect(editor(h)).toHaveValue('Work in progress');
		// the agent's text changed while the card was away: the restored draft wins
		await h.set('text', 'Changed meanwhile');
		await call(h, 'remount');
		await expect(editor(h)).toHaveValue('Work in progress');
		await editor(h).fill('Work in progress, done');
		await btn(h, 'Save').click();
		expect(await args(h, 'save')).toEqual([['Work in progress, done']]);
		await expect(body(h)).toHaveText('Work in progress, done');
		await call(h, 'remount');
		await expect(body(h)).toHaveText('Work in progress, done');
	});

	test('French labels', async ({ h }) => {
		await h.mount('ProposalCard', { ...full, title: false, labels: true, async: true });
		await expect(card(h, FR.ProposalCard.proposal)).toHaveCount(1);
		for (const k of ['post', 'edit', 'discard'] as const) await expect(btn(h, FR.ProposalCard[k])).toBeVisible();
		await btn(h, FR.ProposalCard.edit).click();
		await expect(h.stage.getByRole('textbox', { name: FR.ProposalCard.editor })).toBeFocused();
		for (const k of ['save', 'cancel'] as const) await expect(btn(h, FR.ProposalCard[k])).toBeVisible();
		await btn(h, FR.ProposalCard.cancel).click();
		await btn(h, FR.ProposalCard.post).click();
		await expect(status(h)).toHaveText(FR.ProposalCard.posting);
		await call(h, 'reject');
		await expect(status(h)).toHaveText(FR.ProposalCard.postFailed);
		await btn(h, FR.ProposalCard.post).click();
		await call(h, 'resolve');
		await expect(h.stage.locator('.posted')).toHaveText(FR.ProposalCard.posted);
	});

	for (const theme of ['light', 'dark'] as const) {
		test(`has no horizontal overflow at 360px in the ${theme} theme`, async ({ h }) => {
			await h.theme(theme);
			await h.mount('ProposalCard', { ...full, actions: true });
			await h.set('error', 'The server said no');
			const over = await h.stage.getByTestId('host').evaluate((el) => Math.max(el.scrollWidth - el.clientWidth, ...[...el.querySelectorAll('*')].map((n) => n.getBoundingClientRect().right - el.getBoundingClientRect().right)));
			expect(over).toBeLessThanOrEqual(0);
			expect(await h.axe()).toEqual([]);
		});
	}
});
