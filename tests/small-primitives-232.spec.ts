import { test, expect, type Harness } from './fixtures';

// #232: Pagination, SearchField, PasswordInput, CopyButton, ShowMore, ConfirmPopover.

const record = (name: string) => `(ev) => (...a) => ev('${name}', ...a)`;
const toastTexts = (h: Harness) => h.page.evaluate(() => (window as any).__h.api.toasts.items.map((t: { message: string }) => t.message) as string[]);

test.describe('pagination helpers', () => {
	test('pageItems collapses the middle, keeps the ends and never gaps a single page', async ({ h }) => {
		const items = (...a: number[]) => h.lib('pagination.pageItems', ...a);
		expect(await items(1, 1)).toEqual([1]);
		expect(await items(1, 4)).toEqual([1, 2, 3, 4]);
		expect(await items(1, 5)).toEqual([1, 2, 'gap', 5]);
		expect(await items(1, 10)).toEqual([1, 2, 'gap', 10]);
		expect(await items(5, 10)).toEqual([1, 'gap', 4, 5, 6, 'gap', 10]);
		expect(await items(4, 10)).toEqual([1, 2, 3, 4, 5, 'gap', 10]);
		expect(await items(10, 10)).toEqual([1, 'gap', 9, 10]);
		expect(await items(50, 10)).toEqual([1, 'gap', 9, 10]); // clamped
		expect(await items(0, 0)).toEqual([1]);
		expect(await items(5, 20, 2, 2)).toEqual([1, 2, 3, 4, 5, 6, 7, 'gap', 19, 20]);
	});
	test('summary, page count and resizing', async ({ h }) => {
		expect(await h.lib('pagination.pageSummary', 2, 10, 123)).toBe('11–20 of 123');
		expect(await h.lib('pagination.pageSummary', 13, 10, 123)).toBe('121–123 of 123');
		expect(await h.lib('pagination.pageSummary', 1, 10, 0)).toBe('0–0 of 0');
		expect(await h.lib('pagination.pagesFor', 0, 10)).toBe(1);
		expect(await h.lib('pagination.pagesFor', 123, 10)).toBe(13);
		expect(await h.lib('pagination.pagesFor', 5, 0)).toBe(5);
		expect(await h.lib('pagination.pageAfterResize', 5, 10, 25)).toBe(2);
		expect(await h.lib('pagination.pageAfterResize', 1, 25, 10)).toBe(1);
		expect(await h.lib('pagination.pageAfterResize', 2, 25, 0)).toBe(26);
	});
});

test.describe('password helper', () => {
	test('passwordStrength scores length and variety', async ({ h }) => {
		const s = (p: string) => h.lib('password.passwordStrength', p);
		expect(await s('')).toEqual({ score: 0, label: 'Too weak' });
		expect((await s('abc')).score).toBe(0);
		expect((await s('aaaaaaaaaaaaaaaaaaaa')).score).toBe(0);
		expect((await s('abcdefgh')).score).toBe(0);
		expect((await s('abcdefgh1')).score).toBe(1);
		expect((await s('Abcdefgh1')).score).toBe(2);
		expect((await s('Abcdefgh1234')).score).toBe(3);
		expect(await s('Tr0ub4dor&3-horse-staple')).toEqual({ score: 4, label: 'Strong' });
	});
});

test.describe('Pagination', () => {
	const nav = (h: Harness) => h.page.getByRole('navigation', { name: 'Results pages' });

	test('numbered pages, ellipsis, current page, previous and next', async ({ h }) => {
		await h.mount('Pagination', { total: 250, page: 5 });
		const n = nav(h);
		await expect(n.locator('.count')).toHaveText('41–50 of 250');
		await expect(n.getByRole('button', { name: 'Page 5', exact: true })).toHaveAttribute('aria-current', 'page');
		await expect(n.getByRole('button', { name: 'Page 4', exact: true })).not.toHaveAttribute('aria-current');
		await expect(n.getByRole('button', { name: 'Page 25', exact: true })).toBeVisible();
		await expect(n.locator('.gap')).toHaveCount(2);
		await n.getByRole('button', { name: 'Page 6', exact: true }).click();
		expect(await h.val('page')).toBe(6);
		await n.getByRole('button', { name: 'Next page' }).click();
		await n.getByRole('button', { name: 'Previous page' }).click();
		expect(await h.val('page')).toBe(6);
		expect((await h.events('page')).map((e) => e.args[0])).toEqual([6, 7, 6]);
		await n.getByRole('button', { name: 'Page 6', exact: true }).click(); // the current page: nothing happens
		expect(await h.events('page')).toHaveLength(3);
		expect(await h.audit()).toEqual([]);
	});
	test('previous is disabled on the first page and next on the last', async ({ h }) => {
		await h.mount('Pagination', { total: 25, page: 1 });
		await expect(nav(h).getByRole('button', { name: 'Previous page' })).toBeDisabled();
		await nav(h).getByRole('button', { name: 'Page 3', exact: true }).click();
		await expect(nav(h).getByRole('button', { name: 'Next page' })).toBeDisabled();
		await expect(nav(h).locator('.count')).toHaveText('21–25 of 25');
	});
	test('changing the page size keeps the first visible item in view', async ({ h }) => {
		await h.mount('Pagination', { total: 250, page: 5, sizes: true });
		const size = nav(h).getByRole('combobox', { name: 'Rows per page' });
		await expect(size).toContainText('10 / page');
		await size.click();
		await h.page.getByRole('option', { name: '25 / page' }).click();
		expect(await h.val('pageSize')).toBe(25);
		expect(await h.val('page')).toBe(2);
		await expect(nav(h).locator('.count')).toHaveText('26–50 of 250');
		expect((await h.events('size')).map((e) => e.args[0])).toEqual([25]);
		await size.click();
		await h.page.getByRole('option', { name: '25 / page' }).click(); // the same size again: nothing
		expect(await h.events('size')).toHaveLength(1);
		expect(await h.audit()).toEqual([]);
	});
	test('a page size outside the offered ones is still listed', async ({ h }) => {
		await h.mount('Pagination', { total: 250, sizes: true, pageSize: 20 });
		await nav(h).getByRole('combobox', { name: 'Rows per page' }).click();
		await expect(h.page.getByRole('option')).toHaveText(['10 / page', '20 / page', '25 / page', '50 / page']);
	});
	test('pageCount works without a total, and has no summary', async ({ h }) => {
		await h.mount('Pagination', { total: undefined, pageCount: 12, page: 1 });
		await expect(nav(h).locator('.count')).toHaveCount(0);
		await expect(nav(h).getByRole('button', { name: 'Page 12', exact: true })).toBeVisible();
		await h.mount('Pagination', { total: undefined, page: 1 });
		await expect(nav(h).getByRole('button', { name: 'Next page' })).toBeDisabled();
	});
	test('compact shows the range and previous/next only', async ({ h }) => {
		await h.mount('Pagination', { total: 250, compact: true, sizes: true });
		await expect(nav(h).locator('ol')).toHaveCount(0);
		await expect(nav(h).getByRole('combobox', { name: 'Rows per page' })).toHaveCount(0);
		await nav(h).getByRole('button', { name: 'Next page' }).click();
		await expect(nav(h).locator('.count')).toHaveText('11–20 of 250');
	});
	test('a page beyond the last is clamped, and sm size renders', async ({ h }) => {
		await h.mount('Pagination', { total: 7, page: 9, size: 'sm' });
		await expect(nav(h).getByRole('button', { name: 'Page 1', exact: true })).toHaveAttribute('aria-current', 'page');
		expect(await h.val('page')).toBe(1);
	});
	test('works without callbacks, and summary can be turned off', async ({ h }) => {
		await h.mount('Pagination', { total: 250, sizes: true }, { omit: ['onpagechange', 'onpagesizechange'], props: { summary: false } });
		await expect(nav(h).locator('.count')).toHaveCount(0);
		await nav(h).getByRole('button', { name: 'Next page' }).click();
		expect(await h.val('page')).toBe(2);
		await nav(h).getByRole('combobox', { name: 'Rows per page' }).click();
		await h.page.getByRole('option', { name: '50 / page' }).click();
		expect(await h.val('pageSize')).toBe(50);
		expect(await h.events()).toEqual([]);
	});
	test('keyboard: the page buttons are in the tab order and Enter activates one', async ({ h }) => {
		await h.mount('Pagination', { total: 250, page: 1 });
		await nav(h).getByRole('button', { name: 'Page 2', exact: true }).focus();
		await h.page.keyboard.press('Enter');
		expect(await h.val('page')).toBe(2);
	});
	for (const theme of ['light', 'dark'] as const)
		test(`the current page is told apart from the others (${theme})`, async ({ h }) => {
			await h.theme(theme);
			await h.mount('Pagination', { total: 250, page: 3 });
			const bg = (name: string) => nav(h).getByRole('button', { name, exact: true }).evaluate((e) => getComputedStyle(e).backgroundColor);
			expect(await bg('Page 3')).not.toBe(await bg('Page 2'));
		});
});

test.describe('SearchField', () => {
	const field = (h: Harness) => h.page.getByRole('textbox', { name: 'Search' });

	test('typing shows the clear button; clicking it empties the field, keeps focus and reports', async ({ h }) => {
		await h.mount('SearchField', { value: '' });
		await expect(h.page.getByRole('button', { name: 'Clear search' })).toHaveCount(0);
		await field(h).fill('abc');
		await h.page.getByRole('button', { name: 'Clear search' }).click();
		await expect(field(h)).toHaveValue('');
		await expect(field(h)).toBeFocused();
		expect(await h.val('value')).toBe('');
		expect((await h.events()).map((e) => e.name)).toEqual(['clear', 'search']);
		expect(await h.audit()).toEqual([]);
	});
	test('Enter searches', async ({ h }) => {
		await h.mount('SearchField', { value: '' });
		await field(h).fill('needle');
		await field(h).press('Enter');
		expect((await h.events('search')).map((e) => e.args[0])).toEqual(['needle']);
		await expect(field(h)).toHaveAttribute('inputmode', 'search');
	});
	test('Escape clears a filled field and is consumed; an empty field leaves Escape alone', async ({ h }) => {
		await h.mount('SearchField', { value: 'abc' });
		const prevented = (id: string) => h.page.evaluate((i) => { const e = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }); document.getElementById(i)!.dispatchEvent(e); return e.defaultPrevented; }, id);
		const id = (await field(h).getAttribute('id'))!;
		expect(await prevented(id)).toBe(true);
		await expect(field(h)).toHaveValue('');
		expect(await prevented(id)).toBe(false);
		expect((await h.events('clear')).length).toBe(1);
	});
	test('debounce searches after a pause in typing; Enter searches at once and cancels it', async ({ h }) => {
		await h.mount('SearchField', { value: '', debounce: 150 });
		await field(h).pressSequentially('ab');
		expect(await h.events('search')).toHaveLength(0);
		await expect.poll(async () => (await h.events('search')).map((e) => e.args[0])).toEqual(['ab']);
		await field(h).pressSequentially('c');
		await field(h).press('Enter');
		await h.settle(300);
		expect((await h.events('search')).map((e) => e.args[0])).toEqual(['ab', 'abc']);
	});
	test('a landmark role, the label as the name, and a disabled field has no clear button', async ({ h }) => {
		await h.mount('SearchField', { value: 'abc', landmark: true, label: true });
		await expect(h.page.getByRole('search', { name: 'Find' })).toBeVisible();
		await expect(h.page.getByRole('textbox', { name: 'Find' })).toBeVisible();
		await h.mount('SearchField', { value: 'abc', landmark: true });
		await expect(h.page.getByRole('search', { name: 'Search' })).toBeVisible();
		await h.mount('SearchField', { value: 'abc', disabled: true });
		await expect(h.page.getByRole('button', { name: 'Clear search' })).toHaveCount(0);
	});
	test('onkeydown and oninput are passed through, and a handler that cancels the key stops the built-in action', async ({ h }) => {
		await h.mount('SearchField', { value: '' }, { fns: { onkeydown: `(ev) => (e) => { ev('keydown', e.key); if (e.key === 'Enter') e.preventDefault(); }`, oninput: record('input') } });
		await field(h).fill('x');
		await field(h).press('Enter');
		expect(await h.events('search')).toHaveLength(0);
		expect((await h.events('keydown')).map((e) => e.args[0])).toEqual(['Enter']);
		expect(await h.events('input')).toHaveLength(1);
	});
	test('a custom aria-label names the field', async ({ h }) => {
		await h.mount('SearchField', { value: '' }, { props: { 'aria-label': 'Filter files', placeholder: 'Type here' } });
		await expect(h.page.getByRole('textbox', { name: 'Filter files' })).toHaveAttribute('placeholder', 'Type here');
	});
});

test.describe('PasswordInput', () => {
	const input = (h: Harness) => h.stage.locator('input');
	const key = (h: Harness, type: 'keydown' | 'keyup', caps: boolean) => input(h).evaluate((e, [t, c]) => e.dispatchEvent(new KeyboardEvent(t as string, { key: 'a', modifierCapsLock: c as boolean, bubbles: true })), [type, caps]);

	test('the toggle shows and hides the text and reports its pressed state', async ({ h }) => {
		await h.mount('PasswordInput', { value: 'secret', visible: false });
		const toggle = h.page.getByRole('button', { name: 'Show password' });
		await expect(input(h)).toHaveAttribute('type', 'password');
		await expect(toggle).toHaveAttribute('aria-pressed', 'false');
		await toggle.click();
		await expect(input(h)).toHaveAttribute('type', 'text');
		await expect(toggle).toHaveAttribute('aria-pressed', 'true');
		expect(await h.val('visible')).toBe(true);
		await toggle.click();
		await expect(input(h)).toHaveAttribute('type', 'password');
		expect(await h.audit()).toEqual([]);
	});
	test('the default autocomplete is current-password; a disabled field disables the toggle', async ({ h }) => {
		await h.mount('PasswordInput', { value: '', disabled: true });
		await expect(input(h)).toHaveAttribute('autocomplete', 'current-password');
		await expect(h.page.getByRole('button', { name: 'Show password' })).toBeDisabled();
	});
	test('strength shows a meter that follows the value', async ({ h }) => {
		await h.mount('PasswordInput', { value: '', strength: true });
		const meter = h.page.getByRole('meter');
		await expect(meter).toHaveAttribute('aria-valuenow', '0');
		await expect(meter).toHaveAttribute('aria-valuetext', 'Too weak');
		await input(h).fill('Tr0ub4dor&3-horse-staple');
		await expect(meter).toHaveAttribute('aria-valuetext', 'Strong');
		await expect(meter).toHaveAttribute('aria-valuenow', '100');
		await input(h).fill('Abcdefgh1');
		await expect(meter).toHaveAttribute('aria-valuetext', 'Fair');
		await input(h).fill('abcdefgh1');
		await expect(meter).toHaveAttribute('aria-valuetext', 'Weak');
		expect(await h.audit()).toEqual([]);
	});
	test('a custom strength function supplies the score', async ({ h }) => {
		await h.mount('PasswordInput', { value: 'x' }, { fns: { strength: `() => (v) => ({ score: 3, label: 'Mine ' + v.length })` } });
		await expect(h.page.getByRole('meter')).toHaveAttribute('aria-valuetext', 'Mine 1');
	});
	test('no meter without strength', async ({ h }) => {
		await h.mount('PasswordInput', { value: 'x' });
		await expect(h.page.getByRole('meter')).toHaveCount(0);
	});
	test('Caps Lock is announced and shown while the field has focus, and goes away on release and blur', async ({ h }) => {
		await h.mount('PasswordInput', { value: '', hint: true, capsLockHint: true });
		await expect(h.stage.getByText('At least 8 characters')).toBeVisible();
		await input(h).focus();
		await key(h, 'keydown', true);
		await expect(h.stage.locator('.tr-hint')).toHaveText('Caps Lock is on');
		await expect(h.stage.locator('[role=status]')).toHaveText('Caps Lock is on');
		await key(h, 'keyup', false);
		await expect(h.stage.locator('.tr-hint')).toHaveText('At least 8 characters');
		await key(h, 'keyup', true);
		await expect(h.stage.locator('.tr-hint')).toHaveText('Caps Lock is on');
		await h.page.keyboard.press('Tab');
		await expect(h.stage.locator('.tr-hint')).toHaveText('At least 8 characters');
		expect(await h.audit()).toEqual([]);
	});
	test('capsLockHint off never warns', async ({ h }) => {
		await h.mount('PasswordInput', { value: '', capsLockHint: false });
		await input(h).focus();
		await key(h, 'keydown', true);
		await expect(h.stage.locator('.tr-hint')).toHaveCount(0);
		await expect(h.stage.locator('[role=status]')).toHaveCount(0);
	});
	test('onkeydown, onkeyup and onblur are passed through', async ({ h }) => {
		await h.mount('PasswordInput', { value: '' }, { fns: { onkeydown: record('kd'), onkeyup: record('ku'), onblur: record('blur') } });
		await input(h).focus();
		await h.page.keyboard.press('a');
		await h.page.keyboard.press('Tab');
		expect((await h.events()).map((e) => e.name)).toEqual(['kd', 'ku', 'kd', 'blur']);
	});
});

test.describe('CopyButton', () => {
	const stubClipboard = (h: Harness, ok: boolean) =>
		h.page.evaluate((good) => {
			(window as any).__copied = [];
			Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (t: string) => (good ? ((window as any).__copied.push(t), Promise.resolve()) : Promise.reject(new Error('denied'))) } });
			if (!good) document.execCommand = () => false;
		}, ok);
	test.afterEach(async ({ h }) => { await h.page.evaluate(() => { delete (document as any).execCommand; }); });

	test('copies, says Copied, announces it and settles back', async ({ h }) => {
		await h.mount('CopyButton', { timeout: 400 });
		await stubClipboard(h, true);
		await h.page.getByRole('button', { name: 'Copy' }).click();
		await expect(h.page.getByRole('button', { name: 'Copied' })).toBeVisible();
		await expect(h.stage.locator('[role=status]')).toHaveText('Copied');
		expect(await h.page.evaluate(() => (window as any).__copied)).toEqual(['hello world']);
		expect(await toastTexts(h)).toEqual([]);
		expect(await h.events('copy')).toEqual([{ name: 'copy', args: [true] }]);
		await expect(h.page.getByRole('button', { name: 'Copy' })).toBeVisible();
		await expect(h.stage.locator('[role=status]')).toHaveText('');
		expect(await h.audit()).toEqual([]);
	});
	test('toast adds the success toast; timeout 0 keeps Copied', async ({ h }) => {
		await h.mount('CopyButton', { toast: true, timeout: 0 });
		await stubClipboard(h, true);
		await h.page.getByRole('button', { name: 'Copy' }).click();
		expect(await toastTexts(h)).toEqual(['Copied to the clipboard']);
		await h.settle(300);
		await expect(h.page.getByRole('button', { name: 'Copied' })).toBeVisible();
	});
	test('icon-only: the label is the accessible name, and it changes with the state', async ({ h }) => {
		await h.mount('CopyButton', { iconOnly: true, variant: 'outlined', size: 'md' });
		await stubClipboard(h, true);
		const b = h.stage.locator('button');
		await expect(b).toHaveAttribute('aria-label', 'Copy');
		await expect(b).toHaveText('');
		await b.click();
		await expect(b).toHaveAttribute('aria-label', 'Copied');
		expect(await h.audit()).toEqual([]);
	});
	test('a text function is read at the click', async ({ h }) => {
		await h.mount('CopyButton', {}, { props: { text: undefined }, fns: { text: `() => () => 'late ' + 42` } });
		await stubClipboard(h, true);
		await h.page.getByRole('button', { name: 'Copy' }).click();
		expect(await h.page.evaluate(() => (window as any).__copied)).toEqual(['late 42']);
	});
	test('a refused copy toasts the text and stays Copy', async ({ h }) => {
		await h.mount('CopyButton', {});
		await stubClipboard(h, false);
		await h.page.getByRole('button', { name: 'Copy' }).click();
		await expect.poll(() => toastTexts(h)).toEqual(['Could not copy. Copy it manually: hello world']);
		await expect(h.page.getByRole('button', { name: 'Copy' })).toBeVisible();
		expect(await h.events('copy')).toEqual([{ name: 'copy', args: [false] }]);
	});
	test('a second click restarts the timer', async ({ h }) => {
		await h.mount('CopyButton', { timeout: 500 });
		await stubClipboard(h, true);
		const b = h.stage.locator('button');
		await b.click();
		await h.settle(350);
		await b.click();
		await h.settle(350);
		await expect(b).toContainText('Copied');
		await expect(b).toContainText('Copy', { timeout: 1500 });
	});
});

test.describe('ShowMore', () => {
	const body = (h: Harness) => h.stage.locator('.body');
	const toggle = (h: Harness, name: string) => h.stage.getByRole('button', { name, exact: true });

	test('long text is clamped with a Show more toggle that expands and collapses it', async ({ h }) => {
		await h.mount('ShowMore', { lines: 3, long: true });
		const clamped = (await body(h).boundingBox())!.height;
		const more = toggle(h, 'Show more');
		await expect(more).toHaveAttribute('aria-expanded', 'false');
		await expect(more).toHaveAttribute('aria-controls', /-body$/);
		await more.click();
		const open = (await body(h).boundingBox())!.height;
		expect(open).toBeGreaterThan(clamped * 1.5);
		await expect(toggle(h, 'Show less')).toHaveAttribute('aria-expanded', 'true');
		await expect(h.stage.getByTestId('state')).toHaveText('expanded');
		await toggle(h, 'Show less').click();
		await expect(h.stage.getByTestId('state')).toHaveText('collapsed');
		expect(await h.audit()).toEqual([]);
	});
	test('short text has no toggle', async ({ h }) => {
		await h.mount('ShowMore', { lines: 3, long: false });
		await expect(h.stage.getByRole('button')).toHaveCount(0);
	});
	test('the line count controls the height, and rich content works', async ({ h }) => {
		await h.mount('ShowMore', { lines: 1, long: true, rich: true });
		const one = (await body(h).boundingBox())!.height;
		await h.mount('ShowMore', { lines: 3, long: true, rich: true });
		expect((await body(h).boundingBox())!.height).toBeGreaterThan(one * 2);
		await expect(h.stage.locator('strong')).toHaveText('Bold start.');
	});
	test('starts expanded, and the toggle appears when a resize makes the text overflow', async ({ h }) => {
		await h.mount('ShowMore', { lines: 3, long: true, expanded: true });
		await expect(toggle(h, 'Show less')).toBeVisible();
		await h.mount('ShowMore', { lines: 2, long: true });
		await h.stage.getByTestId('wrap').evaluate((e) => ((e as HTMLElement).style.width = '2000px'));
		await expect(h.stage.getByRole('button')).toHaveCount(0);
		await h.stage.getByTestId('wrap').evaluate((e) => ((e as HTMLElement).style.width = '200px'));
		await expect(toggle(h, 'Show more')).toBeVisible();
	});
});

test.describe('ConfirmPopover', () => {
	const trigger = (h: Harness) => h.page.getByRole('button', { name: 'Remove' });
	const q = (h: Harness) => h.page.getByRole('dialog', { name: 'Delete this file?' });
	const state = (h: Harness) => h.stage.getByTestId('state');

	test('opens an accessible question from the trigger; danger focuses Cancel', async ({ h }) => {
		await h.mount('ConfirmPopover', { intent: 'danger' });
		await expect(trigger(h)).toHaveAttribute('aria-haspopup', 'dialog');
		await expect(trigger(h)).toHaveAttribute('aria-expanded', 'false');
		await trigger(h).click();
		await expect(q(h)).toBeVisible();
		await expect(trigger(h)).toHaveAttribute('aria-expanded', 'true');
		await expect(trigger(h)).toHaveAttribute('aria-controls', /-q$/);
		await expect(q(h).getByRole('button', { name: 'Cancel' })).toBeFocused();
		expect(await h.audit()).toEqual([]);
	});
	test('a primary question focuses Confirm', async ({ h }) => {
		await h.mount('ConfirmPopover', { intent: 'primary' });
		await trigger(h).click();
		await expect(q(h).getByRole('button', { name: 'Delete' })).toBeFocused();
	});
	test('Confirm runs onconfirm, closes and returns focus to the trigger', async ({ h }) => {
		await h.mount('ConfirmPopover', { intent: 'danger' });
		await trigger(h).click();
		await q(h).getByRole('button', { name: 'Delete' }).click();
		await expect(q(h)).toHaveCount(0);
		expect(await h.events('confirm')).toHaveLength(1);
		expect(await h.events('cancel')).toHaveLength(0);
		await expect(trigger(h)).toBeFocused();
	});
	test('Cancel and Escape dismiss, report it and return focus', async ({ h }) => {
		await h.mount('ConfirmPopover', { intent: 'danger' });
		await trigger(h).click();
		await q(h).getByRole('button', { name: 'Cancel' }).click();
		await expect(q(h)).toHaveCount(0);
		await expect(trigger(h)).toBeFocused();
		await trigger(h).click();
		await h.page.keyboard.press('Escape');
		await expect(q(h)).toHaveCount(0);
		await expect(trigger(h)).toBeFocused();
		expect(await h.events('cancel')).toHaveLength(2);
	});
	test('pressing elsewhere or tabbing out dismisses without stealing focus', async ({ h }) => {
		await h.mount('ConfirmPopover', { intent: 'danger' });
		await trigger(h).click();
		await h.page.mouse.click(5, 5);
		await expect(q(h)).toHaveCount(0);
		await trigger(h).click();
		await expect(q(h).getByRole('button', { name: 'Cancel' })).toBeFocused();
		await h.page.keyboard.press('Tab'); // Cancel -> Confirm, still inside
		await expect(q(h)).toBeVisible();
		await h.page.keyboard.press('Tab');
		await expect(q(h)).toHaveCount(0);
		await expect(h.page.getByRole('button', { name: 'After' })).toBeFocused();
		expect(await h.events('cancel')).toHaveLength(2);
	});
	test('the trigger toggles it, and it can start open', async ({ h }) => {
		await h.mount('ConfirmPopover', { open: true });
		await expect(q(h)).toBeVisible();
		await trigger(h).click();
		await expect(q(h)).toHaveCount(0);
		await expect(state(h)).toHaveText('closed');
		await trigger(h).click();
		await expect(state(h)).toHaveText('open');
	});
	test('an async onconfirm keeps it busy, then closes', async ({ h }) => {
		await h.mount('ConfirmPopover', { slow: true, intent: 'danger' });
		await trigger(h).click();
		await q(h).getByRole('button', { name: 'Delete' }).click();
		await expect(q(h).getByRole('button', { name: 'Delete' })).toBeDisabled();
		await expect(q(h).getByRole('button', { name: 'Cancel' })).toBeDisabled();
		await expect(q(h)).toHaveCount(0);
		expect(await h.events('confirm')).toHaveLength(1);
	});
	test('a rejecting onconfirm keeps the question open and usable', async ({ h }) => {
		await h.mount('ConfirmPopover', { fail: true });
		await trigger(h).click();
		await q(h).getByRole('button', { name: 'Delete' }).click();
		await h.settle(400);
		await expect(q(h)).toBeVisible();
		await expect(q(h).getByRole('button', { name: 'Delete' })).toBeEnabled();
		expect(await h.events('confirm')).toHaveLength(0);
	});
	for (const placement of ['top', 'left', 'right'] as const)
		test(`placement ${placement} opens`, async ({ h }) => {
			await h.mount('ConfirmPopover', { placement, intent: 'warning' });
			await trigger(h).click();
			await expect(q(h)).toBeVisible();
		});
	for (const theme of ['light', 'dark'] as const)
		test(`the question is readable (${theme})`, async ({ h }) => {
			await h.theme(theme);
			await h.mount('ConfirmPopover', { open: true, intent: 'danger' });
			const bg = await q(h).evaluate((e) => getComputedStyle(e.closest('.tr-popover')!).backgroundColor);
			expect(bg).not.toBe('rgba(0, 0, 0, 0)');
		});
});
