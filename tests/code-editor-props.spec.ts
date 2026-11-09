import { test, expect, Harness } from './fixtures';

/** Evaluates `body` in the page with `m` (Monaco), `ed` (the first editor) and `at(path)` (the model of a path) in scope. */
const ev = <T = any>(h: Harness, body: string): Promise<T> =>
	h.page.evaluate(`(async () => { const m = await __h.lib.codeMonaco.loadMonaco(); const ed = m.editor.getEditors()[0]; const at = (p) => m.editor.getModels().find((x) => x.uri.path === '/' + p); ${body} })()`) as Promise<T>;

const mountEditor = async (h: Harness, combo: Record<string, unknown> = {}, opts: Parameters<Harness['mount']>[2] = {}) => {
	await h.mount('CodeEditor', combo, opts);
	await h.page.waitForFunction(() => document.querySelector('#stage [data-ready]')?.getAttribute('data-ready') === 'true', null, { timeout: 20_000 });
};
const modelPath = (h: Harness) => ev<string>(h, 'return ed.getModel().uri.path');
const modelText = (h: Harness) => ev<string>(h, 'return ed.getModel().getValue()');
const textOf = (h: Harness, p: string) => ev<string>(h, `return at('${p}').getValue()`);

test.describe('completion trigger characters', () => {
	test('typing a trigger character opens suggestions', async ({ h }) => {
		const src = `(ev) => ({ triggerCharacters: ['.'], provide: (ctx) => { ev('asked', ctx.prefix); return [{ label: 'users', kind: 'table' }, { label: 'orders', kind: 'table' }]; } })`;
		await mountEditor(h, { language: 'sql' }, { props: { value: '', path: 'q.sql' }, bind: ['value'], fns: { completions: src } });
		await h.stage.locator('.monaco-editor .view-lines').first().click();
		await h.page.keyboard.type('.');
		const rows = h.page.locator('.suggest-widget .monaco-list-row');
		await expect(rows.filter({ hasText: 'users' })).toHaveCount(1);
		expect((await h.events('asked')).at(-1)!.args[0]).toBe('.');
		await h.page.keyboard.press('Escape');
		await h.page.keyboard.type('x.');
		await expect.poll(async () => (await h.events('asked')).at(-1)!.args[0]).toBe('.x.');
	});

	test('an object without trigger characters behaves like the function', async ({ h }) => {
		await mountEditor(h, { language: 'sql' }, { props: { value: 'x', path: 'q.sql' }, fns: { completions: `(ev) => ({ provide: (ctx) => { ev('asked', ctx.prefix); return [{ label: 'xyz' }]; } })` } });
		await h.stage.locator('.monaco-editor .view-lines').first().click();
		await h.page.keyboard.press('End');
		await h.page.keyboard.type('.');
		await h.page.waitForTimeout(500);
		expect(await h.events('asked')).toHaveLength(0);
		await ev(h, "ed.trigger('t', 'editor.action.triggerSuggest', {})");
		await expect.poll(async () => (await h.events('asked')).length).toBeGreaterThan(0);
	});
});

test.describe('rest attributes', () => {
	test('data-*, aria-*, id, class and style reach the root; the height survives', async ({ h }) => {
		await mountEditor(h, {}, { props: { id: 'my-ed', class: 'extra', style: 'margin-top: 7px', 'data-testid': 'mine', 'aria-describedby': 'x', height: 150 } });
		const root = h.stage.locator('[data-testid="mine"]');
		await expect(root).toHaveAttribute('id', 'my-ed');
		await expect(root).toHaveClass(/\bce\b.*\bextra\b/);
		await expect(root).toHaveCSS('margin-top', '7px');
		await expect(root).toHaveCSS('height', '150px');
		await expect(root).toHaveAttribute('role', 'group');
	});
});

test.describe('value with path', () => {
	/** Records every text each model holds from now on, so a transient cross-write shows even if it is corrected later. */
	const spy = (h: Harness) => ev(h, `window.__seen = { a: [], b: [] }; for (const k of ['a', 'b']) { const mdl = at(k + '.ts'); mdl.onDidChangeContent(() => window.__seen[k].push(mdl.getValue())); }`);

	test('changing path and value in separate ticks never writes one file into the other', async ({ h }) => {
		await mountEditor(h, {}, { props: { value: 'AAA', path: 'a.ts' }, bind: ['value', 'path'] });
		// open b with its own text: path and value together
		await h.page.evaluate(() => { (window as any).__h.set('path', 'b.ts'); (window as any).__h.set('value', 'BBB'); });
		await expect.poll(() => textOf(h, 'b.ts')).toBe('BBB');
		expect(await textOf(h, 'a.ts')).toBe('AAA');
		await spy(h);
		// back to a: path first, value a tick later
		await h.set('path', 'a.ts');
		await expect.poll(() => modelPath(h)).toBe('/a.ts');
		await h.page.waitForTimeout(100);
		await h.set('value', 'AAA');
		await h.page.waitForTimeout(100);
		// and to b the same way, with b's new value arriving late
		await h.set('path', 'b.ts');
		await expect.poll(() => modelPath(h)).toBe('/b.ts');
		await h.page.waitForTimeout(100);
		await h.set('value', 'BBB2');
		await expect.poll(() => textOf(h, 'b.ts')).toBe('BBB2');
		expect(await textOf(h, 'a.ts')).toBe('AAA');
		const s = await h.page.evaluate(() => (window as any).__seen as Record<string, string[]>);
		expect(s.a).toEqual([]);
		expect(s.b).toEqual(['BBB2']);
		expect(await h.val('value')).toBe('BBB2');
	});

	test('a path never seen before takes the next value', async ({ h }) => {
		await mountEditor(h, {}, { props: { value: 'AAA', path: 'a.ts' }, bind: ['value', 'path'] });
		await h.set('path', 'c.ts');
		await expect.poll(() => modelPath(h)).toBe('/c.ts');
		await h.page.waitForTimeout(100);
		expect(await textOf(h, 'a.ts')).toBe('AAA');
		await h.set('value', 'CCC');
		await expect.poll(() => modelText(h)).toBe('CCC');
		expect(await textOf(h, 'a.ts')).toBe('AAA');
	});

	test('typing while a path is waiting for its value counts as the value', async ({ h }) => {
		await mountEditor(h, {}, { props: { value: 'AAA', path: 'a.ts' }, bind: ['value', 'path'] });
		await h.set('path', 'd.ts');
		await expect.poll(() => modelPath(h)).toBe('/d.ts');
		await h.stage.locator('.monaco-editor .view-lines').first().click();
		await h.page.keyboard.press('Control+End');
		await h.page.keyboard.type('!');
		await expect.poll(() => h.val('value')).toBe('AAA!');
		await h.set('value', 'new');
		await expect.poll(() => modelText(h)).toBe('new');
	});

	test('path and value that change together are adopted together', async ({ h }) => {
		await mountEditor(h, {}, { props: { value: 'one', path: 'a.ts' }, bind: ['value', 'path'] });
		await h.page.evaluate(() => { (window as any).__h.set('path', 'b.ts'); (window as any).__h.set('value', 'two'); });
		await expect.poll(() => modelText(h)).toBe('two');
		expect(await textOf(h, 'a.ts')).toBe('one');
	});
});

test.describe('files', () => {
	test('edits write files[path]; switching path shows each file and never copies text across', async ({ h }) => {
		await mountEditor(h, {}, { props: { files: { 'a.ts': 'AAA', 'b.ts': 'BBB' }, path: 'a.ts' }, bind: ['files', 'path', 'value'] });
		expect(await modelText(h)).toBe('AAA');
		await h.stage.locator('.monaco-editor .view-lines').first().click();
		await h.page.keyboard.press('Control+End');
		await h.page.keyboard.type('1');
		await expect.poll(async () => (await h.val('files'))['a.ts']).toBe('AAA1');
		expect(await h.val('value')).toBe('AAA1');
		expect((await h.val('files'))['b.ts']).toBe('BBB');
		await h.set('path', 'b.ts');
		await expect.poll(() => modelText(h)).toBe('BBB');
		expect(await textOf(h, 'a.ts')).toBe('AAA1');
		// a file missing from `files` is empty, and the map can be replaced from outside
		await h.set('path', 'new.ts');
		await expect.poll(() => modelText(h)).toBe('');
		await h.set('files', { 'a.ts': 'changed', 'b.ts': 'BBB', 'new.ts': 'N' });
		await expect.poll(() => modelText(h)).toBe('N');
		await h.set('path', 'a.ts');
		await expect.poll(() => modelText(h)).toBe('changed');
	});

	test('path is optional with files (the empty key)', async ({ h }) => {
		await mountEditor(h, {}, { props: { files: { '': 'root' } }, bind: ['files'] });
		expect(await modelText(h)).toBe('root');
	});
});

test.describe('auto-surround and auto-closing', () => {
	const opt = (h: Harness, n: string) => ev(h, `return ed.getOption(m.editor.EditorOption.${n})`);
	test('Monaco defaults, then props applied live, and options still win', async ({ h }) => {
		await mountEditor(h, {}, { bind: ['autoSurround', 'autoClosingBrackets', 'autoClosingQuotes', 'options'], props: { options: undefined, value: '' } });
		expect(await opt(h, 'autoSurround')).toBe('languageDefined');
		expect(await opt(h, 'autoClosingBrackets')).toBe('languageDefined');
		expect(await opt(h, 'autoClosingQuotes')).toBe('languageDefined');
		await h.set('autoSurround', 'never');
		await h.set('autoClosingBrackets', 'never');
		await h.set('autoClosingQuotes', 'always');
		await expect.poll(() => opt(h, 'autoSurround')).toBe('never');
		expect(await opt(h, 'autoClosingBrackets')).toBe('never');
		expect(await opt(h, 'autoClosingQuotes')).toBe('always');
		await h.stage.locator('.monaco-editor .view-lines').first().click();
		await h.page.keyboard.type('(');
		expect(await modelText(h)).toBe('(');
		await h.set('options', { autoClosingBrackets: 'always' });
		await expect.poll(() => opt(h, 'autoClosingBrackets')).toBe('always');
		expect(await opt(h, 'autoSurround')).toBe('never');
	});
});

test.describe('configureCodeEditor defaults', () => {
	const opt = (h: Harness, n: string) => ev(h, `return ed.getOption(m.editor.EditorOption.${n})`);
	const configure = (h: Harness, d: Record<string, unknown>) => h.page.evaluate((x) => (window as any).__h.lib.codeEditorDefaults.configureCodeEditor(x), d);
	test.afterEach(async ({ h }) => { await configure(h, {}); });

	test('app-wide defaults apply, props win, options win over default options, and live editors follow', async ({ h }) => {
		await configure(h, { autoSurround: 'never', autoClosingBrackets: 'never', autoClosingQuotes: 'always', wordWrap: true, lineNumbers: false, minimap: true, screenReader: 'off', options: { autoClosingBrackets: 'always', renderWhitespace: 'all' } });
		await mountEditor(h, {}, { bind: ['autoSurround', 'options'], props: { options: undefined, value: '', autoSurround: undefined } });
		expect(await opt(h, 'autoSurround')).toBe('never');
		expect(await opt(h, 'autoClosingBrackets')).toBe('always'); // default `options` beat the default prop (same as `options` beat props)
		expect(await opt(h, 'autoClosingQuotes')).toBe('always');
		expect(await opt(h, 'wordWrap')).toBe('on');
		expect(await opt(h, 'lineNumbers')).toMatchObject({ renderType: 0 });
		expect(await opt(h, 'renderWhitespace')).toBe('all');
		await h.set('autoSurround', 'quotes');
		await expect.poll(() => opt(h, 'autoSurround')).toBe('quotes');
		await h.set('options', { renderWhitespace: 'boundary' });
		await expect.poll(() => opt(h, 'renderWhitespace')).toBe('boundary');
		await configure(h, { wordWrap: false });
		await expect.poll(() => opt(h, 'wordWrap')).toBe('off');
		await expect.poll(() => opt(h, 'autoClosingQuotes')).toBe('languageDefined');
	});
});
