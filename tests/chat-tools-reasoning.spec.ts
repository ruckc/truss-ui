import { test, expect } from './fixtures';

// Tool call chips with a details dialog, and reasoning blocks (#105).

const INPUT = { path: 'src/auth.ts', options: { encoding: 'utf8', lines: [1, 80] } };
const OUTPUT = { ok: true, lines: 80 };
const base = { status: 'completed', name: 'plain', format: false, details: false, open: false, variant: 'chip', mode: 'none', data: 'full' };
const dlg = (h: any) => h.stage.locator('[data-testid="tool-dialog"]');
const chip = (h: any) => h.stage.locator('button.chip').first();

/** Replace `navigator.clipboard.writeText`; returns a function that restores it. */
async function stubClipboard(h: any, fail = false) {
	await h.page.evaluate((f: boolean) => {
		const w = window as any;
		w.__copied = [];
		w.__origClip = Object.getOwnPropertyDescriptor(Navigator.prototype, 'clipboard');
		Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (t: string) => (f ? Promise.reject(new Error('denied')) : (w.__copied.push(t), Promise.resolve())) } });
	}, fail);
}
const restoreClipboard = (h: any) => h.page.evaluate(() => { delete (navigator as any).clipboard; });

test.describe('previewInput and formatValue', () => {
	const p = (h: any, ...a: unknown[]) => h.lib('chat.previewInput', ...a);
	test('collapses strings and compacts JSON', async ({ h }) => {
		expect(await p(h, '  one\n  two\t three ')).toBe('one two three');
		expect(await p(h, '{\n  "a": 1,\n  "b": [1, 2]\n}')).toBe('{"a":1,"b":[1,2]}');
		expect(await p(h, { a: 1, b: { c: [1, 2] } })).toBe('{"a":1,"b":{"c":[1,2]}}');
		expect(await p(h, [1, 'x'])).toBe('[1,"x"]');
		expect(await p(h, 42)).toBe('42');
		expect(await p(h, false)).toBe('false');
	});
	test('keeps text that only looks like JSON', async ({ h }) => {
		expect(await p(h, '{not json\n here')).toBe('{not json here');
	});
	test('empty for nothing', async ({ h }) => {
		expect(await p(h, null)).toBe('');
		expect(await p(h)).toBe('');
		expect(await p(h, '')).toBe('');
	});
	test('truncates to 80 characters by default, or to max', async ({ h }) => {
		const long = 'a'.repeat(200);
		const out = await p(h, long);
		expect(out.length).toBe(80);
		expect(out.endsWith('…')).toBe(true);
		expect(await p(h, 'a'.repeat(80))).toBe('a'.repeat(80));
		expect(await p(h, 'hello world again', 8)).toBe('hello w…');
		expect(await p(h, 'abc  def', 4)).toBe('abc…');
		expect(await p(h, 'abc', 0)).toBe('…');
		expect((await p(h, { k: 'v'.repeat(300) })).length).toBe(80);
	});
	test('values JSON cannot express do not throw', async ({ h }) => {
		const r = await h.page.evaluate(() => {
			const { previewInput, formatValue } = (window as any).__h.lib.chat;
			const a: any = {};
			a.self = a;
			return [previewInput(a), formatValue(a), previewInput(() => 1), formatValue(Symbol('s')), previewInput(10n)];
		});
		expect(r).toEqual(['[object Object]', '[object Object]', '() => 1', 'Symbol(s)', '10']);
	});
	test('formatValue pretty-prints objects and keeps strings', async ({ h }) => {
		const f = (v: unknown) => h.lib('chat.formatValue', v);
		expect(await f(INPUT)).toBe(JSON.stringify(INPUT, null, 2));
		expect(await f('raw\ntext')).toBe('raw\ntext');
		expect(await f(null)).toBe('');
		expect(await f(7)).toBe('7');
	});
});

test.describe('ToolCall chip', () => {
	for (const [status, text] of [['pending', 'Pending'], ['in_progress', 'Running'], ['completed', 'Done'], ['failed', 'Failed']] as const)
		test(`${status}: an icon, and an accessible name with the status`, async ({ h }) => {
			await h.mount('ToolCall', { ...base, status });
			await expect(chip(h)).toHaveAccessibleName(`Read file, ${text}`);
			await expect(chip(h).locator('svg')).toHaveCount(1);
			await expect(h.stage.locator('.tool')).toHaveAttribute('data-variant', 'chip');
			expect(await h.audit()).toEqual([]);
		});

	test('the spinner turns only while in progress', async ({ h }) => {
		const spins = () => chip(h).locator('.icon > *').first().evaluate((el: any) => el.classList.contains('spin') || getComputedStyle(el).animationName !== 'none');
		await h.mount('ToolCall', { ...base, status: 'in_progress' });
		expect(await spins()).toBe(true);
		await h.mount('ToolCall', { ...base, status: 'completed' });
		expect(await spins()).toBe(false);
	});

	for (const theme of ['light', 'dark'] as const)
		test(`each status has its own colour (${theme})`, async ({ h }) => {
			await h.theme(theme);
			const bgs: string[] = [];
			for (const status of ['pending', 'in_progress', 'completed', 'failed']) {
				await h.mount('ToolCall', { ...base, status });
				await h.theme(theme);
				bgs.push(await chip(h).evaluate((el: any) => getComputedStyle(el).backgroundColor));
			}
			expect(new Set(bgs).size).toBe(4);
		});

	test('is a compact pill, and a row is the default variant', async ({ h }) => {
		await h.mount('ToolCall', { ...base, variant: 'chip' });
		const b = await chip(h).boundingBox();
		expect(b!.width).toBeLessThan(200);
		expect(await chip(h).evaluate((el: any) => getComputedStyle(el).borderRadius)).toBe('999px');
		await h.mount('ToolCall', { ...base, variant: 'row' });
		await expect(h.stage.locator('.tool')).toHaveAttribute('data-variant', 'row');
		await expect(h.stage.locator('.status')).toHaveText('Done');
		await h.mount('ToolCall', { ...base, variant: undefined });
		await expect(h.stage.locator('.tool')).toHaveAttribute('data-variant', 'row');
	});

	test('without anything to show it is a labelled group, not a button', async ({ h }) => {
		await h.mount('ToolCall', { ...base, data: 'none' });
		await expect(h.stage.locator('button')).toHaveCount(0);
		await expect(h.stage.getByRole('group', { name: 'Read file, Done' })).toBeVisible();
	});

	test('formatName and labels apply', async ({ h }) => {
		await h.mount('ToolCall', { ...base, name: 'mcp', format: true }, { props: { labels: { completed: 'Fertig' } } });
		await expect(chip(h)).toHaveAccessibleName('create issue, Fertig');
	});

	test('the tooltip shows the status and a one-line input preview', async ({ h }) => {
		await h.mount('ToolCall', { ...base, data: 'input' });
		await chip(h).hover();
		const tip = h.page.getByRole('tooltip');
		await expect(tip).toBeVisible();
		await expect(tip).toHaveText(`Done: ${JSON.stringify(INPUT)}`);
	});

	test('the tooltip truncates a long input to about 80 characters', async ({ h }) => {
		await h.mount('ToolCall', { ...base }, { props: { input: { query: 'x'.repeat(300) } } });
		await chip(h).focus();
		const tip = h.page.getByRole('tooltip');
		await expect(tip).toBeVisible();
		const t = (await tip.textContent())!.trim();
		expect(t.startsWith('Done: {"query":"xxx')).toBe(true);
		expect(t.endsWith('…')).toBe(true);
		expect(t.length).toBeLessThanOrEqual('Done: '.length + 80);
		expect(t).not.toContain('\n');
	});

	test('the tooltip is just the status without an input', async ({ h }) => {
		await h.mount('ToolCall', { ...base, status: 'failed', data: 'error' });
		await chip(h).focus();
		await expect(h.page.getByRole('tooltip')).toHaveText('Failed');
	});
});

test.describe('ToolCall details dialog', () => {
	test('click opens a dialog with the title, status and pretty-printed input and output', async ({ h }) => {
		await h.mount('ToolCall', { ...base, name: 'mcp', format: true });
		await expect(dlg(h)).toHaveCount(0);
		await chip(h).click();
		await expect(dlg(h)).toBeVisible();
		await expect(dlg(h).getByRole('heading', { name: 'create issue' })).toBeVisible();
		await expect(dlg(h).locator('.line')).toHaveText('Status: Done');
		await expect(dlg(h).locator('[data-section="input"] pre')).toHaveText(JSON.stringify(INPUT, null, 2));
		await expect(dlg(h).locator('[data-section="output"] pre')).toHaveText(JSON.stringify({ ok: true, lines: 80, text: 'export const login = () => {};' }, null, 2));
		await expect(dlg(h).locator('[data-section="error"]')).toHaveCount(0);
		expect(await h.val('open')).toBe(true);
		await expect(chip(h)).toHaveAttribute('aria-haspopup', 'dialog');
		expect(await h.audit()).toEqual([]);
	});

	test('the sections are scrollable monospace blocks', async ({ h }) => {
		const big = Array.from({ length: 80 }, (_, i) => `line ${i}`).join('\n');
		await h.mount('ToolCall', { ...base }, { props: { output: big } });
		await chip(h).click();
		const pre = dlg(h).locator('[data-section="output"] pre');
		await expect(pre).toHaveText(big);
		const m = await pre.evaluate((el: any) => ({ ff: getComputedStyle(el).fontFamily, oy: getComputedStyle(el).overflowY, sh: el.scrollHeight, ch: el.clientHeight, tab: el.tabIndex }));
		expect(m.ff).toMatch(/mono|Menlo|monospace/i);
		expect(m.oy).toBe('auto');
		expect(m.sh).toBeGreaterThan(m.ch);
		expect(m.tab).toBe(0);
	});

	test('strings are shown as they are, and an error has its own section', async ({ h }) => {
		await h.mount('ToolCall', { ...base, status: 'failed', data: 'error' }, { props: { input: 'ls -la\n  /tmp' } });
		await chip(h).click();
		await expect(dlg(h).locator('[data-section="input"] pre')).toHaveText('ls -la\n  /tmp');
		await expect(dlg(h).locator('[data-section="error"] pre')).toHaveText('ENOENT: no such file');
		await expect(dlg(h).locator('.line')).toHaveText('Status: Failed');
		await expect(dlg(h).locator('[data-section="output"]')).toHaveCount(0);
	});

	test('a status line only, when there is just a custom body', async ({ h }) => {
		await h.mount('ToolCall', { ...base, data: 'none', details: true });
		await chip(h).click();
		await expect(dlg(h).getByTestId('details')).toBeVisible();
		await expect(dlg(h).locator('.sec')).toHaveCount(0);
	});

	test('Enter and Space open it; Escape closes it and returns focus', async ({ h }) => {
		await h.mount('ToolCall', base);
		await chip(h).focus();
		await h.page.keyboard.press('Enter');
		await expect(dlg(h)).toBeVisible();
		await h.page.keyboard.press('Escape');
		await expect(dlg(h)).toBeHidden();
		await expect.poll(() => h.val('open')).toBe(false);
		await expect(chip(h)).toBeFocused();
		await h.page.keyboard.press('Space');
		await expect(dlg(h)).toBeVisible();
		await dlg(h).getByRole('button', { name: 'Close dialog' }).click();
		await expect(dlg(h)).toBeHidden();
		await chip(h).click();
		await expect(dlg(h)).toBeVisible();
	});

	test('open can be set from outside, and starts open', async ({ h }) => {
		await h.mount('ToolCall', { ...base, open: true });
		await expect(dlg(h)).toBeVisible();
		await h.set('open', false);
		await expect(dlg(h)).toBeHidden();
		await h.set('open', true);
		await expect(dlg(h)).toBeVisible();
	});

	test('Copy puts the section on the clipboard and says so', async ({ h }) => {
		await stubClipboard(h);
		try {
			await h.mount('ToolCall', base);
			await chip(h).click();
			const status = dlg(h).locator('[role="status"]');
			await expect(status).toHaveText('');
			await dlg(h).getByRole('button', { name: 'Copy input' }).click();
			await expect(status).toHaveText('Copied');
			expect(await h.page.evaluate(() => (window as any).__copied)).toEqual([JSON.stringify(INPUT, null, 2)]);
			await dlg(h).getByRole('button', { name: 'Copy output' }).click();
			await expect(status).toHaveText('Copied');
			expect(await h.page.evaluate(() => (window as any).__copied.length)).toBe(2);
			await expect(status).toHaveText('', { timeout: 4000 });
		} finally {
			await restoreClipboard(h);
		}
	});

	test('a failed copy is reported', async ({ h }) => {
		await stubClipboard(h, true);
		try {
			await h.mount('ToolCall', base);
			await chip(h).click();
			await dlg(h).getByRole('button', { name: 'Copy input' }).click();
			await expect(dlg(h).locator('[role="status"]')).toHaveText('Copy failed');
		} finally {
			await restoreClipboard(h);
		}
	});
});

test.describe('ToolCall inline details', () => {
	test('a chip unfolds the same content under itself', async ({ h }) => {
		await h.mount('ToolCall', { ...base, mode: 'inline' });
		const b = chip(h);
		await expect(b).toHaveAttribute('aria-expanded', 'false');
		await expect(h.stage.locator('.details')).toHaveCount(0);
		await b.click();
		await expect(b).toHaveAttribute('aria-expanded', 'true');
		await expect(dlg(h)).toHaveCount(0);
		const d = h.stage.locator('.details');
		await expect(d.locator('.line')).toHaveText('Status: Done');
		await expect(d.locator('[data-section="input"] pre')).toHaveText(JSON.stringify(INPUT, null, 2));
		await expect(d.locator('[data-section="output"] pre')).toBeVisible();
		await expect(b).toHaveAttribute('aria-controls', (await d.getAttribute('id'))!);
		const [cb, db] = await Promise.all([b.boundingBox(), d.boundingBox()]);
		expect(db!.y).toBeGreaterThanOrEqual(cb!.y + cb!.height - 1);
		await b.press('Enter');
		await expect(d).toHaveCount(0);
		expect(await h.audit()).toEqual([]);
	});

	test('a row is inline by default and a disclosure button', async ({ h }) => {
		await h.mount('ToolCall', { ...base, variant: 'row' });
		const b = h.stage.locator('button.row');
		await expect(b).toHaveAttribute('aria-expanded', 'false');
		await b.click();
		await expect(h.stage.locator('.details [data-section="input"]')).toBeVisible();
		await expect(dlg(h)).toHaveCount(0);
	});

	test('a row can open the dialog instead', async ({ h }) => {
		await h.mount('ToolCall', { ...base, variant: 'row', mode: 'dialog' });
		const b = h.stage.locator('button.row');
		await expect(b).not.toHaveAttribute('aria-expanded');
		await expect(h.stage.locator('.chev')).toHaveCount(0);
		await b.click();
		await expect(dlg(h)).toBeVisible();
	});

	test('the existing details snippet still works on a row', async ({ h }) => {
		await h.mount('ToolCall', { ...base, variant: 'row', data: 'none', details: true });
		await h.stage.locator('button.row').click();
		await expect(h.stage.getByTestId('details')).toBeVisible();
		await expect(h.stage.locator('.line')).toHaveText('Status: Done');
	});

	test('an unfolded chip takes the full line inside a wrapping group', async ({ h }) => {
		await h.mount('ToolCalls', { count: 4, variant: 'chip', details: 'inline' }, { width: 400 });
		const buttons = h.stage.locator('button.chip');
		await buttons.nth(0).click();
		const root = h.stage.locator('.tool').first();
		const w = await root.evaluate((el: any) => [el.getBoundingClientRect().width, el.parentElement.getBoundingClientRect().width]);
		expect(w[0]).toBeGreaterThan(w[1] - 2);
	});
});

test.describe('ToolCalls layout', () => {
	test('many chips wrap in a narrow sidebar without overflow', async ({ h }) => {
		await h.mount('ToolCalls', { count: 12, variant: 'chip' }, { width: 260 });
		const m = await h.stage.getByTestId('calls').evaluate((el: any) => {
			const tops = new Set([...el.querySelectorAll('.chip')].map((c: HTMLElement) => Math.round(c.getBoundingClientRect().top)));
			return { rows: tops.size, sw: el.scrollWidth, cw: el.clientWidth };
		});
		expect(m.rows).toBeGreaterThan(2);
		expect(m.sw).toBeLessThanOrEqual(m.cw + 1);
		await expect(h.stage.getByRole('group', { name: 'Tool calls' })).toBeVisible();
	});

	test('a long name is cut inside the chip', async ({ h }) => {
		await h.mount('ToolCall', base, { width: 200, props: { name: 'a_remarkably_long_tool_identifier_that_goes_on_and_on' } });
		const w = await chip(h).evaluate((el: any) => el.getBoundingClientRect().width);
		expect(w).toBeLessThan(200);
		expect(await chip(h).locator('.name').evaluate((el: any) => el.scrollWidth > el.clientWidth)).toBe(true);
	});

	test('the label of the group is settable', async ({ h }) => {
		await h.mount('ToolCalls', { count: 1, variant: 'chip' }, { props: { label: 'Actions' } });
		await expect(h.stage.getByRole('group', { name: 'Actions' })).toBeVisible();
	});
});

test.describe('ToolCall dialog above a modal drawer', () => {
	for (const position of ['bottom', 'right'] as const)
		test(`stacks above, takes input, and Escape closes one layer at a time (${position})`, async ({ h }) => {
			await stubClipboard(h);
			try {
				await h.mount('ToolDrawer', { position, details: 'none' });
				const drawer = h.stage.locator('dialog.tr-drawer');
				await expect(drawer).toBeVisible();
				await h.stage.getByRole('button', { name: 'read_file, Done' }).click();
				const d = dlg(h);
				await expect(d).toBeVisible();
				// the top layer: the point at the dialog's centre belongs to the dialog, and clicks reach it
				const top = await d.evaluate((el: HTMLElement) => {
					const r = el.getBoundingClientRect();
					const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
					return { inside: !!hit && el.contains(hit), modal: el.matches(':modal') };
				});
				expect(top).toEqual({ inside: true, modal: true });
				const b = await d.boundingBox();
				const vp = h.page.viewportSize()!;
				expect(b!.x).toBeGreaterThanOrEqual(0);
				expect(b!.x + b!.width).toBeLessThanOrEqual(vp.width);
				await d.getByRole('button', { name: 'Copy input' }).click();
				await expect(d.locator('[role="status"]')).toHaveText('Copied');
				await h.page.keyboard.press('Escape');
				await expect(d).toBeHidden();
				await expect(drawer).toBeVisible();
				expect(await h.val('open')).toBe(true);
				await h.page.keyboard.press('Escape');
				await expect(drawer).toBeHidden();
				await expect.poll(() => h.val('open')).toBe(false);
			} finally {
				await restoreClipboard(h);
			}
		});

	test('an inline chip inside the drawer needs no dialog', async ({ h }) => {
		await h.mount('ToolDrawer', { position: 'bottom', details: 'inline' });
		await h.stage.getByRole('button', { name: 'run_tests, Failed' }).click();
		await expect(h.stage.locator('.details [data-section="error"] pre')).toHaveText('2 tests failed');
		await expect(dlg(h)).toHaveCount(0);
	});
});

test.describe('on a phone', () => {
	test.beforeEach(async ({ h }) => {
		await h.page.setViewportSize({ width: 375, height: 667 });
	});

	test('chips wrap and the dialog fits the viewport', async ({ h }) => {
		await h.mount('ToolCalls', { count: 12, variant: 'chip', details: 'none' }, { width: 327 });
		const over = await h.page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
		expect(over).toBe(false);
		await h.stage.locator('button.chip').nth(2).click();
		const d = dlg(h);
		await expect(d).toBeVisible();
		const b = (await d.boundingBox())!;
		expect(b.x).toBeGreaterThanOrEqual(0);
		expect(b.x + b.width).toBeLessThanOrEqual(375);
		expect(b.y + b.height).toBeLessThanOrEqual(667);
		const sec = (await d.locator('pre').first().boundingBox())!;
		expect(sec.x + sec.width).toBeLessThanOrEqual(375);
		await h.page.keyboard.press('Escape');
		await expect(d).toBeHidden();
	});

	test('the dialog fits above a bottom sheet', async ({ h }) => {
		await h.mount('ToolDrawer', { position: 'bottom', details: 'none' });
		await h.stage.getByRole('button', { name: 'read_file, Done' }).click();
		const b = (await dlg(h).boundingBox())!;
		expect(b.x + b.width).toBeLessThanOrEqual(375);
		expect(b.y).toBeGreaterThanOrEqual(0);
		expect(b.y + b.height).toBeLessThanOrEqual(667);
	});

	test('the reasoning toggle works and nothing overflows', async ({ h }) => {
		await h.mount('ChatReasoning', { shown: false, key: false, own: 'none', streaming: false }, { width: 327 });
		const t = h.stage.getByTestId('tail').getByRole('button', { name: 'Show reasoning' });
		await t.click();
		await expect(h.stage.getByTestId('tail').getByRole('button', { name: 'Hide reasoning' })).toBeVisible();
		const m = await h.stage.getByTestId('thread').evaluate((el: any) => {
			const log = el.querySelector('[role="log"]') as HTMLElement;
			return { sw: log.scrollWidth, cw: log.clientWidth, page: document.documentElement.scrollWidth > document.documentElement.clientWidth };
		});
		expect(m.sw).toBeLessThanOrEqual(m.cw + 1);
		expect(m.page).toBe(false);
		const bb = (await h.stage.getByTestId('tail').getByRole('button', { name: 'Hide reasoning' }).boundingBox())!;
		expect(bb.height).toBeGreaterThanOrEqual(24);
	});

	test('the kit with chips and reasoning fits at 375px', async ({ h }) => {
		await h.mount('ChatKit', { theme: 'light', density: 'default', narrow: true }, { width: 327 });
		const m = await h.stage.evaluate((el: any) => {
			const log = el.querySelector('[role="log"]') as HTMLElement;
			return { sw: log.scrollWidth, cw: log.clientWidth, page: document.documentElement.scrollWidth > document.documentElement.clientWidth };
		});
		expect(m.sw).toBeLessThanOrEqual(m.cw + 1);
		expect(m.page).toBe(false);
		await expect(h.stage.getByRole('button', { name: 'deploy_to_production_environment, Failed' })).toBeVisible();
	});
});

test.describe('ToolCall in both themes', () => {
	for (const theme of ['light', 'dark'] as const)
		test(`the dialog and chips render (${theme})`, async ({ h }) => {
			await h.mount('ChatKit', { theme, density: 'default', narrow: false });
			await h.theme(theme);
			await h.stage.getByRole('button', { name: 'read_file, Done' }).click();
			const d = dlg(h);
			await expect(d).toBeVisible();
			const [bg, fg] = await d.locator('pre').first().evaluate((el: any) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).color]);
			expect(bg).not.toBe(fg);
			await h.page.keyboard.press('Escape');
			await expect(d).toBeHidden();
		});
});

// ───────────── reasoning

const clearStore = (h: any) => h.page.evaluate(() => { try { localStorage.removeItem('truss-chat-reasoning'); } catch { /* ignore */ } });
const reasoningBtn = (h: any, id: string, name: string | RegExp = /reasoning/) => h.stage.getByTestId(id).getByRole('button', { name });
const rbody = (h: any, id: string) => h.stage.getByTestId(id).locator('.rbody');
const mountR = (h: any, o: Record<string, unknown> = {}, opts: Record<string, unknown> = {}) => h.mount('ChatReasoning', { shown: false, key: false, own: 'none', streaming: false, ...o }, opts);

test.describe('ChatMessage reasoning', () => {
	test.beforeEach(async ({ h }) => clearStore(h));
	test.afterEach(async ({ h }) => clearStore(h));

	test('is hidden by default behind a Show reasoning button', async ({ h }) => {
		await mountR(h);
		const b = reasoningBtn(h, 'tail');
		await expect(b).toHaveText('Show reasoning');
		await expect(b).toHaveAttribute('aria-expanded', 'false');
		await expect(rbody(h, 'tail')).toBeHidden();
		await expect(h.stage.getByText('check the input')).toHaveCount(0);
		const id = await b.getAttribute('aria-controls');
		expect(await h.stage.locator(`[id="${id}"]`).count()).toBe(1);
		await expect(h.stage.getByTestId('plain').getByRole('button')).toHaveCount(0);
		expect(await h.audit()).toEqual([]);
	});

	test('the toggle shows it as subdued Markdown, and hides it again', async ({ h }) => {
		await mountR(h);
		await reasoningBtn(h, 'tail').click();
		const b = reasoningBtn(h, 'tail', 'Hide reasoning');
		await expect(b).toHaveAttribute('aria-expanded', 'true');
		const body = rbody(h, 'tail');
		await expect(body).toBeVisible();
		await expect(body.locator('strong')).toHaveText('think');
		await expect(body.locator('code')).toHaveText('question');
		await expect(body.locator('li')).toHaveCount(2);
		const s = await h.stage.getByTestId('tail').evaluate((el: any) => {
			const r = el.querySelector('.rbody') as HTMLElement;
			const answer = el.querySelector('.body') as HTMLElement;
			const cs = getComputedStyle(r);
			return { bl: parseFloat(cs.borderInlineStartWidth), fs: parseFloat(cs.fontSize), afs: parseFloat(getComputedStyle(answer).fontSize), color: cs.color, acolor: getComputedStyle(answer).color };
		});
		expect(s.bl).toBeGreaterThan(0);
		expect(s.fs).toBeLessThan(s.afs);
		expect(s.color).not.toBe(s.acolor);
		await b.click();
		await expect(rbody(h, 'tail')).toBeHidden();
		await expect(reasoningBtn(h, 'tail')).toHaveText('Show reasoning');
	});

	test('streams incrementally while shown', async ({ h }) => {
		await mountR(h, { shown: true, streaming: true });
		await expect(rbody(h, 'tail')).toContainText('compare options');
		await h.set('reasoning', 'First thought.');
		await expect(rbody(h, 'tail')).toHaveText('First thought.');
		await h.set('reasoning', 'First thought. Second **thought**.');
		await expect(rbody(h, 'tail').locator('strong')).toHaveText('thought');
		await expect(h.stage.getByTestId('tail').locator('.thinking')).toHaveCount(0);
	});

	test('shows "Thinking…" on the button while hidden and streaming', async ({ h }) => {
		await mountR(h, { streaming: true });
		const b = reasoningBtn(h, 'tail');
		await expect(b.locator('.thinking')).toHaveText('Thinking…');
		await h.set('streaming', false);
		await expect(b.locator('.thinking')).toHaveCount(0);
		await h.set('streaming', true);
		await b.click();
		await expect(h.stage.getByTestId('tail').locator('.thinking')).toHaveCount(0);
	});

	test('nothing is shown until reasoning arrives', async ({ h }) => {
		await mountR(h, { streaming: true });
		await h.set('reasoning', '');
		await expect(h.stage.getByTestId('tail').locator('.reasoning')).toHaveCount(0);
		await h.set('reasoning', 'now');
		await expect(h.stage.getByTestId('tail').locator('.reasoning')).toHaveCount(1);
	});

	test('a message outside a thread toggles on its own', async ({ h }) => {
		await h.mount('ChatMessage', { role: 'assistant', text: 'plain', reasoning: 'plain', show: 'none' });
		await expect(h.stage.getByRole('button', { name: 'Show reasoning' })).toBeVisible();
		await expect(h.stage.getByText('Hello there.')).toHaveCount(1);
		await h.stage.getByRole('button', { name: 'Show reasoning' }).click();
		await expect(h.stage.locator('.rbody')).toContainText('Hello there.');
		await h.stage.getByRole('button', { name: 'Hide reasoning' }).click();
		await expect(h.stage.locator('.rbody')).toBeHidden();
	});

	test('both themes', async ({ h }) => {
		for (const theme of ['light', 'dark'] as const) {
			await mountR(h, { shown: true });
			await h.theme(theme);
			const c = await rbody(h, 'tail').evaluate((el: any) => getComputedStyle(el).borderInlineStartColor);
			expect(c).not.toBe('rgba(0, 0, 0, 0)');
			await expect(rbody(h, 'tail')).toBeVisible();
		}
	});
});

test.describe('reasoning and the thread setting', () => {
	test.beforeEach(async ({ h }) => clearStore(h));
	test.afterEach(async ({ h }) => clearStore(h));

	test('toggling one message updates the thread and every other message', async ({ h }) => {
		await mountR(h);
		await reasoningBtn(h, 'earlier-0').click();
		await expect(rbody(h, 'earlier-0')).toBeVisible();
		await expect(rbody(h, 'earlier-1')).toBeVisible();
		await expect(rbody(h, 'tail')).toBeVisible();
		expect(await h.val('showReasoning')).toBe(true);
		await reasoningBtn(h, 'tail', 'Hide reasoning').click();
		await expect(rbody(h, 'earlier-1')).toBeHidden();
		expect(await h.val('showReasoning')).toBe(false);
	});

	test('showReasoning on the thread is the default for every message, and is bindable from outside', async ({ h }) => {
		await mountR(h, { shown: true });
		await expect(rbody(h, 'earlier-0')).toBeVisible();
		await expect(rbody(h, 'tail')).toBeVisible();
		await h.set('showReasoning', false);
		await expect(rbody(h, 'earlier-0')).toBeHidden();
	});

	test('a message that sets its own showReasoning overrides the thread, and its toggle changes only itself', async ({ h }) => {
		await mountR(h, { shown: false, own: true });
		await expect(rbody(h, 'tail')).toBeVisible();
		await expect(rbody(h, 'earlier-0')).toBeHidden();
		await reasoningBtn(h, 'tail', 'Hide reasoning').click();
		await expect(rbody(h, 'tail')).toBeHidden();
		expect(await h.val('own')).toBe(false);
		expect(await h.val('showReasoning')).toBe(false);
		// own false beats a shown thread
		await mountR(h, { shown: true, own: false });
		await expect(rbody(h, 'tail')).toBeHidden();
		await expect(rbody(h, 'earlier-0')).toBeVisible();
		await reasoningBtn(h, 'tail', 'Show reasoning').click();
		await expect(rbody(h, 'tail')).toBeVisible();
		expect(await h.val('own')).toBe(true);
		expect(await h.val('showReasoning')).toBe(true);
		// the message's value can be written from outside
		await h.set('own', false);
		await expect(rbody(h, 'tail')).toBeHidden();
	});
});

test.describe('reasoning persistence', () => {
	test.beforeEach(async ({ h }) => clearStore(h));
	test.afterEach(async ({ h }) => clearStore(h));
	const stored = (h: any) => h.page.evaluate(() => localStorage.getItem('truss-chat-reasoning'));

	test('the choice is stored under reasoningStorageKey and restored', async ({ h }) => {
		await mountR(h, { key: true });
		expect(await stored(h)).toBeNull();
		await reasoningBtn(h, 'earlier-0').click();
		expect(await stored(h)).toBe('true');
		await mountR(h, { key: true });
		await expect(rbody(h, 'tail')).toBeVisible();
		expect(await h.val('showReasoning')).toBe(true);
		await reasoningBtn(h, 'tail', 'Hide reasoning').click();
		expect(await stored(h)).toBe('false');
		await mountR(h, { key: true, shown: true });
		await expect(rbody(h, 'tail')).toBeHidden();
	});

	test('nothing is stored without a key, and programmatic changes are not stored', async ({ h }) => {
		await mountR(h, { key: false });
		await reasoningBtn(h, 'tail').click();
		expect(await stored(h)).toBeNull();
		await mountR(h, { key: true });
		await h.set('showReasoning', true);
		await expect(rbody(h, 'tail')).toBeVisible();
		expect(await stored(h)).toBeNull();
	});

	test('junk in storage is ignored', async ({ h }) => {
		await h.page.evaluate(() => localStorage.setItem('truss-chat-reasoning', '{"oops":1}'));
		await mountR(h, { key: true, shown: true });
		await expect(rbody(h, 'tail')).toBeVisible();
		await h.page.evaluate(() => localStorage.setItem('truss-chat-reasoning', 'maybe'));
		await mountR(h, { key: true });
		await expect(rbody(h, 'tail')).toBeHidden();
		expect(await h.val('showReasoning')).toBe(false);
	});

	test('storage that throws does not break the toggle', async ({ h }) => {
		await h.page.evaluate(() => {
			const w = window as any;
			w.__get = Storage.prototype.getItem;
			w.__set = Storage.prototype.setItem;
			Storage.prototype.getItem = () => { throw new Error('blocked'); };
			Storage.prototype.setItem = () => { throw new Error('quota'); };
		});
		try {
			await mountR(h, { key: true });
			await expect(reasoningBtn(h, 'tail')).toHaveText('Show reasoning');
			await reasoningBtn(h, 'tail').click();
			await expect(rbody(h, 'tail')).toBeVisible();
			await expect(rbody(h, 'earlier-0')).toBeVisible();
			expect(await h.val('showReasoning')).toBe(true);
		} finally {
			await h.page.evaluate(() => {
				const w = window as any;
				Storage.prototype.getItem = w.__get;
				Storage.prototype.setItem = w.__set;
			});
		}
	});
});

test.describe('reasoning and the live region', () => {
	test.beforeEach(async ({ h }) => clearStore(h));

	test('the finished reply is announced, the reasoning is not', async ({ h }) => {
		await mountR(h, { shown: true, streaming: true });
		const live = h.stage.getByTestId('thread').locator('> [role="status"]');
		await h.set('text', 'The final answer.');
		await h.set('reasoning', 'Secret pondering about **things**.');
		await h.set('streaming', false);
		await expect(live).toContainText('Assistant: The final answer.');
		const t = (await live.textContent())!;
		expect(t).not.toContain('pondering');
		expect(t).not.toContain('Show reasoning');
		expect(t).not.toContain('Hide reasoning');
		expect(await h.events('finish')).toHaveLength(1);
		// the log itself is not live, so reasoning is not read as it streams
		await expect(h.stage.locator('[role="log"]')).toHaveAttribute('aria-live', 'off');
	});

	test('the reasoning is not announced while hidden either', async ({ h }) => {
		await mountR(h, { shown: false, streaming: false });
		const live = h.stage.getByTestId('thread').locator('> [role="status"]');
		await expect(live).toContainText('Assistant: The answer is 42.');
		expect(await live.textContent()).not.toMatch(/think|reasoning/i);
	});
});

test.describe('matrix helpers', () => {
	test('ChatMessage takes reasoning and show through the builder', async ({ h }) => {
		await h.mount('ChatMessage', { ...{ role: 'assistant', text: 'plain', streaming: false, typing: true, tools: false, children: false, plain: false }, reasoning: 'rich', show: true });
		await expect(h.stage.locator('.rbody strong')).toBeVisible();
		await h.mount('ChatMessage', { role: 'assistant', text: 'plain', reasoning: 'rich', show: false });
		await expect(h.stage.locator('.rbody')).toBeHidden();
	});
});
