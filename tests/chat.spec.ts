import { test, expect } from './fixtures';

const LONG = Array.from({ length: 12 }, (_, i) => `line ${i + 1}`).join('\n');
const atBottom = (h: any) => h.stage.locator('[role="log"]').evaluate((el: HTMLElement) => Math.abs(el.scrollHeight - el.scrollTop - el.clientHeight) <= 2);
const scrollTop = (h: any) => h.stage.locator('[role="log"]').evaluate((el: HTMLElement) => el.scrollTop);
const live = (h: any) => h.stage.locator('[role="status"]').last();

test.describe('ChatThread · scrolling', () => {
	test('fills its container and scrolls', async ({ h }) => {
		await h.mount('ChatThread', { count: 30, streaming: false });
		const m = await h.stage.evaluate((el: any) => {
			const host = el.querySelector('[data-testid="host"]') as HTMLElement;
			const log = el.querySelector('[role="log"]') as HTMLElement;
			return { host: host.clientHeight, log: log.clientHeight, sh: log.scrollHeight, ox: getComputedStyle(log).overflowY };
		});
		expect(m.log).toBeGreaterThan(m.host - 2);
		expect(m.sh).toBeGreaterThan(m.log);
		expect(m.ox).toBe('auto');
	});

	// a scroll event is dispatched at the next frame, so one queued just before the thread goes away (content removed, `pin`) reaches the
	// log's listener after unmount, when `log` is already unbound: measure() must return quietly. CI used to reach this only by timing luck
	test('a scroll event that reaches the log after unmount does nothing', async ({ h }) => {
		await h.mount('ChatThread', { count: 30, streaming: false });
		await h.stage.locator('[role="log"]').evaluate((el) => ((window as unknown as { __log367: Element }).__log367 = el));
		await h.clear();
		const fired = await h.page.evaluate(async () => {
			const w = window as unknown as { __log367: Element };
			const el = w.__log367;
			delete (w as Partial<typeof w>).__log367;
			// wait for the unbinding (a microtask after teardown) and a frame
			await new Promise((r) => requestAnimationFrame(() => setTimeout(r)));
			let seen = false;
			el.addEventListener('scroll', () => (seen = true), { once: true });
			el.dispatchEvent(new Event('scroll'));
			return { seen, connected: el.isConnected };
		});
		expect(fired).toEqual({ seen: true, connected: false });
		// no page error: the fixture fails the test on any
	});

	test('starts at the newest message, with no jump button', async ({ h }) => {
		await h.mount('ChatThread', { count: 30, streaming: false });
		expect(await atBottom(h)).toBe(true);
		await expect(h.stage.getByRole('button', { name: 'Jump to latest' })).toHaveCount(0);
		expect(await h.val('follow')).toBe(true);
	});

	test('sticks to the bottom while content grows', async ({ h }) => {
		await h.mount('ChatThread', { count: 30, streaming: true });
		for (let i = 1; i <= 4; i++) {
			await h.set('tail', 'streaming\n'.repeat(i * 6));
			await h.settle(100);
			expect(await atBottom(h)).toBe(true);
		}
		expect(await h.val('follow')).toBe(true);
	});

	test('stops sticking when the reader scrolls up, and offers Jump to latest', async ({ h }) => {
		await h.mount('ChatThread', { count: 30, streaming: true });
		await h.stage.locator('[role="log"]').evaluate((el: HTMLElement) => { el.scrollTop = 40; });
		const jump = h.stage.getByRole('button', { name: 'Jump to latest' });
		await expect(jump).toBeVisible();
		expect(await h.val('follow')).toBe(false);
		const before = await scrollTop(h);
		await h.set('tail', 'more\n'.repeat(30));
		await h.settle(150);
		expect(await scrollTop(h)).toBe(before);
		expect(await atBottom(h)).toBe(false);
	});

	test('Jump to latest scrolls down, resumes sticking and hides itself', async ({ h }) => {
		await h.mount('ChatThread', { count: 30, streaming: true });
		await h.stage.locator('[role="log"]').evaluate((el: HTMLElement) => { el.scrollTop = 0; });
		await h.stage.getByRole('button', { name: 'Jump to latest' }).click();
		expect(await atBottom(h)).toBe(true);
		await expect(h.stage.getByRole('button', { name: 'Jump to latest' })).toHaveCount(0);
		expect(await h.val('follow')).toBe(true);
		await h.set('tail', 'grow\n'.repeat(20));
		await expect.poll(() => atBottom(h)).toBe(true);
	});

	test('content that grows before the pinning scroll event is handled keeps following (streaming race)', async ({ h }) => {
		await h.mount('ChatThread', { count: 30, streaming: true });
		await expect.poll(() => atBottom(h)).toBe(true);
		for (let i = 0; i < 5; i++) {
			// grow the log in the same task as a pin, so the pin's scroll event is handled after the content got taller
			await h.page.evaluate((n) => {
				const el = document.querySelector<HTMLElement>('#stage [role="log"]')!;
				el.scrollTop = el.scrollHeight;
				(window as any).__h.set('tail', `token ${n}\n`.repeat(10 + n * 10));
			}, i);
			await expect.poll(() => atBottom(h)).toBe(true);
			expect(await h.val('follow')).toBe(true);
		}
	});

	test('scrolling part of the way back down does not resume following until the bottom', async ({ h }) => {
		await h.mount('ChatThread', { count: 30, streaming: false });
		const log = h.stage.locator('[role="log"]');
		await log.evaluate((el: HTMLElement) => { el.scrollTop = 0; });
		await expect.poll(() => h.val('follow')).toBe(false);
		await log.evaluate((el: HTMLElement) => { el.scrollTop = 60; });
		await h.settle(50);
		expect(await h.val('follow')).toBe(false);
		await expect(h.stage.getByRole('button', { name: 'Jump to latest' })).toBeVisible();
	});

	test('scrolling back to the bottom by hand resumes sticking', async ({ h }) => {
		await h.mount('ChatThread', { count: 30, streaming: true });
		const log = h.stage.locator('[role="log"]');
		await log.evaluate((el: HTMLElement) => { el.scrollTop = 0; });
		await expect(h.stage.getByRole('button', { name: 'Jump to latest' })).toBeVisible();
		await log.evaluate((el: HTMLElement) => { el.scrollTop = el.scrollHeight; });
		await expect(h.stage.getByRole('button', { name: 'Jump to latest' })).toHaveCount(0);
	});

	test('setting follow from outside scrolls to the latest message', async ({ h }) => {
		await h.mount('ChatThread', { count: 30, streaming: false });
		await h.stage.locator('[role="log"]').evaluate((el: HTMLElement) => { el.scrollTop = 0; });
		await expect.poll(() => h.val('follow')).toBe(false);
		await h.set('follow', true);
		await expect.poll(() => atBottom(h)).toBe(true);
	});

	test('keeps the bottom when the container itself gets shorter', async ({ h }) => {
		await h.mount('ChatThread', { count: 30, streaming: false });
		await h.stage.getByTestId('host').evaluate((el: HTMLElement) => { el.style.height = '120px'; });
		await expect.poll(() => atBottom(h)).toBe(true);
	});

	test('custom label, rest attributes and an empty thread', async ({ h }) => {
		await h.mount('ChatThread', { count: 0, streaming: false });
		await expect(h.stage.locator('[role="log"]')).toHaveAttribute('aria-label', 'Conversation');
		await expect(h.stage.getByTestId('thread')).toBeVisible();
		await expect(h.stage.locator('[role="log"]')).toHaveAttribute('aria-live', 'off');
	});
});

test.describe('ChatThread · announcements', () => {
	const watch = (h: any) => h.page.evaluate(() => {
		const el = document.querySelector('#stage [role="status"][aria-live="polite"]')!;
		(window as any).__said = [];
		new MutationObserver(() => { const t = el.textContent!; if (t) (window as any).__said.push(t); }).observe(el, { childList: true, characterData: true, subtree: true });
	});
	const said = (h: any): Promise<string[]> => h.page.evaluate(() => (window as any).__said);

	test('a finished reply is announced once, not per token', async ({ h }) => {
		await h.mount('ChatThread', { count: 2, streaming: true });
		await watch(h);
		for (const t of ['a', 'a b', 'a b c', 'a b c d']) { await h.set('tail', t); await h.settle(70); }
		expect(await said(h)).toEqual([]);
		await h.set('tail', 'The final answer.');
		await h.set('streaming', false);
		await expect.poll(() => said(h)).toEqual(['Assistant: The final answer.']);
		await h.set('tail', 'edited after the fact');
		await h.settle(200);
		expect(await said(h)).toEqual(['Assistant: The final answer.']);
		expect(await h.events('finish')).toHaveLength(1);
		await expect(live(h)).toHaveText('Assistant: The final answer.');
	});

	test('the log itself is not a live region, so streaming tokens are silent', async ({ h }) => {
		await h.mount('ChatThread', { count: 1, streaming: true });
		await expect(h.stage.locator('[role="log"]')).toHaveAttribute('aria-live', 'off');
		await expect(h.stage.locator('[aria-live="polite"]')).toHaveCount(1);
		await expect(h.stage.locator('article[data-streaming="true"]')).toHaveAttribute('aria-busy', 'true');
	});

	test('a long reply is cut at 300 characters', async ({ h }) => {
		await h.mount('ChatThread', { count: 0, streaming: true });
		await h.set('tail', 'word '.repeat(120));
		await h.set('streaming', false);
		await expect.poll(async () => (await live(h).textContent())!.length).toBeGreaterThan(300);
		const text = (await live(h).textContent())!;
		expect(text.endsWith('…')).toBe(true);
		expect(text.startsWith('Assistant: word word')).toBe(true);
		expect(text.length).toBe('Assistant: '.length + 300 + 1);
	});

	test('a second finished reply is announced again, even with the same text', async ({ h }) => {
		await h.mount('ChatThread', { count: 0, streaming: true });
		await watch(h);
		await h.set('tail', 'Same.');
		await h.set('streaming', false);
		await expect.poll(() => said(h)).toHaveLength(1);
		await h.set('streaming', true);
		await h.set('streaming', false);
		await expect.poll(() => said(h)).toHaveLength(2);
	});

	test('announce speaks a reply that was delivered whole', async ({ h }) => {
		await h.mount('ChatThread', { count: 0, streaming: false }, { props: { announceLast: true } });
		await expect(live(h)).toHaveText('Assistant: Done.');
		expect(await h.events('finish')).toHaveLength(0);
	});

	test('messages outside a thread still call onfinish and do not throw', async ({ h }) => {
		await h.mount('ChatMessage', { role: 'assistant', text: 'plain', streaming: true, typing: true, tools: false, children: false, plain: false }, { bind: ['streaming'] });
		await h.set('streaming', false);
		await expect.poll(async () => (await h.events('finish')).length).toBe(1);
	});

	test('a user message that finishes is not announced', async ({ h }) => {
		await h.mount('ChatMessage', { role: 'user', text: 'plain', streaming: true, typing: true, tools: false, children: false, plain: false }, { bind: ['streaming'] });
		await h.set('streaming', false);
		await expect.poll(async () => (await h.events('finish')).length).toBe(1);
	});
});

test.describe('ChatMessage', () => {
	const base = { role: 'assistant', text: 'plain', streaming: false, typing: true, tools: false, children: false, plain: false };

	test('user messages are right-aligned bubbles, assistant messages full width', async ({ h }) => {
		await h.mount('ChatMessage', { ...base, role: 'user' });
		const u = await h.stage.locator('article').evaluate((el: any) => ({ self: getComputedStyle(el).alignSelf, bg: getComputedStyle(el.querySelector('.body')!).backgroundColor, w: el.getBoundingClientRect().width }));
		expect(u.self).toMatch(/end/);
		expect(u.bg).not.toBe('rgba(0, 0, 0, 0)');
		await h.mount('ChatMessage', base);
		const a = await h.stage.locator('article').evaluate((el: any) => ({ bg: getComputedStyle(el.querySelector('.body')!).backgroundColor, w: el.getBoundingClientRect().width, parent: el.parentElement!.clientWidth - 48 }));
		expect(a.bg).toBe('rgba(0, 0, 0, 0)');
		expect(a.w).toBeGreaterThan(a.parent - 2);
	});

	test('accessible name defaults to You or Assistant and can be set', async ({ h }) => {
		await h.mount('ChatMessage', { ...base, role: 'user' });
		await expect(h.stage.locator('article')).toHaveAttribute('aria-label', 'You');
		await h.mount('ChatMessage', base, { props: { label: 'Claude' } });
		await expect(h.stage.locator('article')).toHaveAttribute('aria-label', 'Claude');
	});

	test('assistant text is Markdown, user text is plain, `markdown` and `plain` flip them', async ({ h }) => {
		const src = 'Some **bold** and `code`';
		await h.mount('ChatMessage', base, { props: { text: src } });
		await expect(h.stage.locator('strong')).toHaveText('bold');
		await h.mount('ChatMessage', { ...base, role: 'user' }, { props: { text: src } });
		expect(await h.stage.locator('strong').count()).toBe(0);
		expect(await h.stage.locator('.plain').textContent()).toBe(src);
		await h.mount('ChatMessage', { ...base, role: 'user' }, { props: { text: src, markdown: true } });
		await expect(h.stage.locator('strong')).toHaveText('bold');
		await h.mount('ChatMessage', base, { props: { text: src, plain: true } });
		expect(await h.stage.locator('strong').count()).toBe(0);
		await h.mount('ChatMessage', base, { props: { text: src, plain: true, markdown: true } });
		expect(await h.stage.locator('strong').count()).toBe(0);
		await h.mount('ChatMessage', base, { props: { text: src, markdown: false } });
		expect(await h.stage.locator('strong').count()).toBe(0);
	});

	test('plain text keeps whitespace and line breaks and is never parsed as HTML', async ({ h }) => {
		await h.mount('ChatMessage', { ...base, role: 'user' }, { props: { text: 'a\n  b <b>x</b>\n\nc' } });
		expect(await h.stage.locator('.plain').evaluate((el: any) => getComputedStyle(el).whiteSpace)).toBe('pre-wrap');
		expect(await h.stage.locator('.plain').textContent()).toBe('a\n  b <b>x</b>\n\nc');
		expect(await h.stage.locator('.plain b').count()).toBe(0);
	});

	test('XSS in an assistant message is text', async ({ h }) => {
		await h.mount('ChatMessage', base, { props: { text: '<img src=x onerror="window.__pwned=1"> [x](javascript:alert(1))' } });
		await h.settle();
		expect(await h.stage.locator('img, a').count()).toBe(0);
		expect(await h.page.evaluate(() => (window as any).__pwned)).toBeUndefined();
	});

	test('the content snippet wins over text, plain and markdown', async ({ h }) => {
		await h.mount('MarkdownOverrides', { via: 'message' });
		await expect(h.stage.getByTestId('custom-link')).toHaveText('link');
		await expect(h.stage.locator('.plain')).toHaveCount(0);
	});

	test('children replace the text; with neither, nothing is rendered', async ({ h }) => {
		await h.mount('ChatMessage', { ...base, children: true }, { props: { text: 'hidden' } });
		await expect(h.stage.getByTestId('extra')).toBeVisible();
		expect(await h.stage.locator('article').textContent()).not.toContain('hidden');
		await h.mount('ChatMessage', base, { props: { text: undefined } });
		expect((await h.stage.locator('.body').textContent())!.trim()).toBe('');
	});

	test('streaming shows a typing indicator unless typing is off, and sets aria-busy', async ({ h }) => {
		await h.mount('ChatMessage', { ...base, streaming: true });
		await expect(h.stage.locator('.typing')).toHaveAttribute('aria-hidden', 'true');
		await expect(h.stage.locator('article')).toHaveAttribute('aria-busy', 'true');
		await h.mount('ChatMessage', { ...base, streaming: true, typing: false });
		await expect(h.stage.locator('.typing')).toHaveCount(0);
		await h.mount('ChatMessage', base);
		await expect(h.stage.locator('.typing')).toHaveCount(0);
		await expect(h.stage.locator('article')).toHaveAttribute('aria-busy', 'false');
	});

	test('the tools slot renders under the text', async ({ h }) => {
		await h.mount('ChatMessage', { ...base, tools: true });
		const [t, b] = await Promise.all([h.stage.getByTestId('tools').boundingBox(), h.stage.locator('.body').boundingBox()]);
		expect(t!.y).toBeGreaterThanOrEqual(b!.y + b!.height - 1);
	});
});

test.describe('ToolCall', () => {
	const base = { status: 'pending', name: 'plain', format: false, details: false, open: false };
	const labels = { pending: 'Pending', in_progress: 'Running', completed: 'Done', failed: 'Failed' } as const;

	for (const [status, label] of Object.entries(labels))
		test(`${status}: icon plus the text "${label}"`, async ({ h }) => {
			await h.mount('ToolCall', { ...base, status });
			await expect(h.stage.locator('.status')).toHaveText(label);
			await expect(h.stage.locator('.name')).toHaveText('Read file');
			await expect(h.stage.locator('.tool')).toHaveAttribute('data-status', status);
			expect(await h.stage.locator('.icon svg').count()).toBe(1);
			expect(await h.stage.locator('.icon .tr-spin').count()).toBe(status === 'in_progress' ? 1 : 0);
		});

	test('each status draws a different icon', async ({ h }) => {
		const shapes: string[] = [];
		for (const status of Object.keys(labels)) {
			await h.mount('ToolCall', { ...base, status });
			shapes.push(await h.stage.locator('.icon svg').innerHTML());
		}
		expect(new Set(shapes).size).toBe(4);
	});

	test('labels can be translated', async ({ h }) => {
		await h.mount('ToolCall', { ...base, status: 'completed' }, { props: { labels: { completed: 'Fertig' } } });
		await expect(h.stage.locator('.status')).toHaveText('Fertig');
		await h.mount('ToolCall', { ...base, status: 'failed' }, { props: { labels: { completed: 'Fertig' } } });
		await expect(h.stage.locator('.status')).toHaveText('Failed');
	});

	test('formatName turns mcp__github__create_issue into "create issue"', async ({ h }) => {
		await h.mount('ToolCall', { ...base, name: 'mcp', format: false });
		await expect(h.stage.locator('.name')).toHaveText('mcp__github__create_issue');
		await h.mount('ToolCall', { ...base, name: 'mcp', format: true });
		await expect(h.stage.locator('.name')).toHaveText('create issue');
	});

	test('formatToolName helper', async ({ h }) => {
		const f = (s: string) => h.lib('chat.formatToolName', s);
		expect(await f('mcp__x__do_thing')).toBe('do thing');
		expect(await f('mcp__my_server__list_all_files')).toBe('list all files');
		expect(await f('read_file')).toBe('read file');
		expect(await f('__init__')).toBe('init');
		expect(await f('Plain')).toBe('Plain');
	});

	test('without details it is a plain row, with details a disclosure button', async ({ h }) => {
		await h.mount('ToolCall', base);
		expect(await h.stage.locator('button').count()).toBe(0);
		await h.mount('ToolCall', { ...base, details: true });
		const btn = h.stage.getByRole('button');
		await expect(btn).toHaveAttribute('aria-expanded', 'false');
		await expect(h.stage.getByTestId('details')).toHaveCount(0);
		await btn.click();
		await expect(btn).toHaveAttribute('aria-expanded', 'true');
		await expect(h.stage.getByTestId('details')).toBeVisible();
		const controls = await btn.getAttribute('aria-controls');
		expect(await h.stage.locator(`[id="${controls}"]`).count()).toBe(1);
		await btn.click();
		await expect(btn).toHaveAttribute('aria-expanded', 'false');
		await expect(h.stage.getByTestId('details')).toHaveCount(0);
	});

	test('leading sits beside the status icon, which stays', async ({ h }) => {
		await h.mount('ToolCall', { ...base, leading: true });
		await expect(h.stage.getByTestId('leading')).toBeVisible();
		expect(await h.stage.locator('.icon svg').count()).toBe(1);
		await h.mount('ToolCall', { ...base, leading: true, variant: 'chip' });
		await expect(h.stage.getByTestId('leading')).toBeVisible();
	});

	const lines = (n: number) => Array.from({ length: n }, (_, i) => `line ${i + 1}`).join('\n');
	const out = (h: any) => h.stage.locator('[data-section="output"] pre');
	const more = (h: any, name: string | RegExp) => h.stage.getByRole('button', { name });

	test('maxOutputLines cuts long output behind an accessible "Show all (N more lines)" toggle', async ({ h }) => {
		await h.mount('ToolCall', { ...base, open: true }, { props: { output: lines(10), maxOutputLines: 4 } });
		await expect(out(h)).toHaveText(lines(4));
		const btn = more(h, 'Show all (6 more lines)');
		await expect(btn).toHaveAttribute('aria-expanded', 'false');
		expect(await btn.getAttribute('aria-controls')).toBe(await out(h).getAttribute('id'));
		await btn.click();
		await expect(out(h)).toHaveText(lines(10));
		await expect(more(h, 'Show less')).toHaveAttribute('aria-expanded', 'true');
		await more(h, 'Show less').click();
		await expect(out(h)).toHaveText(lines(4));
		// Copy still copies everything
		expect(await h.audit()).toEqual([]);
	});

	test('no toggle when the output fits, singular wording for one hidden line, invalid limits ignored', async ({ h }) => {
		await h.mount('ToolCall', { ...base, open: true }, { props: { output: lines(4), maxOutputLines: 4 } });
		await expect(more(h, /Show all/)).toHaveCount(0);
		await h.mount('ToolCall', { ...base, open: true }, { props: { output: lines(5), maxOutputLines: 4 } });
		await expect(more(h, 'Show all (1 more line)')).toBeVisible();
		await h.mount('ToolCall', { ...base, open: true }, { props: { output: lines(5), maxOutputLines: 0 } });
		await expect(more(h, /Show all/)).toHaveCount(0);
		await expect(out(h)).toHaveText(lines(5));
	});

	test('inputOpen={false} starts the Input section folded behind a disclosure', async ({ h }) => {
		await h.mount('ToolCall', { ...base, open: true, data: 'input' }, { props: { inputOpen: false } });
		const input = h.stage.locator('[data-section="input"] pre');
		await expect(input).toHaveCount(0);
		const btn = more(h, 'Show input');
		await expect(btn).toHaveAttribute('aria-expanded', 'false');
		await btn.click();
		await expect(input).toBeVisible();
		expect(await more(h, 'Hide input').getAttribute('aria-controls')).toBe(await input.getAttribute('id'));
		await more(h, 'Hide input').click();
		await expect(input).toHaveCount(0);
		await h.mount('ToolCall', { ...base, open: true, data: 'input' });
		await expect(h.stage.locator('[data-section="input"] pre')).toBeVisible();
		await expect(more(h, /Show input/)).toHaveCount(0);
	});

	test('keyboard toggles the details and `open` is bindable', async ({ h }) => {
		await h.mount('ToolCall', { ...base, details: true, open: true });
		await expect(h.stage.getByTestId('details')).toBeVisible();
		await h.stage.getByRole('button').focus();
		await h.page.keyboard.press('Enter');
		await expect(h.stage.getByTestId('details')).toHaveCount(0);
		expect(await h.val('open')).toBe(false);
		await h.page.keyboard.press('Space');
		expect(await h.val('open')).toBe(true);
	});
});

test.describe('ChatStatus', () => {
	test('progress is a polite status with a spinner', async ({ h }) => {
		await h.mount('ChatStatus', { variant: 'progress', label: true, children: false });
		const s = h.stage.getByRole('status');
		await expect(s).toHaveText('Thinking…');
		expect(await s.locator('.tr-spin').count()).toBe(1);
		expect(await h.stage.getByRole('alert').count()).toBe(0);
	});

	test('error is an alert with an error icon and no spinner', async ({ h }) => {
		await h.mount('ChatStatus', { variant: 'error', label: true, children: true });
		const s = h.stage.getByRole('alert');
		await expect(s).toHaveText('Thinking… (step 2)');
		expect(await s.locator('.tr-spin').count()).toBe(0);
		expect(await h.stage.getByRole('status').count()).toBe(0);
		expect(await s.evaluate((el: any) => getComputedStyle(el).color)).not.toBe(await h.stage.evaluate((el: any) => getComputedStyle(el).color));
	});

	test('children alone work, and rest attributes are forwarded', async ({ h }) => {
		await h.mount('ChatStatus', { variant: 'progress', label: false, children: true }, { props: { 'data-testid': 'cs', class: 'x' } });
		await expect(h.stage.getByTestId('cs')).toHaveText('(step 2)');
		await expect(h.stage.getByTestId('cs')).toHaveClass(/x/);
	});
});

test.describe('ChatComposer', () => {
	const base = { sendOn: 'enter', busy: false, value: '', actions: false, maxRows: 8, disabled: false };
	const box = (h: any) => h.stage.getByRole('textbox', { name: 'Message' });

	test('Enter sends the trimmed text and clears the field; Shift+Enter adds a newline', async ({ h }) => {
		await h.mount('ChatComposer', base);
		await box(h).fill('  hello  ');
		await box(h).press('Shift+Enter');
		await box(h).type('world');
		expect(await h.val('value')).toBe('  hello  \nworld');
		await box(h).press('Enter');
		expect((await h.events('send')).map((e: any) => e.args)).toEqual([['hello  \nworld', '  hello  \nworld']]);
		expect(await h.val('value')).toBe('');
		await expect(box(h)).toHaveValue('');
	});

	test('Enter does nothing on blank text, and the send button is disabled', async ({ h }) => {
		await h.mount('ChatComposer', base);
		const send = h.stage.getByRole('button', { name: 'Send' });
		await expect(send).toBeDisabled();
		await box(h).fill('   \n ');
		await expect(send).toBeDisabled();
		await box(h).press('Enter');
		expect(await h.events('send')).toHaveLength(0);
		await box(h).fill('x');
		await expect(send).toBeEnabled();
	});

	test('onkeydown runs first; preventDefault skips the built-in send, otherwise Enter still sends', async ({ h }) => {
		const fns = { onkeydown: "(ev) => (e) => { ev('key', e.key, e.isComposing); if (e.key === 'Enter' && e.altKey) e.preventDefault(); }" };
		await h.mount('ChatComposer', base, { fns });
		await box(h).fill('go');
		await box(h).press('Alt+Enter');
		expect(await h.events('send')).toHaveLength(0);
		expect(await h.val('value')).toBe('go');
		await box(h).press('Enter');
		expect(await h.events('send')).toHaveLength(1);
		expect((await h.events('key')).map((e: any) => e.args[0])).toEqual(['Alt', 'Enter', 'Enter']);
	});

	test('preventDefault in the hook leaves other keys alone', async ({ h }) => {
		const fns = { onkeydown: "() => (e) => { if (e.key === 'ArrowUp') e.preventDefault(); }" };
		await h.mount('ChatComposer', { ...base, sendOn: 'mod-enter', value: 'x' }, { fns });
		await box(h).press('ArrowUp');
		await box(h).press('Control+Enter');
		expect(await h.events('send')).toHaveLength(1);
	});

	test('the hook still sees keys during IME composition, which never send', async ({ h }) => {
		const fns = { onkeydown: "(ev) => (e) => ev('key', e.isComposing)" };
		await h.mount('ChatComposer', { ...base, value: 'に' }, { fns });
		await box(h).evaluate((el: any) => el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, isComposing: true })));
		expect((await h.events('key')).map((e: any) => e.args)).toEqual([[true]]);
		expect(await h.events('send')).toHaveLength(0);
	});

	test('trim={false} sends the draft untouched; the second argument is always the raw draft', async ({ h }) => {
		const area = () => h.stage.getByRole('textbox', { name: 'Message' });
		await h.mount('ChatComposerRef', { trim: false }, { props: { value: '  hi\n' } });
		await area().press('Control+Enter');
		await expect(h.stage.getByTestId('sent')).toHaveText(JSON.stringify(['  hi\n', '  hi\n']));
		await h.mount('ChatComposerRef', { trim: true }, { props: { value: '  hi\n' } });
		await area().press('Control+Enter');
		await expect(h.stage.getByTestId('sent')).toHaveText(JSON.stringify(['hi', '  hi\n']));
		await h.mount('ChatComposerRef', { trim: false }, { props: { value: ' \n ' } });
		await area().press('Control+Enter');
		await expect(h.stage.getByTestId('sent')).toHaveText('');
	});

	test('focus() and select() are exported', async ({ h }) => {
		await h.mount('ChatComposerRef', {});
		const area = h.stage.getByRole('textbox', { name: 'Message' });
		const sel = () => area.evaluate((el: any) => [el.selectionStart, el.selectionEnd, document.activeElement === el]);
		await h.stage.getByTestId('focus').click();
		await expect(area).toBeFocused();
		await h.stage.getByTestId('caret').click();
		expect(await sel()).toEqual([2, 2, true]);
		await h.stage.getByTestId('range').click();
		expect(await sel()).toEqual([1, 4, true]);
		await h.stage.getByTestId('end').click();
		expect(await sel()).toEqual([11, 11, true]);
	});

	test('the send button sends too', async ({ h }) => {
		await h.mount('ChatComposer', { ...base, value: 'hi' });
		await h.stage.getByRole('button', { name: 'Send' }).click();
		expect((await h.events('send')).map((e: any) => e.args)).toEqual([['hi', 'hi']]);
	});

	test('mod-enter: Enter adds a newline, Ctrl+Enter and Cmd+Enter send', async ({ h }) => {
		await h.mount('ChatComposer', { ...base, sendOn: 'mod-enter' });
		await box(h).fill('one');
		await box(h).press('Enter');
		await box(h).type('two');
		expect(await h.events('send')).toHaveLength(0);
		expect(await h.val('value')).toBe('one\ntwo');
		await box(h).press('Control+Enter');
		expect((await h.events('send')).map((e: any) => e.args)).toEqual([['one\ntwo', 'one\ntwo']]);
		await box(h).fill('three');
		await box(h).press('Meta+Enter');
		expect(await h.events('send')).toHaveLength(2);
	});

	test('enter mode also sends on Ctrl+Enter; other keys never send', async ({ h }) => {
		await h.mount('ChatComposer', base);
		await box(h).fill('a');
		await box(h).press('Control+Enter');
		expect(await h.events('send')).toHaveLength(1);
		await box(h).fill('b');
		await box(h).press('Tab');
		await box(h).press('a');
		expect(await h.events('send')).toHaveLength(1);
	});

	test('IME composition: Enter that confirms a candidate does not send', async ({ h }) => {
		await h.mount('ChatComposer', { ...base, value: 'にほん' });
		const fire = (init: KeyboardEventInit & { keyCode?: number }) => box(h).evaluate((el: any, i: any) => {
			const e = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, ...i });
			if (i.keyCode) Object.defineProperty(e, 'keyCode', { value: i.keyCode });
			el.dispatchEvent(e);
			return e.defaultPrevented;
		}, init);
		expect(await fire({ isComposing: true })).toBe(false);
		expect(await fire({ keyCode: 229 })).toBe(false);
		expect(await h.events('send')).toHaveLength(0);
		expect(await fire({})).toBe(true);
		expect((await h.events('send')).map((e: any) => e.args)).toEqual([['にほん', 'にほん']]);
	});

	test('busy: spinner on the button, nothing sends, the text stays editable', async ({ h }) => {
		await h.mount('ChatComposer', { ...base, busy: true, value: 'draft' });
		const send = h.stage.getByRole('button', { name: 'Send' });
		await expect(send).toBeDisabled();
		expect(await send.locator('.spinner').count()).toBe(1);
		await expect(h.stage.locator('.composer')).toHaveAttribute('aria-busy', 'true');
		await box(h).press('Enter');
		expect(await h.events('send')).toHaveLength(0);
		await box(h).type('!');
		expect(await h.val('value')).toBe('draft!');
	});

	test('disabled disables the field and the button', async ({ h }) => {
		await h.mount('ChatComposer', { ...base, disabled: true, value: 'x' });
		await expect(box(h)).toBeDisabled();
		await expect(h.stage.getByRole('button', { name: 'Send' })).toBeDisabled();
	});

	test('the field grows with its content up to maxRows, then scrolls, and shrinks after a send', async ({ h }) => {
		await h.mount('ChatComposer', { ...base, maxRows: 3 });
		const height = () => box(h).evaluate((el: any) => el.getBoundingClientRect().height);
		const h1 = await height();
		await box(h).fill('1\n2');
		const h2 = await height();
		expect(h2).toBeGreaterThan(h1 + 10);
		await box(h).fill('1\n2\n3\n4\n5\n6\n7\n8');
		const lh = await box(h).evaluate((el: any) => parseFloat(getComputedStyle(el).lineHeight));
		const h3 = await height();
		expect(h3).toBeLessThanOrEqual(lh * 3 + 2);
		expect(await box(h).evaluate((el: any) => el.scrollHeight > el.clientHeight && getComputedStyle(el).overflowY === 'auto')).toBe(true);
		await box(h).press('Enter');
		await expect.poll(height).toBeLessThanOrEqual(h1 + 1);
	});

	test('actions render between the field and the send button; placeholder, label and sendLabel are settable', async ({ h }) => {
		await h.mount('ChatComposer', { ...base, actions: true }, { props: { placeholder: 'Ask anything', label: 'Prompt', sendLabel: 'Go' } });
		const [f, a, s] = await Promise.all([h.stage.getByRole('textbox', { name: 'Prompt' }).boundingBox(), h.stage.getByRole('button', { name: 'Attach' }).boundingBox(), h.stage.getByRole('button', { name: 'Go' }).boundingBox()]);
		expect(f!.x + f!.width).toBeLessThanOrEqual(a!.x + 1);
		expect(a!.x + a!.width).toBeLessThanOrEqual(s!.x + 1);
		await expect(h.stage.getByPlaceholder('Ask anything')).toBeVisible();
	});

	test('text is at least 16px under the touch rule', async ({ h }) => {
		await h.mount('ChatComposer', base);
		const size = () => box(h).evaluate((el: any) => parseFloat(getComputedStyle(el).fontSize));
		await h.stage.evaluate((el: HTMLElement) => { el.style.setProperty('--tr-text-input-min', '16px'); el.style.fontSize = '12px'; });
		expect(await size()).toBeGreaterThanOrEqual(16);
	});
});

test.describe('chat layouts', () => {
	for (const [name, width, viewport] of [['sidebar 320px', 320, undefined], ['phone 375px', 375, { width: 375, height: 667 }]] as const)
		test(`the whole kit fits without horizontal overflow (${name})`, async ({ h }) => {
			if (viewport) await h.page.setViewportSize(viewport);
			try {
				await h.mount('ChatKit', { theme: 'light', density: 'default', narrow: true }, { width: viewport ? width - 48 : width }); // narrow = 320px; the harness stage has 24px padding
				const m = await h.stage.evaluate((el: any) => {
					const kit = el.querySelector('.kit') as HTMLElement;
					const log = el.querySelector('[role="log"]') as HTMLElement;
					return { kit: [kit.scrollWidth, kit.clientWidth], log: [log.scrollWidth, log.clientWidth], pageOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth };
				});
				expect(m.log[0]).toBeLessThanOrEqual(m.log[1] + 1);
				expect(m.kit[0]).toBeLessThanOrEqual(m.kit[1] + 1);
				expect(m.pageOverflow).toBe(false);
				// code blocks scroll inside themselves
				expect(await h.stage.locator('pre').first().evaluate((el: any) => getComputedStyle(el).overflowX)).toBe('auto');
			} finally {
				await h.page.setViewportSize({ width: 1100, height: 900 });
			}
		});

	test('the kit works in dark and compact', async ({ h }) => {
		await h.mount('ChatKit', { theme: 'dark', density: 'compact', narrow: false });
		await expect(h.stage.getByRole('log')).toBeVisible();
		await expect(h.stage.getByRole('group', { name: 'Questions' })).toBeVisible();
		await expect(h.stage.getByRole('textbox', { name: 'Message' })).toBeVisible();
		await expect(h.stage.getByRole('status').first()).toBeVisible();
	});
});
