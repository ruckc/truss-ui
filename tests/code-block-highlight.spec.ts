import { test, expect, withFreshPage, originOf, type Harness } from './fixtures';

/** #196 (a read-only CodeBlock never pulls Monaco) and #197 (the Copy button, and Markdown fences through CodeBlock). */
const SQL = { language: 'sql', lineNumbers: false, wrap: false, maxHeight: false } as const;

function trackMonaco(h: Harness) {
	const urls: string[] = [];
	h.page.on('request', (r) => { if (/monaco/i.test(r.url())) urls.push(r.url()); });
	return urls;
}
const configure = (h: Harness, defaults: object) => h.page.evaluate((d) => (window as any).__h.lib.codeEditorDefaults.configureCodeEditor(d), defaults);
const loaded = (h: Harness) => h.page.evaluate(() => (window as any).__h.lib.codeMonaco.isMonacoLoaded());

test.describe('CodeBlock highlighter (#196)', () => {
	// "requests no Monaco" and "loads Monaco" are about the first load, so these two run on a page of their own: on the worker's
	// shared page an editor test the shard ran earlier has already loaded it (no request left to see, and it counts as loaded)
	test('a CodeBlock on a page that bundles the editors colours with the built-in tokenizer and requests no Monaco', async ({ h, browser }) => {
		await withFreshPage(browser, originOf(h), async (f) => {
			const urls = trackMonaco(f);
			await f.mount('CodeBlock', SQL);
			await expect(f.stage.locator('.s-keyword').first()).toHaveText('SELECT');
			await f.settle(500);
			expect(urls).toEqual([]);
			expect(await loaded(f)).toBe(false);
		});
	});

	test('highlighter="lite" never loads Monaco even when an app-wide "monaco" is configured', async ({ h }) => {
		const urls = trackMonaco(h);
		await configure(h, { highlighter: 'monaco' });
		await h.mount('CodeBlock', SQL, { props: { highlighter: 'lite' } });
		await expect(h.stage.locator('.s-keyword').first()).toHaveText('SELECT');
		await h.settle(500);
		expect(urls).toEqual([]);
		await configure(h, {});
	});

	test('highlighter="monaco" loads Monaco for colouring', async ({ h, browser }) => {
		await withFreshPage(browser, originOf(h), async (f) => {
			const urls = trackMonaco(f);
			await f.mount('CodeBlock', SQL, { props: { highlighter: 'monaco' } });
			// the first Monaco load of a page: as slow as an editor mount on a busy runner
			await expect(f.stage.locator('.s-keyword').first()).toHaveText('SELECT', { timeout: 15_000 });
			await expect.poll(() => loaded(f)).toBe(true);
			expect(urls.length).toBeGreaterThan(0);
		});
	});

	test('an auto block is coloured again with Monaco once an editor loads it', async ({ h }) => {
		await h.mount('CodeBlock', SQL);
		await expect(h.stage.locator('.s-keyword').first()).toHaveText('SELECT');
		await h.page.evaluate(() => (window as any).__h.lib.codeMonaco.loadMonaco());
		await expect.poll(() => loaded(h)).toBe(true);
		await expect(h.stage.locator('.s-keyword').first()).toHaveText('SELECT');
	});

	test('a load that is superseded by another loader does not mark Monaco loaded; a failed load can be retried', async ({ h }) => {
		const r = await h.page.evaluate(async () => {
			const m = (window as any).__h.lib.codeMonaco;
			const d = (window as any).__h.lib.codeMonacoDefault;
			const out: Record<string, unknown> = {};
			try {
				let release!: () => void;
				m.setMonacoLoader(() => new Promise((res) => { release = () => res({}); }));
				const first = m.loadMonaco();
				m.setMonacoLoader(() => Promise.reject(new Error('x')));
				release();
				await first;
				out.superseded = m.isMonacoLoaded();
				await m.loadMonaco().catch(() => {});
				out.failed = m.isMonacoLoaded();
				const off = m.onMonacoLoaded(() => { out.never = true; });
				off();
				m.setMonacoLoader(() => Promise.resolve({}));
				await m.loadMonaco();
				out.ok = m.isMonacoLoaded();
				out.never = out.never ?? false;
			} finally {
				m.setMonacoLoader(undefined);
				d.useMonaco();
			}
			return out;
		});
		expect(r).toEqual({ superseded: false, failed: false, ok: true, never: false });
	});

	test('configureCodeEditor({ highlighter }) sets the default for blocks', async ({ h }) => {
		const urls = trackMonaco(h);
		await configure(h, { highlighter: 'lite' });
		await h.mount('CodeBlock', SQL);
		await expect(h.stage.locator('.s-keyword').first()).toHaveText('SELECT');
		await h.settle(300);
		expect(urls).toEqual([]);
		await configure(h, {});
	});
});

test.describe('CodeBlock copy (#197)', () => {
	const stubClipboard = (h: Harness, fail = false) => h.page.evaluate((fail) => {
		(window as any).__copied = [];
		Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => { if (fail) throw new Error('denied'); (window as any).__copied.push(t); } } });
	}, fail);

	test('has no button unless asked, and the copy button writes the code and announces it', async ({ h }) => {
		await h.mount('CodeBlock', SQL);
		await expect(h.stage.getByRole('button', { name: 'Copy code' })).toHaveCount(0);
		await h.mount('CodeBlock', SQL, { props: { copy: true } });
		await stubClipboard(h);
		const status = h.stage.getByRole('status');
		await h.stage.getByRole('button', { name: 'Copy code' }).click();
		expect(await h.page.evaluate(() => (window as any).__copied)).toEqual(['SELECT id, "name" FROM users WHERE id = 42; -- done']);
		await expect(status).toHaveText('Copied');
		await expect(status).toHaveText('', { timeout: 4000 });
		expect(await h.audit()).toEqual([]);
	});

	test('says "Copy failed" when the clipboard refuses', async ({ h }) => {
		await h.mount('CodeBlock', SQL, { props: { copy: true } });
		await stubClipboard(h, true);
		await h.stage.getByRole('button', { name: 'Copy code' }).click();
		await expect(h.stage.getByRole('status')).toHaveText('Copy failed');
	});

	test('Markdown fences render through CodeBlock with a Copy button', async ({ h }) => {
		await h.mount('MarkdownOverrides', { via: 'codeblock' });
		await expect(h.stage.locator('pre.cb')).toHaveCount(1);
		await stubClipboard(h);
		await h.stage.getByRole('button', { name: 'Copy code' }).click();
		expect((await h.page.evaluate(() => (window as any).__copied))[0]).toContain('const long =');
	});
});
