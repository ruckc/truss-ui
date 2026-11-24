import { test, expect } from './fixtures';

const full = { reply: true, events: true, role: true, plain: false, format: 'long', timed: true, avatar: false, slot: false };

test.describe('CommentThread · issue thread', () => {
	test('is a labelled list of articles named by author and time, newest last', async ({ h }) => {
		await h.mount('CommentThread', full);
		const thread = h.stage.getByRole('region', { name: 'Issue 42' });
		await expect(thread).toHaveCount(1);
		const list = thread.getByRole('list').first();
		await expect(list.locator('> li')).toHaveCount(9);
		await expect(thread.getByRole('article')).toHaveCount(3);
		await expect(thread.getByRole('article', { name: /^Dana Customer\b.*ago/ })).toHaveCount(1);
		const authors = await thread.locator('strong.author').allTextContents();
		expect(authors).toEqual(['Dana Customer', 'Triage Bot', 'You']);
		await expect(h.stage.getByText('Customer', { exact: true })).toHaveCount(1);
		expect(await h.audit()).toEqual([]);
	});

	test('times are relative with an absolute title and an ISO datetime', async ({ h }) => {
		await h.mount('CommentThread', full);
		const t = h.stage.getByTestId('c1').locator('time');
		await expect(t).toHaveText('3 hours ago');
		await expect(t).toHaveAttribute('title', /20\d\d/);
		await expect(t).toHaveAttribute('datetime', /^20\d\d-/);
		const narrow = h.stage.getByTestId('e1').locator('time');
		await expect(narrow).toHaveText('1 hour ago');
		await h.mount('CommentThread', { ...full, format: 'narrow' });
		await expect(h.stage.getByTestId('e1').locator('time')).toHaveText('1h');
		await expect(h.stage.getByTestId('c2').locator('time')).toHaveText('2m');
	});

	test('renders Markdown without injecting HTML, and plain keeps it literal', async ({ h }) => {
		await h.mount('CommentThread', full);
		const c1 = h.stage.getByTestId('c1');
		await expect(c1.locator('strong', { hasText: 'export' })).toHaveCount(1);
		await expect(c1.locator('code', { hasText: 'E_TIMEOUT' })).toHaveCount(1);
		await expect(c1.getByRole('link', { name: 'the log' })).toHaveAttribute('href', 'https://example.com/log');
		await expect(c1.locator('script')).toHaveCount(0);
		await expect(c1).toContainText('<script>alert(1)</script>');
		await h.mount('CommentThread', { ...full, plain: true });
		await expect(h.stage.getByTestId('c1').locator('.body strong')).toHaveCount(0);
		await expect(h.stage.getByTestId('c1')).toContainText('**export**');
	});

	test('status lines carry an icon and an intent, and children replace the text', async ({ h }) => {
		await h.mount('CommentThread', full);
		const e1 = h.stage.getByTestId('e1');
		await expect(e1).toHaveAttribute('data-intent', 'success');
		await expect(e1.locator('svg')).toHaveCount(1);
		await expect(e1).toContainText('Solution shared');
		const e2 = h.stage.getByTestId('e2');
		await expect(e2).toHaveAttribute('data-intent', 'danger');
		await expect(e2.locator('b')).toHaveText('locked');
		await expect(h.stage.locator('li[data-intent]')).toHaveCount(6);
		await expect(h.stage.locator('li[data-intent="danger"]').nth(1).locator('svg')).toHaveCount(1);
		expect(await e1.locator('.icon').evaluate((el) => getComputedStyle(el).color)).not.toBe(await e2.locator('.icon').evaluate((el) => getComputedStyle(el).color));
	});

	test('the composer slot sends through ChatComposer, the own tone tints and a slotted body shows', async ({ h }) => {
		await h.mount('CommentThread', { ...full, slot: true });
		await expect(h.stage.getByTestId('slotted')).toHaveText('Custom body');
		const own = await h.stage.getByTestId('c3').locator('.body').evaluate((el) => getComputedStyle(el).backgroundColor);
		const other = await h.stage.getByTestId('c1').locator('.body').evaluate((el) => getComputedStyle(el).backgroundColor);
		expect(own).not.toBe(other);
		const box = h.stage.getByRole('textbox', { name: 'Message' });
		await box.fill('Thanks!');
		await box.press('Enter');
		expect((await h.events('send')).map((e: any) => e.args[0])).toEqual(['Thanks!']);
		await h.mount('CommentThread', { ...full, reply: false, events: false, role: false, timed: false });
		await expect(h.stage.getByRole('textbox')).toHaveCount(0);
		await expect(h.stage.locator('time')).toHaveCount(0);
		await expect(h.stage.getByRole('article', { name: 'Dana Customer' })).toHaveCount(1);
	});

	test('an avatar that fails to load falls back to initials', async ({ h }) => {
		await h.mount('CommentThread', { ...full, avatar: true });
		await expect(h.stage.getByTestId('c1').getByRole('img', { name: 'Dana Customer' })).toContainText('DC');
	});

	for (const theme of ['light', 'dark'] as const) {
		test(`has no horizontal overflow at 360px in the ${theme} theme`, async ({ h }) => {
			await h.theme(theme);
			await h.mount('CommentThread', full);
			const over = await h.stage.getByTestId('host').evaluate((el) => Math.max(el.scrollWidth - el.clientWidth, ...[...el.querySelectorAll('*')].map((n) => n.getBoundingClientRect().right - el.getBoundingClientRect().right)));
			expect(over).toBeLessThanOrEqual(0);
			expect(await h.audit()).toEqual([]);
		});
	}
});
