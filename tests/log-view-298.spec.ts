import { test, expect, type Harness } from './fixtures';

// #298: LogView, a compact log viewer (CI output): error/warning lines, ANSI colours, wrap, tail, copy, virtualization; and Markdown log fences.

const CI = { sample: 'ci', title: false, lineNumbers: false, wrap: false, ansi: 'render', tail: 'none', copy: true, labels: false };
const mount = (h: Harness, combo: Record<string, unknown> = {}, props: Record<string, unknown> = {}) => h.mount('LogView', { ...CI, ...combo }, { props });
const lines = (h: Harness) => h.stage.locator('.tr-log .line');
const body = (h: Harness) => h.stage.locator('.tr-log .body');
const many = (n: number) => Array.from({ length: n }, (_, i) => `line ${i + 1}: ${(i + 1) % 50 ? 'ok, step done' : 'error: step failed'}`).join('\n');
const stubClipboard = (h: Harness) => h.page.evaluate(() => {
	(window as any).__copied = [];
	Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => { (window as any).__copied.push(t); } } });
});

test.describe('LogView · rendering', () => {
	test('one monospace row per line, no header, a floating copy button, the trailing newline ignored', async ({ h }) => {
		await mount(h, {}, { text: 'one\ntwo\r\nthree\n' });
		await expect(lines(h)).toHaveText(['one', 'two', 'three']);
		const root = h.stage.getByTestId('log');
		expect(await root.evaluate((el) => getComputedStyle(el).fontFamily)).toMatch(/mono/i);
		await expect(root.locator('.head')).toHaveCount(0);
		await expect(root.locator('.float').getByRole('button', { name: 'Copy log' })).toBeVisible();
		await expect(root.locator('.num')).toHaveCount(0);
		expect(await h.audit()).toEqual([]);
	});

	test('a title adds a header that names the scrolling area; copy can be turned off', async ({ h }) => {
		await mount(h, { sample: 'long', title: true });
		const head = h.stage.locator('.head');
		await expect(head).toContainText('Build log');
		await expect(head.getByRole('button', { name: 'Copy log' })).toBeVisible();
		await expect(h.stage.getByRole('region', { name: 'Build log' })).toBeVisible();
		await mount(h, { copy: false });
		await expect(h.stage.getByRole('button')).toHaveCount(0);
		await mount(h, { copy: false, title: true });
		await expect(h.stage.locator('.head')).toContainText('Build log');
		await expect(h.stage.getByRole('button')).toHaveCount(0);
	});

	test('class and rest attributes reach the root', async ({ h }) => {
		await mount(h, {}, { class: 'extra', id: 'the-log' });
		await expect(h.stage.locator('#the-log')).toHaveClass(/tr-log.*extra/);
	});
});

test.describe('LogView · line numbers', () => {
	test('numbers sit in a hidden-from-AT gutter sized by the digit count', async ({ h }) => {
		await mount(h, { lineNumbers: true });
		const nums = h.stage.locator('.num');
		await expect(nums).toHaveCount(11);
		await expect(nums.first()).toHaveText('1');
		await expect(nums.last()).toHaveText('11');
		await expect(nums.first()).toHaveAttribute('aria-hidden', 'true');
		await expect(h.stage.getByTestId('log')).toHaveAttribute('data-digits', '2');
		await mount(h, { lineNumbers: true, sample: 'long' });
		await expect(h.stage.getByTestId('log')).toHaveAttribute('data-digits', '3');
		const w = await h.stage.locator('.num').first().evaluate((el) => el.getBoundingClientRect().width);
		const w3 = await h.stage.locator('.num').nth(150).evaluate((el) => el.getBoundingClientRect().width);
		expect(Math.abs(w - w3)).toBeLessThan(0.5); // one column width for 1 and 151
	});
});

test.describe('LogView · error and warning lines', () => {
	test('default patterns: tinted lines with a gutter marker and an announced prefix', async ({ h }) => {
		await mount(h);
		const levels = await lines(h).evaluateAll((els) => els.map((e) => e.getAttribute('data-level')));
		expect(levels).toEqual([null, null, 'warning', null, null, null, 'error', 'error', null, 'error', null]);
		const err = lines(h).nth(6);
		await expect(err.locator('.tr-visually-hidden')).toHaveText('Error: ');
		await expect(lines(h).nth(2).locator('.tr-visually-hidden')).toHaveText('Warning: ');
		expect(await err.textContent()).toBe('Error:  ✘ src/b.test.ts > adds numbers');
		const style = (i: number) => lines(h).nth(i).evaluate((el) => { const s = getComputedStyle(el); return { bg: s.backgroundColor, mark: s.borderInlineStartColor, w: s.borderInlineStartWidth }; });
		const [plain, warn, error] = [await style(0), await style(2), await style(6)];
		expect(error.bg).not.toBe(plain.bg);
		expect(warn.bg).not.toBe(plain.bg);
		expect(error.bg).not.toBe(warn.bg);
		expect(error.mark).not.toBe(warn.mark);
		expect(error.w).toBe('3px');
		expect(plain.mark).toBe('rgba(0, 0, 0, 0)');
		// the prefix is not part of a mouse selection
		expect(await err.locator('.pre').evaluate((el) => getComputedStyle(el).userSelect)).toBe('none');
	});

	test('custom patterns, a /g pattern on every line, and false turning a level off', async ({ h }) => {
		await mount(h, {}, { text: 'BOOM one\nBOOM two\ncareful\nerror here', errorPattern: /BOOM/g, warningPattern: /careful/ });
		expect(await lines(h).evaluateAll((els) => els.map((e) => e.getAttribute('data-level')))).toEqual(['error', 'error', 'warning', null]);
		await mount(h, {}, { errorPattern: false, warningPattern: false });
		await expect(h.stage.locator('.line[data-level]')).toHaveCount(0);
		await expect(h.stage.locator('.tr-log .tr-visually-hidden.pre')).toHaveCount(0);
	});
});

test.describe('LogView · ANSI', () => {
	test('render: SGR colours and attributes become classed spans, other sequences vanish', async ({ h }) => {
		await mount(h, { sample: 'ansi' });
		const root = h.stage.getByTestId('log');
		expect(await root.textContent()).not.toMatch(/\u001b|\[0m|title/);
		await expect(root.locator('span.b').first()).toHaveText('$ cargo build');
		await expect(root.locator('span.fg2')).toHaveText('   Compiling');
		await expect(root.locator('span.fg1.b')).toHaveText('error[E0308]');
		await expect(root.locator('span.fg6')).toHaveText('info');
		await expect(root.locator('span.d')).toHaveText('dim');
		await expect(root.locator('span.u')).toHaveText('underlined');
		await expect(root.locator('span.i')).toHaveText('italic');
		await expect(root.locator('span.fg8')).toHaveText('grey');
		await expect(root.locator('span.bg4')).toHaveText('blue background');
		await expect(lines(h).last()).toContainText('done');
		// colours come from theme tokens
		const red = await root.locator('span.fg1').evaluate((el) => getComputedStyle(el).color);
		const danger = await root.evaluate((el) => { const p = document.createElement('i'); p.style.color = 'var(--tr-danger)'; el.append(p); const c = getComputedStyle(p).color; p.remove(); return c; });
		expect(red).toBe(danger);
		expect(await root.locator('span.b').first().evaluate((el) => getComputedStyle(el).fontWeight)).toBe('700');
		// the levels look at the text without the sequences
		expect(await lines(h).evaluateAll((els) => els.map((e) => e.getAttribute('data-level')))).toEqual([null, null, 'warning', 'error', null]);
	});

	test('strip: no styled spans, same text', async ({ h }) => {
		await mount(h, { sample: 'ansi', ansi: 'strip' });
		const root = h.stage.getByTestId('log');
		await expect(root.locator('.txt span:not(.tr-visually-hidden)')).toHaveCount(0);
		await expect(lines(h).nth(1)).toHaveText('   Compiling truss v1.0.0');
		expect(await root.textContent()).not.toContain('\u001b');
	});

	test('parser: 256 and true colour, resets, carried styles, carriage returns', async ({ h }) => {
		const parse = (text: string, ansi = true) => h.lib('logMod.parseLog', text, ansi);
		expect(await h.lib('logMod.stripAnsi', '\u001b[1;31mred\u001b[0m \u001b[2K\u001b]8;;http://x\u001b\\link\u001b]8;;\u001b\\ \u001b7end\u001b')).toBe('red link end');
		const s = (p: string, from = {}) => h.lib('logMod.applySgr', p, from);
		expect(await s('38;5;9')).toEqual({ fg: 9 });
		expect(await s('48;5;200')).toEqual({});
		expect(await s('38;2;10;20;30;1')).toEqual({ bold: true });
		expect(await s('48;5;3;97')).toEqual({ bg: 3, fg: 15 });
		expect(await s('101')).toEqual({ bg: 9 });
		expect(await s('22;23;24;39;49', { bold: true, dim: true, italic: true, underline: true, fg: 1, bg: 2 })).toEqual({});
		expect(await s('', { fg: 1 })).toEqual({});
		expect(await s('7', { fg: 1 })).toEqual({ fg: 1 }); // unsupported codes change nothing
		// a colour carries over to the next line until it is reset
		const carried = await parse('\u001b[32mgreen\nstill\u001b[0m\nplain');
		expect(carried.map((l: any) => l.segments.map((x: any) => x.fg ?? null))).toEqual([[2], [2], [null]]);
		expect((await parse('\u001b[32mgreen', false))[0].segments).toEqual([{ text: 'green' }]);
		// a progress bar that redraws itself keeps what was written last; a trailing CR keeps the line
		expect((await parse('10%\r50%\r100%'))[0].text).toBe('100%');
		expect((await parse('done\r'))[0].text).toBe('done');
		expect((await parse(''))).toEqual([{ text: '', segments: [] }]);
		expect(await h.lib('logMod.lineLevel', 'a warning', /error/, false)).toBeUndefined();
	});
});

test.describe('LogView · wrap', () => {
	const long = `short\n${'x'.repeat(400)} ERR-free tail`;
	test('scrolls sideways by default; wrap breaks long lines (bindable)', async ({ h }) => {
		await mount(h, {}, { text: long });
		const b = body(h);
		expect(await lines(h).nth(1).evaluate((el) => getComputedStyle(el).whiteSpace)).toBe('pre');
		expect(await b.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
		const tint = await lines(h).first().evaluate((el) => el.getBoundingClientRect().width);
		expect(tint).toBeGreaterThan(1000); // every row is as wide as the longest, so a tint spans the scroll width
		await h.set('wrap', true);
		await expect(h.stage.getByTestId('log')).toHaveAttribute('data-wrap', 'true');
		expect(await lines(h).nth(1).evaluate((el) => getComputedStyle(el).whiteSpace)).toBe('pre-wrap');
		expect(await b.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
		await h.set('wrap', false);
		await expect(h.stage.getByTestId('log')).not.toHaveAttribute('data-wrap');
	});
});

test.describe('LogView · tail', () => {
	test('shows the last lines with real numbers, Show N more and Show all, then focus stays in the log', async ({ h }) => {
		await mount(h, { sample: 'long', tail: 5, lineNumbers: true });
		await expect(lines(h)).toHaveCount(5);
		await expect(h.stage.locator('.num')).toHaveText(['196', '197', '198', '199', '200']);
		await expect(lines(h).last()).toHaveAttribute('data-level', 'error');
		await expect(h.stage.locator('.more .tr-visually-hidden')).toHaveText('195 earlier lines hidden');
		await h.stage.getByRole('button', { name: 'Show 5 more' }).click();
		await expect(lines(h)).toHaveCount(10);
		await expect(h.stage.locator('.num').first()).toHaveText('191');
		await expect(h.stage.getByRole('button', { name: 'Show 5 more' })).toBeFocused();
		await h.stage.getByRole('button', { name: 'Show all' }).click();
		await expect(lines(h)).toHaveCount(200);
		await expect(h.stage.locator('.more')).toHaveCount(0);
		await expect(body(h)).toBeFocused();
	});

	test('the last step reveals only what is left; a short log shows no buttons', async ({ h }) => {
		await mount(h, { tail: 5 }, { text: many(7) });
		await expect(h.stage.locator('.more .tr-visually-hidden')).toHaveText('2 earlier lines hidden');
		await h.stage.getByRole('button', { name: 'Show 2 more' }).click();
		await expect(lines(h)).toHaveCount(7);
		await expect(h.stage.getByRole('button')).toHaveCount(1); // only Copy
		await mount(h, { tail: 5 }, { text: many(1).concat('\nsecond') });
		await expect(h.stage.locator('.more')).toHaveCount(0);
		await mount(h, { tail: 5 }, { text: many(6) });
		await expect(h.stage.locator('.more .tr-visually-hidden')).toHaveText('1 earlier line hidden');
	});

	test('opens scrolled to the end', async ({ h }) => {
		await mount(h, { sample: 'long', tail: 100 }, { maxHeight: 120 });
		const b = body(h);
		await expect.poll(() => b.evaluate((el) => el.scrollTop + el.clientHeight >= el.scrollHeight - 1)).toBe(true);
		expect(await b.evaluate((el) => el.clientHeight)).toBeLessThanOrEqual(120);
	});
});

test.describe('LogView · copy', () => {
	test('copies the whole log as plain text, also in tail mode, and announces it', async ({ h }) => {
		await mount(h, { sample: 'ansi', tail: 2 });
		await stubClipboard(h);
		await h.stage.getByRole('button', { name: 'Copy log' }).click();
		const copied = (await h.page.evaluate(() => (window as any).__copied))[0] as string;
		expect(copied.split('\n')).toHaveLength(5);
		expect(copied).toContain('   Compiling truss v1.0.0');
		expect(copied).not.toContain('\u001b');
		expect(copied).not.toContain('Error:');
		await expect(h.stage.getByRole('status')).toHaveText('Copied');
	});
});

test.describe('LogView · large logs', () => {
	test('10k lines render through a windowed list that reaches the last line', async ({ h }) => {
		await mount(h, { lineNumbers: true }, { text: many(10000) });
		const list = h.stage.getByRole('list', { name: 'Log' });
		await expect(list).toBeVisible();
		const rows = list.getByRole('listitem');
		expect(await rows.count()).toBeLessThan(100);
		await expect(rows.first()).toHaveAttribute('aria-setsize', '10000');
		await expect(h.stage.getByTestId('log')).toHaveAttribute('data-digits', '5');
		await list.evaluate((el) => { el.scrollTop = el.scrollHeight; });
		const last = list.locator('.line').filter({ hasText: 'line 10000:' });
		await expect(last).toBeVisible();
		await expect(last).toHaveAttribute('data-level', 'error');
		await expect(last.locator('.pre')).toHaveText('Error:');
		await expect(last.locator('.num')).toHaveText('10000');
		expect(await list.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
	});

	test('a tail past the threshold opens at the end; Show all moves focus to the list; a long line scrolls sideways', async ({ h }) => {
		await mount(h, { tail: 1500, title: true }, { text: `${'y'.repeat(500)}\n${many(3000)}`, virtualizeAbove: 1000 });
		const list = h.stage.getByRole('list', { name: 'Build log' });
		await expect(list.locator('.line').filter({ hasText: 'line 3000:' })).toBeVisible();
		await h.stage.getByRole('button', { name: 'Show all' }).click();
		await expect(list).toBeFocused();
		await expect(list.getByRole('listitem').first()).toHaveAttribute('aria-setsize', '3001');
		// the lines that were in view stay there: the revealed ones are above
		await expect(list.locator('.line').filter({ hasText: 'line 1501:' })).toBeVisible();
		await list.press('Home');
		await expect(list.locator('.line').first()).toContainText('yyyy');
		expect(await list.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
		await h.set('wrap', true);
		await expect.poll(() => list.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
	});

	test("maxHeight 'none' lets a short log grow but a windowed one keeps a cap", async ({ h }) => {
		await mount(h, { sample: 'long' }, { maxHeight: 'none' });
		expect(await body(h).evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
		await mount(h, {}, { text: many(2000), maxHeight: 'none' });
		const list = h.stage.getByRole('list', { name: 'Log' });
		expect(await list.evaluate((el) => el.clientHeight)).toBeLessThan(500);
	});
});

test.describe('LogView · keyboard', () => {
	test('the scrolling log is a named region in the tab order and scrolls with the keys', async ({ h }) => {
		await mount(h, { sample: 'long' });
		const region = h.stage.getByRole('region', { name: 'Log' });
		await expect(region).toHaveAttribute('tabindex', '0');
		await h.stage.getByRole('button', { name: 'Copy log' }).focus();
		await h.page.keyboard.press('Tab');
		await expect(region).toBeFocused();
		await h.page.keyboard.press('PageDown');
		await expect.poll(() => region.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
		await h.page.keyboard.press('End');
		await expect.poll(() => region.evaluate((el) => el.scrollTop + el.clientHeight >= el.scrollHeight - 1)).toBe(true);
		// a short log does not scroll: no extra tab stop and no region
		await mount(h, {}, { text: 'one\ntwo' });
		await expect(h.stage.getByRole('region')).toHaveCount(0);
		await expect(body(h)).toHaveAttribute('tabindex', '-1');
	});
});

test.describe('LogView · labels', () => {
	test('French labels name the controls, the region and the prefixes', async ({ h }) => {
		await mount(h, { sample: 'long', tail: 5, labels: true });
		await expect(h.stage.getByRole('button', { name: 'Copier le journal' })).toBeVisible();
		await expect(h.stage.getByRole('button', { name: 'Afficher 5 de plus' })).toBeVisible();
		await expect(h.stage.locator('.more .tr-visually-hidden')).toHaveText('195 lignes précédentes masquées');
		await expect(lines(h).last().locator('.pre')).toHaveText('Erreur : ');
		await h.stage.getByRole('button', { name: 'Tout afficher' }).click();
		await expect(h.stage.getByRole('region', { name: 'Journal' })).toBeVisible();
		await mount(h, { labels: true });
		await expect(lines(h).nth(2).locator('.pre')).toHaveText('Avertissement : ');
		await stubClipboard(h);
		await h.stage.getByRole('button', { name: 'Copier le journal' }).click();
		await expect(h.stage.getByRole('status')).toHaveText('Copié');
	});
});

test.describe('LogView · axe', () => {
	for (const scheme of ['light', 'dark'] as const) {
		test(`clean in ${scheme}: CI, ANSI, tail, line numbers and a windowed log`, async ({ h }) => {
			await h.theme(scheme);
			for (const [combo, props] of [
				[{ title: true, lineNumbers: true }, {}],
				[{ sample: 'ansi' }, {}],
				[{ sample: 'long', tail: 5, wrap: true }, {}],
				[{ lineNumbers: true }, { text: many(5000) }]
			] as const) {
				await mount(h, combo, props);
				expect((await h.axe()).map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([]);
			}
		});
	}
});

test.describe('Markdown log fences', () => {
	const md = (h: Harness, text: string, extra: Record<string, unknown> = {}) => h.mount('Markdown', { sample: 'plain', offset: 2 }, { props: { text, ...extra } });

	test('log and output fences render a LogView; console (a shell session) and a fence without a language stay code blocks by default', async ({ h }) => {
		await md(h, '```log\nok\nerror: boom\n```\n\n```Console\n$ ls\n```\n\n```output\ndone\n```\n\n```\nplain text\n```\n\n```js\nconst a = 1;\n```');
		const logs = h.stage.locator('.md .tr-log');
		await expect(logs).toHaveCount(2);
		await expect(logs.first()).toHaveAttribute('data-lang', 'log');
		await expect(logs.first().locator('.line[data-level="error"]')).toHaveText('Error: error: boom');
		await expect(h.stage.locator('figure.code')).toHaveCount(3);
		await expect(h.stage.locator('figure.code').first()).toHaveAttribute('data-lang', 'bash'); // ```Console: a shell session, highlighted as before
		expect(await h.audit()).toEqual([]);
	});

	test("plainFences 'log' opts a fence without a language in; logLanguages [] restores the code blocks", async ({ h }) => {
		await md(h, '```\nFAILED test_x\n```', { plainFences: 'log' });
		const log = h.stage.locator('.md .tr-log');
		await expect(log).toHaveCount(1);
		expect(await log.getAttribute('data-lang')).toBeNull();
		await expect(log.locator('.line')).toHaveAttribute('data-level', 'error');
		await expect(h.stage.locator('figure.code')).toHaveCount(0);
		await md(h, '```log\nok\n```', { logLanguages: [] });
		await expect(h.stage.locator('.tr-log')).toHaveCount(0);
		await expect(h.stage.locator('figure.code')).toHaveAttribute('data-lang', 'plain');
		await md(h, '```ci\nok\n```\n\n```log\nok\n```', { logLanguages: ['ci'] });
		await expect(h.stage.locator('.tr-log')).toHaveAttribute('data-lang', 'ci');
		await expect(h.stage.locator('figure.code')).toHaveCount(1);
	});

	test('logOptions reach the LogView; a code snippet still renders every fence', async ({ h }) => {
		await md(h, '```log\na\nb\nc\n```', { logOptions: { lineNumbers: true, tail: 2, class: 'mine' } });
		const log = h.stage.locator('.tr-log');
		await expect(log).toHaveClass(/md-log.*mine/);
		await expect(log.locator('.num')).toHaveText(['2', '3']);
		await h.mount('MarkdownOverrides', { via: 'markdown' }, { props: { text: '```log\nerror\n```' } });
		await expect(h.stage.getByTestId('custom-code')).toHaveAttribute('data-lang', 'log');
		await expect(h.stage.locator('.tr-log')).toHaveCount(0);
	});

	test('a log fence is axe clean', async ({ h }) => {
		await md(h, '```log\nok\nwarning: slow\nerror: boom\n```');
		expect(await h.axe()).toEqual([]);
	});
});
