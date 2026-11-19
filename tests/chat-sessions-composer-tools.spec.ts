import { test, expect } from './fixtures';

// ChatComposer attributes / Stop / minRows, ToolCall summary and awaiting, ChatMessage code/link, ChatSessions and ChatTitle.

const composer = { sendOn: 'enter', busy: false, value: '', actions: false, maxRows: 8, disabled: false };

test.describe('ChatComposer · attributes, Stop, minRows', () => {
	const box = (h: any) => h.stage.getByRole('textbox', { name: 'Message' });

	test('inputAttrs go to the textarea and sendAttrs to the send button', async ({ h }) => {
		await h.mount('ChatComposer', { ...composer, value: 'hi' }, {
			props: { inputAttrs: { 'data-testid': 'field', title: 'Type here', 'aria-keyshortcuts': 'Control+K', class: 'extra' }, sendAttrs: { 'data-testid': 'go', title: 'Send it', 'aria-keyshortcuts': 'Enter' } }
		});
		const f = h.stage.getByTestId('field');
		expect(await f.evaluate((el: any) => el.tagName)).toBe('TEXTAREA');
		await expect(f).toHaveAttribute('title', 'Type here');
		await expect(f).toHaveAttribute('aria-keyshortcuts', 'Control+K');
		await expect(box(h)).toHaveCount(1);
		await expect(h.stage.locator('.tr-field.extra')).toHaveCount(1);
		const send = h.stage.getByTestId('go');
		await expect(send).toHaveAttribute('title', 'Send it');
		await expect(send).toHaveAccessibleName('Send');
		await send.click();
		expect((await h.events('send')).map((e: any) => e.args[0])).toEqual(['hi']);
	});

	test('an aria-label in inputAttrs and sendAttrs replaces label and sendLabel', async ({ h }) => {
		await h.mount('ChatComposer', composer, { props: { inputAttrs: { 'aria-label': 'Prompt' }, sendAttrs: { 'aria-label': 'Go' } } });
		await expect(h.stage.getByRole('textbox', { name: 'Prompt' })).toHaveCount(1);
		await expect(h.stage.getByRole('button', { name: 'Go' })).toHaveCount(1);
	});

	test('onstop replaces the send button with Stop while busy', async ({ h }) => {
		const fns = { onstop: "(ev) => () => ev('stop')" };
		await h.mount('ChatComposer', { ...composer, busy: true, value: 'draft' }, { fns, props: { sendAttrs: { 'data-testid': 'go' } } });
		await expect(h.stage.getByRole('button', { name: 'Send' })).toHaveCount(0);
		const stop = h.stage.getByRole('button', { name: 'Stop' });
		await expect(stop).toBeEnabled();
		await expect(stop).toHaveAttribute('data-testid', 'go');
		expect(await stop.locator('.spinner').count()).toBe(0);
		await stop.click();
		expect(await h.events('stop')).toHaveLength(1);
		await box(h).press('Enter');
		expect(await h.events('send')).toHaveLength(0);
	});

	test('Stop is named by stopLabel, disabled when the composer is, and absent when not busy', async ({ h }) => {
		const fns = { onstop: "(ev) => () => ev('stop')" };
		await h.mount('ChatComposer', { ...composer, busy: true, disabled: true }, { fns, props: { stopLabel: 'Cancel' } });
		await expect(h.stage.getByRole('button', { name: 'Cancel' })).toBeDisabled();
		await h.mount('ChatComposer', { ...composer, value: 'x' }, { fns });
		await expect(h.stage.getByRole('button', { name: 'Stop' })).toHaveCount(0);
		await expect(h.stage.getByRole('button', { name: 'Send' })).toBeEnabled();
	});

	test('without onstop a busy composer keeps the spinner', async ({ h }) => {
		await h.mount('ChatComposer', { ...composer, busy: true });
		await expect(h.stage.getByRole('button', { name: 'Send' })).toBeDisabled();
		await expect(h.stage.getByRole('button', { name: 'Stop' })).toHaveCount(0);
	});

	test('minRows sets the starting height', async ({ h }) => {
		const height = () => box(h).evaluate((el: any) => el.getBoundingClientRect().height);
		await h.mount('ChatComposer', { ...composer, minRows: 1 });
		const one = await height();
		await h.mount('ChatComposer', { ...composer, minRows: 3 });
		const three = await height();
		const lh = await box(h).evaluate((el: any) => parseFloat(getComputedStyle(el).lineHeight));
		expect(three - one).toBeGreaterThan(lh * 1.9);
		expect(three - one).toBeLessThan(lh * 2.1);
	});
});

test.describe('ToolCall · summary and awaiting', () => {
	const base = { status: 'completed', name: 'plain', format: false, details: false, open: false, variant: 'row', mode: 'none', data: 'none', summary: true };

	test('a row shows the summary between the name and the status', async ({ h }) => {
		await h.mount('ToolCall', base);
		const [n, s, st] = await Promise.all(['.name', '.summary', '.status'].map((sel) => h.stage.locator(sel).boundingBox()));
		await expect(h.stage.locator('.summary')).toHaveText('3 rows');
		expect(n!.x + n!.width).toBeLessThanOrEqual(s!.x + 1);
		expect(s!.x + s!.width).toBeLessThanOrEqual(st!.x + 1);
		expect(st!.x + st!.width).toBeGreaterThan(s!.x + s!.width - 1);
	});

	test('a long summary is cut with an ellipsis and keeps the status visible', async ({ h }) => {
		await h.mount('ToolCall', base, { props: { summary: 'x'.repeat(400) } });
		const m = await h.stage.evaluate((el: HTMLElement) => {
			const sum = el.querySelector('.summary') as HTMLElement;
			const st = el.querySelector('.status') as HTMLElement;
			const row = el.querySelector('.tool') as HTMLElement;
			return { over: getComputedStyle(sum).textOverflow, ws: getComputedStyle(sum).whiteSpace, title: sum.title.length, stEnd: st.getBoundingClientRect().right, rowEnd: row.getBoundingClientRect().right };
		});
		expect(m).toMatchObject({ over: 'ellipsis', ws: 'nowrap', title: 400 });
		expect(m.stEnd).toBeLessThanOrEqual(m.rowEnd + 1);
	});

	test('no summary, no summary element; the details repeat it as Result', async ({ h }) => {
		await h.mount('ToolCall', { ...base, summary: false });
		await expect(h.stage.locator('.summary')).toHaveCount(0);
		await h.mount('ToolCall', { ...base, data: 'full', open: true });
		await expect(h.stage.locator('.details')).toContainText('Result: 3 rows');
	});

	test('a chip puts the summary in its accessible name and tooltip', async ({ h }) => {
		await h.mount('ToolCall', { ...base, variant: 'chip', data: 'full' });
		await expect(h.stage.locator('button.chip')).toHaveAccessibleName('Read file, Done, 3 rows');
		await h.stage.locator('button.chip').hover();
		await expect(h.page.getByRole('tooltip')).toContainText('Done: 3 rows');
		await h.mount('ToolCall', { ...base, variant: 'chip', summary: false });
		await expect(h.stage.locator('.chip')).toHaveAccessibleName('Read file, Done');
	});

	for (const variant of ['row', 'chip'])
		test(`awaiting (${variant}) has its own icon, label and colour`, async ({ h }) => {
			await h.mount('ToolCall', { ...base, variant, status: 'awaiting', summary: false });
			const el = h.stage.locator(variant === 'chip' ? '.chip' : '.row');
			await expect(h.stage.locator('.tool')).toHaveAttribute('data-status', 'awaiting');
			await expect(el).toContainText(variant === 'chip' ? 'Read file' : 'Awaiting confirmation');
			if (variant === 'chip') await expect(el).toHaveAccessibleName('Read file, Awaiting confirmation');
			const paint = async (status: string) => {
				await h.mount('ToolCall', { ...base, variant, status, summary: false });
				return h.stage.locator('.icon svg').evaluate((e: any) => e.innerHTML);
			};
			expect(await paint('awaiting')).not.toBe(await paint('pending'));
			expect(await h.audit()).toEqual([]);
		});

	test('awaiting is distinct from the other chips, and its text can be relabelled', async ({ h }) => {
		const bgs: string[] = [];
		for (const status of ['pending', 'awaiting', 'in_progress', 'completed', 'failed']) {
			await h.mount('ToolCall', { ...base, variant: 'chip', status, summary: false });
			bgs.push(await h.stage.locator('.chip').evaluate((el: any) => getComputedStyle(el).backgroundColor));
		}
		expect(new Set(bgs).size).toBe(5);
		await h.mount('ToolCall', { ...base, status: 'awaiting', summary: false }, { props: { labels: { awaiting: 'Needs approval' } } });
		await expect(h.stage.locator('.status')).toHaveText('Needs approval');
	});

	for (const variant of ['row', 'chip'])
		test(`skipped (${variant}) is neutral, has its own icon and label, and shows the reason`, async ({ h }) => {
			await h.mount('ToolCall', { ...base, variant, status: 'skipped', summary: true });
			await expect(h.stage.locator('.tool')).toHaveAttribute('data-status', 'skipped');
			if (variant === 'row') {
				await expect(h.stage.locator('.status')).toHaveText('Not run');
				await expect(h.stage.locator('.summary')).toHaveText('depends on a denied change');
			} else {
				await expect(h.stage.locator('.chip')).toHaveAccessibleName('Read file, Not run, depends on a denied change');
				await h.stage.locator('.chip').hover();
				await expect(h.page.getByRole('tooltip')).toContainText('Not run: depends on a denied change');
			}
			const paint = async (status: string) => {
				await h.mount('ToolCall', { ...base, variant, status, summary: false });
				return h.stage.locator('.icon svg').evaluate((e: any) => e.innerHTML);
			};
			const icon = await paint('skipped');
			for (const o of ['pending', 'failed', 'awaiting', 'completed']) expect(icon).not.toBe(await paint(o));
			await h.mount('ToolCall', { ...base, variant, status: 'skipped', summary: false });
			expect(await h.audit()).toEqual([]);
		});

	test('skipped chips differ from every other status, the reason is in the details, and the label can be changed', async ({ h }) => {
		const bgs: string[] = [];
		for (const status of ['pending', 'awaiting', 'in_progress', 'completed', 'failed', 'skipped']) {
			await h.mount('ToolCall', { ...base, variant: 'chip', status, summary: false });
			bgs.push(await h.stage.locator('.chip').evaluate((el: any) => getComputedStyle(el).backgroundColor));
		}
		expect(new Set(bgs).size).toBe(6);
		await h.mount('ToolCall', { ...base, status: 'skipped', data: 'full', open: true });
		await expect(h.stage.locator('.details')).toContainText('Reason: depends on a denied change');
		await h.mount('ToolCall', { ...base, status: 'skipped', summary: false }, { props: { labels: { skipped: 'Übersprungen' } } });
		await expect(h.stage.locator('.status')).toHaveText('Übersprungen');
	});
});

test.describe('ChatMessage / ChatThread · code and link snippets', () => {
	const text = 'See [docs](https://example.com) and:\n\n```ts\nconst a = 1;\n```';

	test('a message forwards code and link to its Markdown', async ({ h }) => {
		await h.mount('MarkdownOverrides', { via: 'prop' }, { props: { text } });
		// the text and the reasoning are both rendered with the snippets
		await expect(h.stage.getByTestId('custom-link')).toHaveCount(2);
		await expect(h.stage.getByTestId('custom-link').first()).toHaveAttribute('data-href', 'https://example.com');
		await expect(h.stage.getByTestId('custom-code').first()).toHaveAttribute('data-lang', 'ts');
		await expect(h.stage.getByTestId('custom-code').first()).toContainText('const a = 1;');
		await expect(h.stage.locator('a[target]')).toHaveCount(0);
	});

	test('a thread supplies the defaults', async ({ h }) => {
		await h.mount('MarkdownOverrides', { via: 'thread' }, { props: { text } });
		await expect(h.stage.getByTestId('custom-link')).toHaveText('docs');
		await expect(h.stage.getByTestId('custom-code')).toHaveCount(1);
	});

	test("a message's own snippet wins over the thread's, the other default still applies", async ({ h }) => {
		await h.mount('MarkdownOverrides', { via: 'both' }, { props: { text } });
		await expect(h.stage.getByTestId('own-code')).toHaveCount(1);
		await expect(h.stage.getByTestId('custom-code')).toHaveCount(0);
		await expect(h.stage.getByTestId('custom-link')).toHaveCount(1);
	});
});

test.describe('ChatSessions and ChatTitle', () => {
	const list = (h: any) => h.stage.getByTestId('sessions');
	const row = (h: any, title: string) => list(h).locator('li', { hasText: title });
	const mount = (h: any, combo: Record<string, unknown> = {}) => h.mount('ChatSessions', { archived: true, empty: false, titleRow: true, ...combo });

	test('lists conversations with the selected one marked, archived hidden', async ({ h }) => {
		await mount(h);
		await expect(list(h).getByRole('heading', { name: 'Conversations' })).toBeVisible();
		await expect(list(h).locator('li')).toHaveCount(2);
		await expect(row(h, 'Fix the login bug').locator('.pick')).toHaveAttribute('aria-current', 'true');
		await expect(row(h, 'Plan the release').locator('.pick')).not.toHaveAttribute('aria-current', 'true');
		await expect(row(h, 'Fix the login bug')).toContainText('2 hours ago');
		await expect(list(h)).toHaveAccessibleName('Conversations');
		expect(await h.audit()).toEqual([]);
	});

	test('picking a row selects it and calls onselect', async ({ h }) => {
		await mount(h);
		await row(h, 'Plan the release').locator('.pick').click();
		await expect(row(h, 'Plan the release').locator('.pick')).toHaveAttribute('aria-current', 'true');
		await expect(row(h, 'Fix the login bug').locator('.pick')).not.toHaveAttribute('aria-current', 'true');
		expect((await h.events('select')).map((e: any) => e.args)).toEqual([['b']]);
		await expect(h.stage.getByTestId('title')).toContainText('Plan the release');
	});

	test('the menu renames inline: Enter commits the trimmed title', async ({ h }) => {
		await mount(h);
		await row(h, 'Plan the release').getByRole('button', { name: 'Actions, Plan the release' }).click();
		await h.page.getByRole('menuitem', { name: 'Rename' }).click();
		const field = list(h).getByRole('textbox', { name: 'Rename' });
		await expect(field).toBeFocused();
		await field.fill('  Ship v2  ');
		await field.press('Enter');
		await expect(list(h).getByRole('textbox')).toHaveCount(0);
		await expect(row(h, 'Ship v2')).toHaveCount(1);
		expect((await h.events('rename')).map((e: any) => e.args)).toEqual([['b', 'Ship v2']]);
		await expect(row(h, 'Ship v2').locator('.pick')).toBeFocused();
	});

	test('double-click and F2 start renaming; Escape, blank and unchanged cancel', async ({ h }) => {
		await mount(h);
		const pick = row(h, 'Plan the release').locator('.pick');
		await pick.dblclick();
		const field = list(h).getByRole('textbox', { name: 'Rename' });
		await field.fill('Changed');
		await field.press('Escape');
		await expect(row(h, 'Plan the release')).toHaveCount(1);
		await pick.focus();
		await pick.press('ArrowDown');
		await expect(list(h).getByRole('textbox')).toHaveCount(0);
		await pick.press('F2');
		await list(h).getByRole('textbox').fill('   ');
		await list(h).getByRole('textbox').press('Enter');
		await expect(row(h, 'Plan the release')).toHaveCount(1);
		await pick.press('F2');
		await list(h).getByRole('textbox').press('Enter');
		await pick.press('F2');
		await list(h).getByRole('textbox').fill('Via blur');
		await h.stage.getByTestId('start').focus();
		await expect(row(h, 'Via blur')).toHaveCount(1);
		expect((await h.events('rename')).map((e: any) => e.args)).toEqual([['b', 'Via blur']]);
	});

	test('the rename() method starts editing; IME composition Enter does not commit', async ({ h }) => {
		await mount(h);
		await h.stage.getByTestId('start').click();
		const field = list(h).getByRole('textbox', { name: 'Rename' });
		await field.fill('Composed');
		await field.evaluate((el: HTMLElement) => el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 229, bubbles: true, cancelable: true })));
		await expect(field).toBeVisible();
		await field.press('a');
		await expect(field).toBeVisible();
		await field.press('Enter');
		await expect(row(h, 'Composed')).toHaveCount(1);
	});

	test('archive hides a conversation; Show archived brings it back and Unarchive restores it', async ({ h }) => {
		await mount(h);
		await row(h, 'Plan the release').getByRole('button', { name: 'Actions, Plan the release' }).click();
		await h.page.getByRole('menuitem', { name: 'Archive', exact: true }).click();
		await expect(list(h).locator('li')).toHaveCount(1);
		expect((await h.events('archive')).map((e: any) => e.args)).toEqual([['b', true]]);
		const toggle = list(h).getByRole('switch', { name: 'Show archived' });
		await toggle.check();
		await expect(list(h).locator('li')).toHaveCount(3);
		await expect(row(h, 'Old experiment')).toContainText('Archived');
		await expect(row(h, 'Old experiment')).toHaveAttribute('data-archived', 'true');
		await row(h, 'Old experiment').getByRole('button', { name: 'Actions, Old experiment' }).click();
		await h.page.getByRole('menuitem', { name: 'Unarchive' }).click();
		await expect(row(h, 'Old experiment')).toHaveAttribute('data-archived', 'false');
		expect((await h.events('archive')).at(-1)!.args).toEqual(['c', false]);
	});

	test('the Show archived switch only appears when something is archived; empty shows the empty text', async ({ h }) => {
		await mount(h, { archived: false });
		await expect(list(h).getByRole('switch')).toHaveCount(0);
		await mount(h, { empty: true, titleRow: false });
		await expect(list(h).getByText('No conversations')).toBeVisible();
		await expect(list(h).locator('li')).toHaveCount(0);
	});

	test('the title row renames with the pencil button and shows actions', async ({ h }) => {
		await mount(h);
		const title = h.stage.getByTestId('title');
		await expect(title.getByRole('heading', { name: 'Fix the login bug' })).toBeVisible();
		await expect(h.stage.getByTestId('action')).toBeVisible();
		await title.getByRole('button', { name: 'Rename' }).click();
		const field = title.getByRole('textbox', { name: 'Rename' });
		await expect(field).toBeFocused();
		await field.fill('Login, fixed');
		await field.press('Enter');
		await expect(title.getByRole('heading')).toHaveText('Login, fixed');
		await expect(title.getByRole('button', { name: 'Rename' })).toBeFocused();
		await expect(row(h, 'Login, fixed')).toHaveCount(1);
		expect((await h.events('rename')).map((e: any) => e.args)).toEqual([['a', 'Login, fixed']]);
	});

	test('the title row also renames by double-click, cancels on Escape, and has no pencil without onrename', async ({ h }) => {
		await mount(h);
		const title = h.stage.getByTestId('title');
		await title.getByRole('heading').dblclick();
		await title.getByRole('textbox').fill('Nope');
		await title.getByRole('textbox').press('Escape');
		await expect(title.getByRole('heading')).toHaveText('Fix the login bug');
		await h.mount('ChatTitle', {}, { props: { title: 'Read only' } });
		await expect(h.stage.getByRole('heading', { name: 'Read only' })).toBeVisible();
		await expect(h.stage.getByRole('button')).toHaveCount(0);
		await h.stage.getByRole('heading').dblclick();
		await expect(h.stage.getByRole('textbox')).toHaveCount(0);
	});

	test('fits a 320px column without horizontal overflow with a very long title', async ({ h }) => {
		await mount(h);
		await h.stage.evaluate((el: HTMLElement) => {
			el.querySelectorAll('.title, [role="heading"]').forEach((t) => (t.textContent = 'a very long conversation title '.repeat(10)));
		});
		const over = await h.stage.evaluate((el: HTMLElement) => el.scrollWidth > el.clientWidth + 1);
		expect(over).toBe(false);
	});
});
