import { test, expect, type Harness } from './fixtures';

/** #142 (Monaco is optional: loader registry and the built-in fallback highlighter) and #150 (PatchText). */
const call = (h: Harness, path: string, ...a: unknown[]) => h.lib(path, ...a);
const roles = (rows: { text: string; role?: string }[][]) => rows.map((r) => r.map((s) => `${s.role ?? '-'}:${s.text}`));

test.describe('the Monaco loader registry', () => {
	test('loadMonaco rejects with a helpful message while no loader is registered, and a failed load can be retried', async ({ h }) => {
		const r = await h.page.evaluate(async () => {
			const m = (window as any).__h.lib.codeMonaco;
			const d = (window as any).__h.lib.codeMonacoDefault;
			const out: Record<string, unknown> = {};
			try {
				m.setMonacoLoader(undefined);
				out.has = m.hasMonacoLoader();
				try { await m.loadMonaco(); } catch (e) { out.none = (e as Error).message; }
				m.setMonacoLoader(() => Promise.reject(new Error('blocked')));
				try { await m.loadMonaco(); } catch (e) { out.failed = (e as Error).message; }
				const api = { editor: {} };
				m.setMonacoLoader(() => Promise.resolve(api));
				out.retry = (await m.loadMonaco()) === api;
				out.cached = (await m.loadMonaco()) === api;
				// a language setup runs once per language; removing it makes the language a no-op again
				let runs = 0;
				m.setLanguageSetup('x-lang', async () => { runs++; });
				await m.ensureLanguage(api, 'x-lang');
				await m.ensureLanguage(api, 'x-lang');
				out.runs = runs;
				m.setLanguageSetup('x-lang', undefined);
				await m.ensureLanguage(api, 'x-lang');
				out.runsAfter = runs;
				// the default registration leaves an app's own loader alone
				d.useMonacoByDefault();
				out.kept = (await m.loadMonaco()) === api;
			} finally {
				m.setMonacoLoader(undefined);
				d.useMonaco();
			}
			return out;
		});
		expect(r.has).toBe(false);
		expect(r.none).toContain('setMonacoLoader');
		expect(r.failed).toBe('blocked');
		expect(r).toMatchObject({ retry: true, cached: true, runs: 1, runsAfter: 1, kept: true });
	});

	test('workerKind maps Monaco worker labels', async ({ h }) => {
		expect(await call(h, 'codeMonaco.workerKind', 'json')).toBe('json');
		expect(await call(h, 'codeMonaco.workerKind', 'scss')).toBe('css');
		expect(await call(h, 'codeMonaco.workerKind', 'handlebars')).toBe('html');
		expect(await call(h, 'codeMonaco.workerKind', 'javascript')).toBe('typescript');
		expect(await call(h, 'codeMonaco.workerKind', 'sql')).toBe('editor');
	});
});

test.describe('fallbackHighlight', () => {
	const fb = (h: Harness, text: string, lang: string) => call(h, 'codeFallback.fallbackHighlight', text, lang).then(roles);

	test('c-like languages: comments, strings, numbers and keywords, across lines', async ({ h }) => {
		expect(await fb(h, 'const a = "x"; // hi\n/* one\ntwo */ 42 0xff', 'typescript')).toEqual([
			['keyword:const', '-: a = ', 'string:"x"', '-:; ', 'comment:// hi'],
			['comment:/* one'],
			['comment:two */', '-: ', 'number:42', '-: ', 'number:0xff']
		]);
	});

	test('hash, sql, json and markup families', async ({ h }) => {
		expect(await fb(h, 'def f(): # c\n  return 1', 'python')).toEqual([['keyword:def', '-: f(): ', 'comment:# c'], ['-:  ', 'keyword:return', '-: ', 'number:1']]);
		expect(await fb(h, "SELECT 'it''s' -- x", 'sql')).toEqual([['keyword:SELECT', '-: ', "string:'it''s'", '-: ', 'comment:-- x']]);
		expect(await fb(h, '{ "a": [1, true, "b"] }', 'json')).toEqual([['-:{ ', 'attribute:"a"', '-:: [', 'number:1', '-:, ', 'keyword:true', '-:, ', 'string:"b"', '-:] }']]);
		expect(await fb(h, '<a href="x"><!-- c --></a>', 'html')).toEqual([['tag:<a', '-: href=', 'string:"x"', 'tag:>', 'comment:<!-- c -->', 'tag:</a>']]);
	});

	test('unknown languages, blank text and CRLF stay plain and keep their lines', async ({ h }) => {
		expect(await fb(h, 'a\nb', 'no-such')).toEqual([['-:a'], ['-:b']]);
		expect(await fb(h, '  \n', 'typescript')).toEqual([['-:  '], []]);
		expect(await fb(h, 'a\r\nb\rc', 'typescript')).toEqual([['-:a'], ['-:b'], ['-:c']]);
		expect(await fb(h, 'x = "open', 'typescript')).toEqual([['-:x = ', 'string:"open']]);
	});

	test('highlightText falls back without a loader', async ({ h }) => {
		const r = await h.page.evaluate(async () => {
			const m = (window as any).__h.lib.codeMonaco, d = (window as any).__h.lib.codeMonacoDefault, s = (window as any).__h.lib.codeSyntax;
			try {
				m.setMonacoLoader(undefined);
				return await s.highlightText('SELECT 1', 'sql');
			} finally {
				d.useMonaco();
			}
		});
		expect(roles(r)).toEqual([['keyword:SELECT', '-: ', 'number:1']]);
	});
});

test.describe('CodeBlock and DiffView without Monaco', () => {
	test('CodeBlock colours with the built-in highlighter when no loader is registered', async ({ h }) => {
		await h.page.evaluate(() => (window as any).__h.lib.codeMonaco.setMonacoLoader(undefined));
		try {
			await h.mount('CodeBlock', { language: 'sql', lineNumbers: false, wrap: false, maxHeight: false });
			await expect(h.stage.locator('.s-keyword').first()).toHaveText('SELECT');
			await expect(h.stage.locator('.s-comment')).toContainText('-- done');
		} finally {
			await h.page.evaluate(() => (window as any).__h.lib.codeMonacoDefault.useMonaco());
		}
	});

	test('DiffView colours with the built-in highlighter when no loader is registered', async ({ h }) => {
		await h.page.evaluate(() => (window as any).__h.lib.codeMonaco.setMonacoLoader(undefined));
		try {
			await h.mount('DiffView', { source: 'text', layout: 'unified', granularity: 'word', collapse: false, language: 'ts', toolbar: false, annotations: false, actions: false, detectMoves: false, virtualize: false, overview: 'none', selection: false, wrap: true, load: false });
			await expect(h.stage.locator('.s-keyword').first()).toHaveText('const');
		} finally {
			await h.page.evaluate(() => (window as any).__h.lib.codeMonacoDefault.useMonaco());
		}
	});
});

test.describe('markLines', () => {
	const kinds = (h: Harness, text: string) => call(h, 'codePatchText.markLines', text).then((l: { kind: string }[]) => l.map((x) => x.kind));

	test('classifies loose annotated text', async ({ h }) => {
		expect(await kinds(h, '# path\nfree text\n@@ [modes.plan] @@\n ctx\n-a\n+b\n')).toEqual(['heading', 'ctx', 'hunk', 'ctx', 'del', 'add']);
	});
	test('file headers are meta only as a --- / +++ pair, other dashes are changes', async ({ h }) => {
		expect(await kinds(h, '--- a/f\n+++ b/f\n--- a\n+x')).toEqual(['meta', 'meta', 'del', 'add']);
		expect(await kinds(h, 'diff --git a/f b/f\nindex 1a..2b 100644\nBinary files a and b differ\nindex')).toEqual(['meta', 'meta', 'meta', 'ctx']);
	});
	test('handles CRLF, the empty string and a lone newline', async ({ h }) => {
		expect(await kinds(h, '+a\r\n-b\r\n')).toEqual(['add', 'del']);
		expect(await kinds(h, '')).toEqual(['ctx']);
		expect(await kinds(h, '\n')).toEqual(['ctx']);
	});
});

test.describe('PatchText', () => {
	test('colours + - @@ and # lines with symbols and screen reader text, and plain lines stay plain', async ({ h }) => {
		await h.mount('PatchText', { lineNumbers: false, wrap: false, maxHeight: false });
		const region = h.stage.locator('pre.pt');
		await expect(region).toBeVisible();
		await expect(region.locator('[data-kind="add"]')).toContainText('new value');
		await expect(region.locator('[data-kind="add"] .vh')).toHaveText('added: ');
		await expect(region.locator('[data-kind="del"] .vh')).toHaveText('removed: ');
		await expect(region.locator('[data-kind="add"] .sym [aria-hidden="true"]')).toHaveText('+');
		await expect(region.locator('[data-kind="del"] .sym [aria-hidden="true"]')).toHaveText('−');
		await expect(region.locator('[data-kind="hunk"]')).toContainText('@@ [modes.plan] @@');
		await expect(region.locator('[data-kind="heading"]')).toContainText('# src/a.ts');
		await expect(region.locator('[data-kind="ctx"]').first()).toContainText('key `x` will be saved to disk');
		await expect(region.locator('[data-kind="meta"]')).toHaveCount(2);
		const bg = (k: string) => region.locator(`[data-kind="${k}"]`).first().evaluate((el) => getComputedStyle(el).backgroundColor);
		expect(await bg('add')).not.toBe(await bg('ctx'));
		expect(await bg('del')).not.toBe(await bg('add'));
		expect(await h.audit()).toEqual([]);
	});

	test('is a keyboard-scrollable region with line numbers, wrapping and a height limit', async ({ h }) => {
		await h.mount('PatchText', { lineNumbers: true, wrap: true, maxHeight: true });
		const region = h.stage.getByRole('region', { name: 'Patch text' });
		await expect(region).toHaveAttribute('tabindex', '0');
		await expect(region.locator('.no').first()).toHaveText('1');
		await expect(region).toHaveCSS('max-height', '60px');
		await region.focus();
		expect(await region.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
		expect(await h.audit()).toEqual([]);
	});

	test('takes a label, a pixel or CSS max height, and extra attributes; follows text changes', async ({ h }) => {
		await h.mount('PatchText', { lineNumbers: false, wrap: false, maxHeight: false }, { props: { label: 'Changes to be written', maxHeight: '3rem', 'data-testid': 'pt' }, bind: ['text'] });
		const region = h.stage.getByRole('region', { name: 'Changes to be written' });
		await expect(region).toHaveAttribute('data-testid', 'pt');
		await expect(region).toHaveCSS('max-height', '48px');
		await h.set('text', '+only');
		const pre = h.stage.getByTestId('pt'); // it fits now, so the region role and name are gone with the tab stop (#284)
		await expect(pre.locator('.ln')).toHaveCount(1);
		await expect(pre.locator('[data-kind="add"]')).toContainText('only');
	});
});

test.describe('CodeBlock: rest attributes, follow, maxLines and height (#154)', () => {
	const LONG = Array.from({ length: 200 }, (_, i) => `line ${i}`).join('\n');
	const grow = (n: number) => Array.from({ length: n }, (_, i) => `line ${i}`).join('\n');
	const mountBlock = async (h: Harness, props: Record<string, unknown> = {}) => {
		await h.page.evaluate(() => (window as any).__h.lib.codeMonaco.setMonacoLoader(undefined));
		await h.mount('CodeBlock', { language: 'none', lineNumbers: false, wrap: false, maxHeight: false }, { props: { code: LONG, ...props }, bind: ['follow', 'code'].filter((k) => k in { code: 1, ...props }) });
		await expect(h.stage.locator('pre.cb')).toBeVisible();
	};
	const tops = (h: Harness) => h.stage.locator('pre.cb').evaluate((e) => ({ top: e.scrollTop, max: e.scrollHeight - e.clientHeight, h: e.getBoundingClientRect().height }));

	test('rest attributes, class and style reach the pre', async ({ h }) => {
		await mountBlock(h, { code: 'a', 'data-testid': 'blk', class: 'mine', style: 'outline: 1px solid red', id: 'b1' });
		const pre = h.stage.getByTestId('blk');
		await expect(pre).toHaveClass(/cb/);
		await expect(pre).toHaveClass(/mine/);
		await expect(pre).toHaveAttribute('id', 'b1');
		await expect(pre).toHaveCSS('outline-style', 'solid');
		await expect(pre).not.toHaveAttribute('role'); // it fits, so no region role or tab stop (#284)
	});

	test('maxLines shows that many lines then scrolls; height is exact and wins', async ({ h }) => {
		await mountBlock(h, { maxLines: 5 });
		await h.settle(100);
		const lh = await h.stage.locator('pre.cb').evaluate((e) => parseFloat(getComputedStyle(e).lineHeight));
		const d = await tops(h);
		expect(d.max).toBeGreaterThan(0);
		expect(Math.abs(d.h - (5 * lh + 2 * 12 + 2))).toBeLessThan(10); // five lines, the block's padding and border
		await mountBlock(h, { maxLines: 5, height: 100 });
		expect(Math.round((await tops(h)).h)).toBe(100);
		await mountBlock(h, { code: 'one\ntwo', maxLines: 5 });
		expect((await tops(h)).max).toBe(0);
		await mountBlock(h, { height: '7rem', maxHeight: 20 });
		expect(Math.round((await tops(h)).h)).toBe(112);
	});

	test('follow sticks to the end while the code grows, until the reader scrolls up', async ({ h }) => {
		await mountBlock(h, { code: 'start', height: 120, follow: true });
		for (let n = 1; n <= 40; n++) await h.set('code', grow(n * 5));
		await expect.poll(async () => { const d = await tops(h); return d.max - d.top; }).toBeLessThanOrEqual(1);
		expect(await h.val('follow')).toBe(true);
		// a real upward scroll stops following
		await h.stage.locator('pre.cb').evaluate((e) => { e.scrollTop = e.scrollTop - 200; });
		await expect.poll(() => h.val('follow')).toBe(false);
		const before = (await tops(h)).top;
		await h.set('code', grow(400));
		await h.settle(150);
		expect((await tops(h)).top).toBe(before);
		// reaching the bottom again resumes; setting it to true jumps
		await h.stage.locator('pre.cb').evaluate((e) => { e.scrollTop = e.scrollHeight; });
		await expect.poll(() => h.val('follow')).toBe(true);
		await h.set('follow', false);
		await h.stage.locator('pre.cb').evaluate((e) => { e.scrollTop = 0; });
		await h.set('follow', true);
		await expect.poll(async () => { const d = await tops(h); return d.max - d.top; }).toBeLessThanOrEqual(1);
	});

	test('without follow the block stays at the top as the code grows', async ({ h }) => {
		await mountBlock(h, { code: 'a', height: 100 });
		await h.set('code', LONG);
		await h.settle(150);
		expect((await tops(h)).top).toBe(0);
	});
});
