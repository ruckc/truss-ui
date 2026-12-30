import { test, expect, Harness, withFreshPage, originOf } from './fixtures';

/** Evaluates `body` in the page with `m` (Monaco), `ed` (the first editor) and `model` (its model) in scope. */
const ev = <T = any>(h: Harness, body: string): Promise<T> =>
	h.page.evaluate(`(async () => { const m = await __h.lib.codeMonaco.loadMonaco(); const ed = m.editor.getEditors()[0]; const model = ed && ed.getModel(); ${body} })()`) as Promise<T>;

const mountEditor = async (h: Harness, name = 'CodeEditor', combo: Record<string, unknown> = {}, opts: Parameters<Harness['mount']>[2] = {}) => {
	await h.mount(name, combo, opts);
	await h.page.waitForFunction(() => document.querySelector('#stage [data-ready]')?.getAttribute('data-ready') === 'true', null, { timeout: 20_000 });
};
const focusEditor = async (h: Harness) => {
	await h.stage.locator('.monaco-editor .view-lines').first().click();
	await h.page.waitForFunction(() => !!document.activeElement?.closest('.monaco-editor'));
};
const lib = (h: Harness, fn: string, ...a: unknown[]) => h.lib(`codeTheme.${fn}`, ...a);

test.describe('theme maths', () => {
	test('parseColor reads hex and rgb forms, and rejects the rest', async ({ h }) => {
		expect(await lib(h, 'parseColor', '#fff')).toEqual([255, 255, 255, 1]);
		expect(await lib(h, 'parseColor', '#1f5fbf')).toEqual([31, 95, 191, 1]);
		expect(await lib(h, 'parseColor', '#f008')).toEqual([255, 0, 0, 136 / 255]);
		expect(await lib(h, 'parseColor', '#00ff0080')).toEqual([0, 255, 0, 128 / 255]);
		expect(await lib(h, 'parseColor', 'rgb(1, 2, 3)')).toEqual([1, 2, 3, 1]);
		expect(await lib(h, 'parseColor', 'rgba(1 2 3 / 0.5)')).toEqual([1, 2, 3, 0.5]);
		expect(await lib(h, 'parseColor', 'rgb(1 2 3 / 50%)')).toEqual([1, 2, 3, 0.5]);
		expect(await lib(h, 'parseColor', 'rgb(999, 2, 3)')).toEqual([255, 2, 3, 1]);
		for (const bad of ['color-mix(in srgb, red, blue)', 'red', '#12', '', undefined, null]) expect(await lib(h, 'parseColor', bad)).toBeNull();
		expect(await lib(h, 'toHex', [255, 0, 128, 1])).toBe('#ff0080');
		expect(await lib(h, 'toHex', [0, 0, 0, 0.5])).toBe('#00000080');
	});

	test('contrast and ensureContrast', async ({ h }) => {
		expect(await lib(h, 'contrast', [0, 0, 0, 1], [255, 255, 255, 1])).toBeCloseTo(21, 5);
		expect(await lib(h, 'contrast', [10, 10, 10, 1], [10, 10, 10, 1])).toBeCloseTo(1, 5);
		// already fine: unchanged
		expect(await lib(h, 'ensureContrast', [0, 0, 0, 1], [[255, 255, 255, 1]])).toEqual([0, 0, 0, 1]);
		// too light on white: darkened until it passes
		const dark = await lib(h, 'ensureContrast', [200, 200, 200, 1], [[255, 255, 255, 1]]);
		expect(await lib(h, 'contrast', dark, [255, 255, 255, 1])).toBeGreaterThanOrEqual(4.5);
		// too dark on a dark background: lightened
		const light = await lib(h, 'ensureContrast', [40, 40, 60, 1], [[17, 19, 24, 1]]);
		expect(await lib(h, 'contrast', light, [17, 19, 24, 1])).toBeGreaterThanOrEqual(4.5);
		// no way to pass (mid grey, a very high bar): ends at the extreme
		expect(await lib(h, 'ensureContrast', [120, 120, 120, 1], [[120, 120, 120, 1]], 30)).toEqual([0, 0, 0, 1]);
		expect(await lib(h, 'over', [0, 0, 0, 0.5], [255, 255, 255, 1])).toEqual([127.5, 127.5, 127.5, 1]);
	});

	test('every syntax colour reaches 4.5:1 on every background, from the built-in tokens, in both modes', async ({ h }) => {
		for (const mode of ['light', 'dark']) {
			const p = await lib(h, 'buildPalette', {}, mode);
			expect(p.minContrast, `${mode} palette`).toBeGreaterThanOrEqual(4.5);
			expect(Object.keys(p.roles).sort()).toEqual(['attribute', 'comment', 'constant', 'delimiter', 'function', 'invalid', 'keyword', 'meta', 'number', 'operator', 'regexp', 'string', 'tag', 'type', 'variable']);
		}
	});

	test('a re-branded palette is nudged until it passes; unparsable tokens fall back', async ({ h }) => {
		const brand = { '--tr-surface': '#10131a', '--tr-on-surface': '#bbbbbb', '--trc-s1': '#222266', '--trc-s2': 'color-mix(in srgb, red, blue)', '--tr-primary': '#334455' };
		const p = await lib(h, 'buildPalette', brand, 'dark');
		expect(p.minContrast).toBeGreaterThanOrEqual(4.5);
		expect(p.bg).toBe('#10131a');
		expect(p.roles.type).not.toBe('#222266'); // lightened
		const light = await lib(h, 'buildPalette', { '--tr-surface': '#fafafa', '--trc-s7': '#ffee00' }, 'light');
		expect(light.minContrast).toBeGreaterThanOrEqual(4.5);
		expect(light.roles.keyword).not.toBe('#ffee00'); // darkened
		// a translucent surface is flattened onto white
		const glass = await lib(h, 'buildPalette', { '--tr-surface': 'rgba(0, 0, 0, 0.5)' }, 'light');
		expect(glass.bg).toBe('#808080');
	});

	test('--tr-syntax-* tokens win over the chart palette, and are still nudged to pass contrast', async ({ h }) => {
		const p = await lib(h, 'buildPalette', { '--tr-syntax-keyword': '#4a0f66', '--tr-syntax-comment': '#e0e0e0', '--tr-syntax-string': 'not-a-colour' }, 'light');
		expect(p.roles.keyword).toBe('#4a0f66');
		expect(p.roles.comment).not.toBe('#e0e0e0'); // too faint on the light surface
		expect(p.roles.string).toBe((await lib(h, 'buildPalette', {}, 'light')).roles.string); // unparsable: palette default
		expect(p.minContrast).toBeGreaterThanOrEqual(4.5);
	});

	test('a detached element has no tokens: the built-in palette is used', async ({ h }) => {
		const same = await h.page.evaluate(() => {
			const t = (window as any).__h.lib.codeTheme;
			const r = t.readTheme(document.createElement('div'));
			return JSON.stringify(r.palette) === JSON.stringify(t.buildPalette({}, r.mode));
		});
		expect(same).toBe(true);
	});

	test('the live tokens pass in light and dark, and follow density', async ({ h }) => {
		for (const mode of ['light', 'dark'] as const) {
			await h.theme(mode);
			const t = await h.page.evaluate(() => (window as any).__h.lib.codeTheme.readTheme(document.documentElement));
			expect(t.mode).toBe(mode);
			expect(t.palette.minContrast, mode).toBeGreaterThanOrEqual(4.5);
		}
		await h.theme('system');
		const sizes: Record<string, number[]> = {};
		for (const d of ['compact', 'default', 'comfortable']) {
			sizes[d] = await h.page.evaluate((density) => {
				document.documentElement.dataset.density = density;
				const m = (window as any).__h.lib.codeTheme.readTheme(document.documentElement).metrics;
				return [m.fontSize, m.lineHeight];
			}, d);
		}
		await h.page.evaluate(() => document.documentElement.removeAttribute('data-density'));
		expect(sizes).toEqual({ compact: [13, 20], default: [14, 21], comfortable: [15, 23] });
	});

	test('the OS colour scheme is used when no data-theme is set', async ({ h }) => {
		await h.page.emulateMedia({ colorScheme: 'dark' });
		expect(await h.page.evaluate(() => (window as any).__h.lib.codeTheme.readTheme(document.documentElement).mode)).toBe('dark');
		await h.page.emulateMedia({ colorScheme: 'light' });
		expect(await h.page.evaluate(() => (window as any).__h.lib.codeTheme.readTheme(document.documentElement).mode)).toBe('light');
		await h.page.emulateMedia({ colorScheme: null });
	});

	test('scopeRole picks the longest matching prefix; monacoTheme has the shape Monaco needs', async ({ h }) => {
		expect(await lib(h, 'scopeRole', 'keyword.sql')).toBe('keyword');
		expect(await lib(h, 'scopeRole', 'string.key.json')).toBe('attribute');
		expect(await lib(h, 'scopeRole', 'string.value.json')).toBe('string');
		expect(await lib(h, 'scopeRole', 'comment')).toBe('comment');
		expect(await lib(h, 'scopeRole', 'identifier')).toBeUndefined();
		expect(await lib(h, 'scopeRole', 'keywords')).toBeUndefined(); // a prefix must end at a dot
		const light = await h.page.evaluate(() => { const t = (window as any).__h.lib.codeTheme; return t.monacoTheme(t.buildPalette({}, 'light')); });
		const dark = await h.page.evaluate(() => { const t = (window as any).__h.lib.codeTheme; return t.monacoTheme(t.buildPalette({}, 'dark')); });
		expect([light.base, dark.base]).toEqual(['vs', 'vs-dark']);
		expect(light.colors['editor.background']).toBe('#fbfbfe');
		expect(light.rules.find((r: any) => r.token === 'comment')).toMatchObject({ fontStyle: 'italic' });
		expect(light.rules[0].token).toBe('');
	});

	test('fontMetrics defaults', async ({ h }) => {
		expect(await lib(h, 'fontMetrics', '14px', '1.5', 'Mono')).toEqual({ fontSize: 14, lineHeight: 21, fontFamily: 'Mono' });
		expect(await lib(h, 'fontMetrics')).toMatchObject({ fontSize: 14, lineHeight: 21 });
		expect(await lib(h, 'fontMetrics', '0', '-1', '  ')).toMatchObject({ fontSize: 14, lineHeight: 21 });
	});
});

test.describe('language, markers and completions helpers', () => {
	test('detectLanguage by extension and well-known names', async ({ h }) => {
		const L = (p?: string) => h.lib('codeLang.detectLanguage', p);
		expect(await L('src/app.ts')).toBe('typescript');
		expect(await L('C:\\proj\\Query.SQL')).toBe('sql');
		expect(await L('Dockerfile')).toBe('dockerfile');
		expect(await L('x/.bashrc')).toBe('shell');
		expect(await L('notes.md')).toBe('markdown');
		expect(await L('page.svelte')).toBe('html');
		expect(await L('noextension')).toBeUndefined();
		expect(await L('weird.zzz')).toBeUndefined();
		expect(await L('')).toBeUndefined();
		expect(await L(undefined)).toBeUndefined();
		expect(await h.lib('codeLang.resolveLanguage', 'python', 'a.ts')).toBe('python');
		expect(await h.lib('codeLang.resolveLanguage', undefined, 'a.ts')).toBe('typescript');
		expect(await h.lib('codeLang.resolveLanguage')).toBe('plaintext');
	});

	test('marker mapping', async ({ h }) => {
		const sev = { Error: 8, Warning: 4, Info: 2, Hint: 1 };
		const M = (m: unknown, line?: string) => h.lib('codeEditorUtil.toMonacoMarker', m, sev, line);
		expect(await M({ line: 2, col: 4, severity: 'error', message: 'x' }, 'ab select_1 c')).toMatchObject({ severity: 8, startLineNumber: 2, startColumn: 4, endLineNumber: 2, endColumn: 12 });
		expect(await M({ line: 1, col: 1, severity: 'warning', message: 'x' })).toMatchObject({ severity: 4, endColumn: 2 }); // no word known: one column
		expect(await M({ line: 1, col: 1, endLine: 3, severity: 'info', message: 'x', source: 's', code: 'c1' })).toMatchObject({ severity: 2, endLineNumber: 3, endColumn: 1, source: 's', code: 'c1' });
		expect(await M({ line: 1, col: 2, endCol: 9, severity: 'hint', message: 'x' })).toMatchObject({ severity: 1, endColumn: 9 });
	});

	test('completion mapping', async ({ h }) => {
		const kinds = { Text: 0, Keyword: 1, Function: 2, Method: 3, Variable: 4, Field: 5, Class: 6, Interface: 7, Module: 8, Property: 9, Constant: 10, Snippet: 11, Value: 12 };
		const K = (k?: string) => h.lib('codeEditorUtil.completionKind', k, kinds);
		const want: [string | undefined, number][] = [['keyword', 1], ['function', 2], ['method', 3], ['variable', 4], ['field', 5], ['column', 5], ['class', 6], ['table', 6], ['interface', 7], ['module', 8], ['property', 9], ['constant', 10], ['snippet', 11], ['value', 12], ['text', 0], [undefined, 0]];
		for (const [k, n] of want) expect(await K(k), String(k)).toBe(n);
		const range = { startLineNumber: 1, endLineNumber: 1, startColumn: 1, endColumn: 3 };
		expect(await h.lib('codeEditorUtil.toMonacoCompletion', { label: 'a' }, kinds, range, 4)).toEqual({ label: 'a', kind: 0, insertText: 'a', range });
		expect(await h.lib('codeEditorUtil.toMonacoCompletion', { label: 'a', insertText: 'a($1)', kind: 'function', detail: 'd', documentation: 'doc', sortText: '0', snippet: true }, kinds, range, 4))
			.toEqual({ label: 'a', kind: 2, insertText: 'a($1)', range, detail: 'd', documentation: 'doc', sortText: '0', insertTextRules: 4 });
	});

	test('workerKind routes Monaco worker labels', async ({ h }) => {
		const W = (l: string) => h.lib('codeMonaco.workerKind', l);
		expect([await W('json'), await W('scss'), await W('handlebars'), await W('javascript'), await W('sql'), await W('editorWorkerService')]).toEqual(['json', 'css', 'html', 'typescript', 'editor', 'editor']);
	});

	test('highlight helpers', async ({ h }) => {
		const seg = (line: string, tokens: unknown[]) => h.lib('codeHighlight.segmentLine', line, tokens);
		expect(await seg('abc', [])).toEqual([{ text: 'abc' }]);
		expect(await seg('', [])).toEqual([]);
		expect(await seg('  let x', [{ offset: 2, type: 'keyword.ts' }, { offset: 5, type: '' }])).toEqual([{ text: '  ' }, { text: 'let', role: 'keyword' }, { text: ' x' }]);
		expect(await seg('ab', [{ offset: 0, type: 'string.ts' }, { offset: 1, type: 'string.escape.ts' }])).toEqual([{ text: 'a', role: 'string' }, { text: 'b', role: 'regexp' }]);
		expect(await seg('ab', [{ offset: 0, type: 'string.ts' }, { offset: 1, type: 'string.ts' }])).toEqual([{ text: 'ab', role: 'string' }]);
		expect(await h.lib('codeHighlight.splitLines', 'a\r\nb\rc\nd')).toEqual(['a', 'b', 'c', 'd']);
		const ov = (b: unknown, m: unknown) => h.lib('codeHighlight.overlay', b, m);
		expect(await ov([{ text: 'abc' }], undefined)).toEqual([{ text: 'abc' }]);
		expect(await ov([{ text: 'ab', role: 'keyword' }, { text: 'cd' }], [{ text: 'a', changed: false }, { text: 'bcd', changed: true }])).toEqual([
			{ text: 'a', role: 'keyword' }, { text: 'b', role: 'keyword', changed: true }, { text: 'cd', changed: true }
		]);
		expect(await ov([{ text: 'ab' }], [{ text: 'abcd', changed: true }])).toEqual([{ text: 'ab', changed: true }]); // marks longer than the text
		const vars = await h.page.evaluate(() => { const t = (window as any).__h.lib; return t.codeHighlight.paletteVars(t.codeTheme.buildPalette({}, 'light')); });
		expect(vars).toContain('--code-keyword:#');
		expect(vars).toContain('--code-added-strong:#');
	});
});

test.describe('highlight()', () => {
	test('tokenizes Monarch languages, JSON and HTML; unknown or tokenizer-less languages stay plain', async ({ h }) => {
		const r = await h.page.evaluate(async () => {
			const lib = (window as any).__h.lib;
			const m = await lib.codeMonaco.loadMonaco();
			m.languages.register({ id: 'notok' });
			const roles = (segs: any[][]) => segs.map((l) => l.map((s) => `${s.role ?? '-'}:${s.text}`));
			const out: Record<string, unknown> = {
				sql: roles(await lib.codeHighlight.highlight(m, 'select 1', 'sql')),
				json: roles(await lib.codeHighlight.highlight(m, '{ "a": 1 }\n{ "b": true }', 'json')),
				html: roles(await lib.codeHighlight.highlight(m, '<p class="x">hi</p>', 'html')),
				plain: roles(await lib.codeHighlight.highlight(m, 'select 1', 'plaintext')),
				unknown: roles(await lib.codeHighlight.highlight(m, 'select 1', 'no-such-language')),
				blank: roles(await lib.codeHighlight.highlight(m, '  \n', 'json'))
			};
			out.notok = roles(await lib.codeHighlight.highlight(m, 'abc', 'notok')); // waits out its retries, then gives up
			return out;
		});
		expect((r.sql as string[][])[0]).toContain('keyword:select');
		expect((r.json as string[][]).flat()).toContain('attribute:"a"');
		expect((r.json as string[][]).flat()).toContain('number:1');
		expect((r.html as string[][]).flat().some((x) => x.startsWith('tag:'))).toBe(true);
		expect(r.plain).toEqual([['-:select 1']]);
		expect(r.unknown).toEqual([['-:select 1']]);
		expect(r.blank).toEqual([['-:  '], []]);
		expect(r.notok).toEqual([['-:abc']]);
	});
});

test.describe('CodeEditor', () => {
	test('loads Monaco lazily, replaces the skeleton and is a named group with the Tab hint', async ({ h }) => {
		await mountEditor(h, 'CodeEditor', { language: 'sql' });
		const g = h.stage.getByRole('group', { name: 'Code editor' });
		await expect(g).toHaveAttribute('data-ready', 'true');
		await expect(h.stage.locator('.ph')).toHaveCount(0);
		const hint = await g.getAttribute('aria-describedby');
		await expect(h.page.locator(`#${hint}`)).toContainText('Control plus M');
		expect(await h.audit()).toEqual([]);
	});

	test('typing updates the bound value and fires onchange', async ({ h }) => {
		await mountEditor(h, 'CodeEditor', { language: 'sql' }, { props: { value: '' }, bind: ['value'] });
		await focusEditor(h);
		await h.page.keyboard.type('hello world');
		await expect.poll(() => h.val('value')).toBe('hello world');
		expect((await h.events('change')).length).toBeGreaterThan(0);
		expect((await h.events('change')).at(-1)!.args).toEqual(['hello world']);
	});

	test('the bound value can be changed from outside, without firing onchange, and undo still works', async ({ h }) => {
		await mountEditor(h, 'CodeEditor', {}, { bind: ['value'] });
		await h.set('value', 'from outside');
		await expect.poll(() => ev(h, 'return model.getValue()')).toBe('from outside');
		expect(await h.events('change')).toHaveLength(0);
		await focusEditor(h);
		await h.page.keyboard.press('End');
		await h.page.keyboard.type('!');
		await expect.poll(() => h.val('value')).toBe('from outside!');
		await h.page.keyboard.press('Control+z');
		await expect.poll(() => h.val('value')).toBe('from outside');
	});

	test('props map to Monaco options, and `options` wins', async ({ h }) => {
		await mountEditor(h, 'CodeEditor', { readonly: true, minimap: true, lineNumbers: false, wordWrap: true });
		let o = await ev(h, 'const r = ed.getRawOptions(); return { ro: r.readOnly, mm: r.minimap.enabled, ln: r.lineNumbers, ww: r.wordWrap, ariaLabel: r.ariaLabel, sr: r.accessibilitySupport }');
		expect(o).toEqual({ ro: true, mm: true, ln: 'off', ww: 'on', ariaLabel: 'Code editor', sr: 'auto' });
		await mountEditor(h, 'CodeEditor', { readonly: false, minimap: false, lineNumbers: true, wordWrap: false }, { props: { options: { folding: false, minimap: { enabled: true } }, screenReader: 'on', label: 'Query' } });
		o = await ev(h, 'const r = ed.getRawOptions(); return { ro: r.readOnly, mm: r.minimap.enabled, ln: r.lineNumbers, ww: r.wordWrap, fold: r.folding, sr: r.accessibilitySupport, ariaLabel: r.ariaLabel }');
		expect(o).toEqual({ ro: false, mm: true, ln: 'on', ww: 'off', fold: false, sr: 'on', ariaLabel: 'Query' });
		await expect(h.stage.getByRole('group', { name: 'Query' })).toBeVisible();
		await expect(h.stage.locator('.monaco-editor [aria-label*="Query"]').first()).toBeAttached();
		await mountEditor(h, 'CodeEditor', {}, { props: { screenReader: 'off' } });
		expect(await ev(h, 'return ed.getRawOptions().accessibilitySupport')).toBe('off');
	});

	test('a read-only editor ignores typing', async ({ h }) => {
		await mountEditor(h, 'CodeEditor', { readonly: true }, { bind: ['value'] });
		await focusEditor(h);
		await h.page.keyboard.type('zzz');
		expect(await ev(h, 'return model.getValue()')).not.toContain('zzz');
	});

	test('the language comes from `language`, else from `path`, else it is plain text', async ({ h }) => {
		await mountEditor(h, 'CodeEditor', { language: 'sql' });
		expect(await ev(h, 'return model.getLanguageId()')).toBe('sql');
		await mountEditor(h, 'CodeEditor', {}, { props: { path: 'src/main.py', language: undefined } });
		expect(await ev(h, 'return model.getLanguageId()')).toBe('python');
		await mountEditor(h, 'CodeEditor', { language: 'sql' }, { props: { path: 'x.ts' } });
		expect(await ev(h, 'return model.getLanguageId()')).toBe('sql');
		await mountEditor(h, 'CodeEditor', {}, { props: { language: undefined } });
		expect(await ev(h, 'return model.getLanguageId()')).toBe('plaintext');
	});

	test('syntax colours come from the token palette and pass contrast against the editor background', async ({ h }) => {
		await mountEditor(h, 'CodeEditor', { language: 'sql' });
		await expect.poll(() => h.page.evaluate(() => document.querySelectorAll('#stage .view-line span span[class*="mtk"]').length)).toBeGreaterThan(2);
		const colours = await h.page.evaluate(() => {
			const rgb = (s: string) => (s.match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).map(Number);
			const bg = rgb(getComputedStyle(document.querySelector('#stage .monaco-editor-background')!).backgroundColor);
			const lum = ([r, g, b]: number[]) => { const f = (c: number) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
			const ratio = (a: number[], b: number[]) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
			return [...document.querySelectorAll('#stage .view-line span span[class*="mtk"]')].map((s) => ratio(rgb(getComputedStyle(s).color), bg));
		});
		expect(colours.length).toBeGreaterThan(2);
		expect(Math.min(...colours)).toBeGreaterThanOrEqual(4.5);
	});

	test('follows data-theme: the editor background is the surface token in light and dark', async ({ h }) => {
		await mountEditor(h, 'CodeEditor', { language: 'sql' });
		const bg = () => h.page.evaluate(() => getComputedStyle(document.querySelector('#stage .monaco-editor-background')!).backgroundColor);
		await h.theme('light');
		await expect.poll(bg).toBe('rgb(251, 251, 254)');
		await h.theme('dark');
		await expect.poll(bg).toBe('rgb(17, 19, 24)');
		await expect(h.stage.locator('.monaco-editor').first()).toHaveClass(/vs-dark/);
	});

	test('follows density: font size and line height come from the tokens', async ({ h }) => {
		await mountEditor(h);
		const size = () => ev<number[]>(h, 'const r = ed.getRawOptions(); return [r.fontSize, r.lineHeight]');
		await h.page.evaluate(() => (document.documentElement.dataset.density = 'compact'));
		await expect.poll(size).toEqual([13, 20]);
		await h.page.evaluate(() => (document.documentElement.dataset.density = 'comfortable'));
		await expect.poll(size).toEqual([15, 23]);
		await h.page.evaluate(() => document.documentElement.removeAttribute('data-density'));
		await expect.poll(size).toEqual([14, 21]);
	});

	test('height: a number, a CSS length, or fill', async ({ h }) => {
		const box = () => h.stage.locator('.ce').evaluate((el) => el.getBoundingClientRect().height);
		await mountEditor(h, 'CodeEditor', {}, { props: { height: 150 } });
		expect(await box()).toBe(150);
		await mountEditor(h, 'CodeEditor', {}, { props: { height: '10rem' } });
		expect(await box()).toBe(160);
		await h.mount('CodeEditor', {}, { props: { height: 'fill' } });
		await h.stage.evaluate((el) => { el.style.height = '260px'; });
		await h.page.waitForFunction(() => document.querySelector('#stage .ce')?.getAttribute('data-ready') === 'true');
		const inner = await h.stage.evaluate((el) => { const cs = getComputedStyle(el); return el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom); });
		expect(inner).toBeGreaterThan(150);
		expect(await box()).toBe(inner);
	});

	test('focus ring: the frame shows the focus ring while the editor has focus', async ({ h }) => {
		await mountEditor(h);
		const shadow = () => h.stage.locator('.ce').evaluate((el) => getComputedStyle(el).boxShadow);
		expect(await shadow()).toBe('none');
		await focusEditor(h);
		expect(await shadow()).not.toBe('none');
		expect(await h.stage.locator('.ce').evaluate((el) => getComputedStyle(el).borderColor)).toBe('rgb(31, 95, 191)');
	});

	test('Control+M turns Tab into a focus move; without it Tab indents', async ({ h }) => {
		await mountEditor(h, 'CodeEditor', {}, { props: { value: '' }, bind: ['value'] });
		await focusEditor(h);
		await h.page.keyboard.press('Tab');
		await expect.poll(() => h.val('value')).toMatch(/^(\t| +)$/);
		await h.page.keyboard.press('Control+m');
		await h.page.keyboard.press('Tab');
		await expect.poll(() => h.page.evaluate(() => !!document.activeElement?.closest('.monaco-editor'))).toBe(false);
		expect(await h.val('value')).toMatch(/^(\t| +)$/); // unchanged by the second Tab
	});

	test('mod+s calls onsave and mod+enter calls onrun with the text; nothing else fires', async ({ h }) => {
		await mountEditor(h, 'CodeEditor', { handlers: true });
		await focusEditor(h);
		await h.page.keyboard.press('Control+s');
		await h.page.keyboard.press('Control+Enter');
		expect((await h.events('save')).map((e) => e.args)).toEqual([['select name from users;\n-- a comment\nselect 1;\n']]);
		expect((await h.events('run')).map((e) => e.args)).toEqual([['select name from users;\n-- a comment\nselect 1;\n']]);
	});

	test('without handlers Monaco keeps its own keys: Control+Enter inserts a line and Control+S is left to the browser', async ({ h }) => {
		await mountEditor(h, 'CodeEditor', { handlers: false }, { props: { value: 'one' }, bind: ['value'] });
		await focusEditor(h);
		await h.page.evaluate(() => { (window as any).__prevented = []; window.addEventListener('keydown', (e) => { if (e.key === 's') (window as any).__prevented.push(e.defaultPrevented); }); });
		await h.page.keyboard.press('Control+Enter');
		await expect.poll(() => h.val('value')).toBe('one\n');
		await h.page.keyboard.press('Control+s');
		expect(await h.page.evaluate(() => (window as any).__prevented)).toEqual([false]);
	});

	test('handlers added later take over the keys, and removed ones give them back', async ({ h }) => {
		await mountEditor(h, 'CodeEditor', {}, { props: { onsave: undefined, onrun: undefined }, bind: ['onsave', 'onrun'] });
		await focusEditor(h);
		const saved = () => h.page.evaluate(() => (window as any).__saved);
		await h.page.evaluate(() => { (window as any).__saved = 0; });
		await h.page.keyboard.press('Control+s');
		expect(await saved()).toBe(0);
		await h.page.evaluate(() => (window as any).__h.set('onsave', () => { (window as any).__saved++; }));
		await h.page.keyboard.press('Control+s');
		await expect.poll(saved).toBe(1);
		await h.page.evaluate(() => (window as any).__h.set('onsave', undefined));
		await h.page.keyboard.press('Control+s');
		await h.settle(100);
		expect(await saved()).toBe(1);
	});

	test('markers become Monaco diagnostics with the right severity and range', async ({ h }) => {
		await mountEditor(h, 'CodeEditor', { markers: true, language: 'sql' });
		const marks = () => ev<any[]>(h, "return m.editor.getModelMarkers({ owner: 'truss' }).map((k) => [k.severity, k.startColumn, k.endColumn, k.message])");
		expect(await marks()).toEqual([[8, 1, 7, 'Bad token'], [4, 8, 12, 'Careful']]);
		await mountEditor(h, 'CodeEditor', { markers: false, language: 'sql' });
		expect(await marks()).toEqual([]);
	});

	test('markers stay with their own file when the path changes', async ({ h }) => {
		await mountEditor(h, 'CodeTabs', { handlers: false }, { props: { markers: [{ line: 1, col: 1, severity: 'error', message: 'in a' }] } });
		const marks = (uri: string) => ev<number>(h, `return m.editor.getModelMarkers({ owner: 'truss' }).filter((k) => k.resource.path.endsWith('${uri}')).length`);
		expect(await marks('a.ts')).toBe(1);
		await h.page.evaluate(() => ((window as any).__tabs.active = 'b.sql'));
		await expect.poll(() => marks('b.sql')).toBe(1);
		expect(await marks('a.ts')).toBe(0);
	});

	test('completions: items are offered for the word being typed, with kinds, details and snippets', async ({ h }) => {
		const src = `(ev) => async (ctx) => { ev('ctx', ctx); return [{ label: 'users', kind: 'table', detail: 'public table', sortText: '0' }, { label: 'user_id', kind: 'column', sortText: '1' }, { label: 'sel_snippet', snippet: true, insertText: 'select * from \${1:t}', documentation: 'a snippet' }]; }`;
		await mountEditor(h, 'CodeEditor', { language: 'sql' }, { props: { value: '' }, bind: ['value'], fns: { completions: src } });
		await focusEditor(h);
		await h.page.keyboard.type('us');
		await ev(h, "ed.trigger('t', 'editor.action.triggerSuggest', {})");
		const rows = h.page.locator('.suggest-widget .monaco-list-row');
		await expect(rows.first()).toBeVisible();
		await expect(rows.filter({ hasText: 'users' })).toHaveCount(1);
		await expect(rows.filter({ hasText: 'user_id' })).toHaveCount(1);
		const ctx = (await h.events('ctx')).at(-1)!.args[0] as any;
		expect(ctx).toMatchObject({ value: 'us', language: 'sql', line: 1, col: 3, word: 'us', prefix: 'us' });
		await h.page.keyboard.press('Enter');
		await expect.poll(() => h.val('value')).toBe('users');
	});

	test('the language can change while the editor is open', async ({ h }) => {
		await mountEditor(h, 'CodeEditor', { language: 'sql' }, { bind: ['language'] });
		expect(await ev(h, 'return model.getLanguageId()')).toBe('sql');
		await h.set('language', 'python');
		await expect.poll(() => ev(h, 'return model.getLanguageId()')).toBe('python');
	});

	test('completions are offered only to their own editor, not to other editors of the same language', async ({ h }) => {
		await mountEditor(h, 'CodeEditor', { language: 'sql' }, { fns: { completions: '(ev) => (ctx) => { ev("asked", ctx.word); return [{ label: "mine" }]; }' } });
		await ev(h, `const div = document.createElement('div'); div.style.cssText = 'width:300px;height:100px'; document.body.appendChild(div);
			const other = m.editor.create(div, { value: 'x', language: 'sql' }); other.focus(); other.setPosition({ lineNumber: 1, column: 2 });
			other.trigger('t', 'editor.action.triggerSuggest', {}); await new Promise((r) => setTimeout(r, 400)); const om = other.getModel(); other.dispose(); om.dispose(); div.remove();`);
		expect(await h.events('asked')).toHaveLength(0);
	});

	test('completions can return nothing, or be absent', async ({ h }) => {
		await mountEditor(h, 'CodeEditor', { language: 'sql' }, { props: { value: 'x' }, fns: { completions: '(ev) => (ctx) => { ev("asked", ctx.word); }' } });
		await focusEditor(h);
		await h.page.keyboard.press('End');
		await ev(h, "ed.trigger('t', 'editor.action.triggerSuggest', {})");
		await expect.poll(async () => (await h.events('asked')).length).toBeGreaterThan(0);
		await expect(h.page.locator('.suggest-widget .monaco-list-row')).toHaveCount(0);
		// the provider belongs to its language
		await mountEditor(h, 'CodeEditor', { language: 'typescript' }, { props: { value: 'x' }, fns: { completions: '(ev) => (ctx) => [{ label: "tsOnly" }]' } });
		expect(await ev(h, 'return model.getLanguageId()')).toBe('typescript');
	});

	test('focus() and getEditor() are exported', async ({ h }) => {
		await mountEditor(h);
		expect(await h.page.evaluate(() => !!(window as any).__h.call('getEditor'))).toBe(true);
		await h.page.evaluate(() => (window as any).__h.call('focus'));
		await expect.poll(() => h.page.evaluate(() => !!document.activeElement?.closest('.monaco-editor'))).toBe(true);
	});

	test('one model per path: each tab keeps its text, undo history and cursor', async ({ h }) => {
		await mountEditor(h, 'CodeTabs');
		const tabs = (js: string) => h.page.evaluate(js);
		await focusEditor(h);
		await h.page.keyboard.press('Control+End');
		await h.page.keyboard.type('// a edit');
		await expect.poll(() => tabs('window.__tabs.files["a.ts"]')).toContain('// a edit');
		expect(await ev(h, 'return model.getLanguageId()')).toBe('typescript');

		await tabs('window.__tabs.active = "b.sql"');
		await expect.poll(() => ev(h, 'return model.getValue()')).toBe('select 1;\n');
		expect(await ev(h, 'return model.getLanguageId()')).toBe('sql');
		// the undo stack of b is its own: nothing to undo yet
		await focusEditor(h);
		await h.page.keyboard.press('Control+z');
		expect(await ev(h, 'return model.getValue()')).toBe('select 1;\n');
		expect(await tabs('window.__tabs.files["a.ts"]')).toContain('// a edit');

		await tabs('window.__tabs.active = "a.ts"');
		await expect.poll(() => ev(h, 'return model.getValue()')).toContain('// a edit');
		await focusEditor(h);
		await h.page.keyboard.press('Control+z'); // a's own history survived the switch
		await expect.poll(() => tabs('window.__tabs.files["a.ts"]')).not.toContain('// a edit');
		expect(await ev(h, 'return m.editor.getModels().filter((x) => x.uri.scheme === "inmemory").length')).toBe(2);
	});

	test('the cursor position is restored when returning to a tab', async ({ h }) => {
		await mountEditor(h, 'CodeTabs');
		await ev(h, 'ed.setPosition({ lineNumber: 1, column: 6 })');
		await h.page.evaluate(() => ((window as any).__tabs.active = 'b.sql'));
		await expect.poll(() => ev(h, 'return model.getValue()')).toBe('select 1;\n');
		await h.page.evaluate(() => ((window as any).__tabs.active = 'a.ts'));
		await expect.poll(() => ev(h, 'const p = ed.getPosition(); return [p.lineNumber, p.column]')).toEqual([1, 6]);
	});

	test('save and run work from a tab editor too', async ({ h }) => {
		await mountEditor(h, 'CodeTabs', { handlers: true });
		await focusEditor(h);
		await h.page.keyboard.press('Control+s');
		await h.page.keyboard.press('Control+Enter');
		expect(await h.events('save')).toHaveLength(1);
		expect(await h.events('run')).toHaveLength(1);
	});

	test('unmounting disposes every model and the editor', async ({ h }) => {
		await mountEditor(h, 'CodeTabs');
		await h.page.evaluate(() => ((window as any).__tabs.active = 'b.sql'));
		await expect.poll(() => ev(h, 'return model.getValue()')).toBe('select 1;\n');
		await h.clear();
		expect(await ev(h, 'return [m.editor.getEditors().length, m.editor.getModels().filter((x) => x.uri.scheme === "inmemory").length]')).toEqual([0, 0]);
	});

	test('unmounting before Monaco has loaded creates nothing', async ({ h }) => {
		await mountEditor(h); // make sure Monaco is loaded, then race a mount against its removal
		await h.page.evaluate(async () => { const p = (window as any).__h.mount('CodeEditor', {}); (window as any).__h.clear(); await p; });
		await h.settle(300);
		expect(await ev(h, 'return m.editor.getEditors().length')).toBe(0);
	});

	test('onready hands over the editor and the Monaco namespace', async ({ h }) => {
		await mountEditor(h, 'CodeEditor', {}, { fns: { onready: '(ev) => (ed, m) => ev("ready", [typeof ed.getValue, typeof m.editor.create])' } });
		expect((await h.events('ready'))[0].args).toEqual([['function', 'function']]);
	});

	test('an app-provided MonacoEnvironment is left alone', async ({ h, browser }) => {
		await withFreshPage(browser, originOf(h), async (f) => {
			await f.page.evaluate(() => { (window as any).__workers = 0; (window as any).MonacoEnvironment = { getWorker: () => { (window as any).__workers++; return new Worker(URL.createObjectURL(new Blob(['self.onmessage = () => {}'], { type: 'text/javascript' }))); } }; });
			await mountEditor(f);
			expect(await f.page.evaluate(() => (window as any).MonacoEnvironment.getWorker.toString())).toContain('__workers');
			await expect.poll(() => f.page.evaluate(() => (window as any).__workers)).toBeGreaterThan(0);
		});
	});

	test('if Monaco cannot be loaded the placeholder says so; the next mount tries again', async ({ h, browser }) => {
		await withFreshPage(browser, originOf(h), async (f) => {
			await f.page.route(/monaco-editor/, (r) => r.abort());
			await f.mount('CodeEditor', {});
			await expect(f.stage.getByRole('alert')).toContainText('could not be loaded');
			await f.mount('CodeBlock', { language: 'sql' });
			await expect(f.stage.locator('pre.cb')).toContainText('SELECT'); // still readable as plain text
			await f.mount('DiffView', { source: 'text', layout: 'unified', granularity: 'word', collapse: true, language: 'ts', toolbar: true });
			await expect(f.stage.locator('.row.add').first()).toBeVisible();
			await f.page.unroute(/monaco-editor/);
			await mountEditor(f);
			await expect(f.stage.getByRole('alert')).toHaveCount(0);
		});
	});
});

test.describe('CodeBlock', () => {
	const colour = (h: Harness, sel: string) => h.stage.locator(sel).first().evaluate((el) => getComputedStyle(el).color);

	test('shows the text at once and colours it once the tokenizer has loaded', async ({ h }) => {
		await h.mount('CodeBlock', { language: 'sql', lineNumbers: false, wrap: false, maxHeight: false });
		const block = h.stage.locator('pre.cb');
		await expect(block).toContainText('SELECT id');
		await expect(block.locator('.s-keyword').first()).toHaveText('SELECT');
		await expect(block.locator('.s-number')).toHaveText('42');
		await expect(block.locator('.s-comment')).toContainText('-- done');
		expect(await colour(h, '.s-keyword')).not.toBe(await colour(h, 'code'));
		expect(await h.audit()).toEqual([]);
	});

	test('keyword colours pass 4.5:1 on the block background in light and dark', async ({ h }) => {
		await h.mount('CodeBlock', { language: 'sql', lineNumbers: false, wrap: false, maxHeight: false });
		await expect(h.stage.locator('.s-keyword').first()).toBeVisible();
		for (const mode of ['light', 'dark'] as const) {
			await h.theme(mode);
			await h.page.waitForTimeout(100);
			const r = await h.page.evaluate(() => {
				const pre = document.querySelector('#stage pre')!;
				const rgb = (s: string) => (s.match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).map(Number);
				const lum = ([r, g, b]: number[]) => { const f = (c: number) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
				const bg = rgb(getComputedStyle(pre).backgroundColor);
				return [...pre.querySelectorAll('[class^="s-"]')].map((s) => { const [x, y] = [lum(rgb(getComputedStyle(s).color)), lum(bg)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); });
			});
			expect(Math.min(...r), mode).toBeGreaterThanOrEqual(4.5);
		}
	});

	test('line numbers, wrapping and max height', async ({ h }) => {
		await h.mount('CodeBlock', { language: 'json', lineNumbers: true, wrap: true, maxHeight: true });
		const pre = h.stage.locator('pre');
		await expect(pre).toHaveClass(/nums/);
		await expect(pre).toHaveClass(/wrap/);
		await expect(pre.locator('.no')).toHaveText(['1']);
		await expect(pre.locator('.s-number').first()).toBeVisible();
		await expect(pre.locator('.s-attribute')).toHaveText('"a"'); // json keys have their own role
		expect(await pre.evaluate((el) => el.style.maxHeight)).toBe('60px');
		await h.mount('CodeBlock', { language: 'sql', lineNumbers: false, wrap: false, maxHeight: false }, { props: { maxHeight: '3rem', code: 'a\nb\nc', label: 'Snippet' } });
		expect(await h.stage.locator('pre').evaluate((el) => el.style.maxHeight)).toBe('3rem');
		await expect(h.stage.getByRole('region', { name: 'Snippet' })).toBeVisible();
		await expect(h.stage.locator('.no')).toHaveCount(0);
		await expect(h.stage.locator('.ln')).toHaveCount(3);
	});

	test('no language: plain text, and the block is focusable with a focus ring', async ({ h }) => {
		await h.mount('CodeBlock', { language: 'none', lineNumbers: false, wrap: false, maxHeight: true }, { props: { code: Array(12).fill('plain text line').join('\n') } });
		const pre = h.stage.locator('pre');
		await expect(pre.locator('[class^="s-"]')).toHaveCount(0);
		await expect(pre).toHaveAttribute('tabindex', '0'); // it scrolls, so it is a tab stop (#284)
		await pre.focus();
		expect(await pre.evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe('none');
		await h.mount('CodeBlock', { language: 'none', lineNumbers: false, wrap: false, maxHeight: false }, { props: { path: 'q.sql' } });
		await expect(h.stage.locator('.s-keyword').first()).toBeVisible(); // language from the path
		await h.mount('CodeBlock', { language: 'none', lineNumbers: false, wrap: false, maxHeight: false }, { props: { language: 'no-such-language' } });
		await h.settle(300);
		await expect(h.stage.locator('[class^="s-"]')).toHaveCount(0);
	});

	test('follows the theme and density live', async ({ h }) => {
		await h.mount('CodeBlock', { language: 'sql', lineNumbers: false, wrap: false, maxHeight: false });
		await expect(h.stage.locator('.s-keyword').first()).toBeVisible();
		const bg = () => h.stage.locator('pre').evaluate((el) => getComputedStyle(el).backgroundColor);
		await h.theme('light');
		await expect.poll(bg).toBe('rgb(251, 251, 254)');
		await h.theme('dark');
		await expect.poll(bg).toBe('rgb(17, 19, 24)');
		await h.page.evaluate(() => (document.documentElement.dataset.density = 'compact'));
		await expect.poll(() => h.stage.locator('pre').evaluate((el) => el.style.fontSize)).toBe('13px');
		await h.page.evaluate(() => document.documentElement.removeAttribute('data-density'));
	});

	test('changing the code shows the new text at once and colours it again', async ({ h }) => {
		await h.mount('CodeBlock', { language: 'sql', lineNumbers: false, wrap: false, maxHeight: false }, { bind: ['code', 'language'] });
		await expect(h.stage.locator('.s-keyword').first()).toHaveText('SELECT');
		await h.set('code', 'DELETE FROM t');
		await expect(h.stage.locator('pre')).toContainText('DELETE FROM t');
		await expect(h.stage.locator('.s-keyword').first()).toHaveText('DELETE');
		await h.set('language', 'json');
		await h.set('code', '{ "a": 1 }');
		await expect(h.stage.locator('.s-number').first()).toHaveText('1');
	});

	test('a block removed before the tokenizer answers is simply dropped', async ({ h }) => {
		await h.mount('CodeBlock', { language: 'sql', lineNumbers: false, wrap: false, maxHeight: false });
		await h.page.evaluate(async () => { const p = (window as any).__h.mount('CodeBlock', { language: 'sql' }); (window as any).__h.clear(); await p; });
		await h.settle(300);
		await expect(h.stage.locator('pre')).toHaveCount(0);
	});
});

test.describe('DiffEditor', () => {
	const modifiedText = (h: Harness) => ev<string>(h, 'const d = m.editor.getDiffEditors()[0]; return d.getModifiedEditor().getValue()');

	test('shows both sides and reports edits to the modified side', async ({ h }) => {
		await mountEditor(h, 'DiffEditor', { sideBySide: true, readonly: false, language: 'sql' }, { bind: ['modified'] });
		await expect(h.stage.locator('.monaco-diff-editor')).toBeVisible();
		await expect(h.stage.getByRole('group', { name: 'Diff editor' })).toHaveAttribute('data-ready', 'true');
		expect(await modifiedText(h)).toBe('select 1;\nselect 3;\n');
		await ev(h, 'm.editor.getDiffEditors()[0].getModifiedEditor().focus()');
		await h.page.keyboard.press('Control+End');
		await h.page.keyboard.type('-- more');
		await expect.poll(() => h.val('modified')).toBe('select 1;\nselect 3;\n-- more');
		expect((await h.events('change')).at(-1)!.args).toEqual(['select 1;\nselect 3;\n-- more']);
		// the diff itself: one changed line
		await expect(h.stage.locator('.monaco-diff-editor .line-insert, .monaco-diff-editor .char-insert').first()).toBeAttached({ timeout: 15_000 });
	});

	test('the modified text can be replaced from outside, and the language follows props', async ({ h }) => {
		await mountEditor(h, 'DiffEditor', { sideBySide: true, readonly: false, language: 'none' }, { bind: ['modified'], props: { path: 'q.sql', original: 'a\n' } });
		expect(await ev(h, 'const d = m.editor.getDiffEditors()[0]; return d.getModel().modified.getLanguageId()')).toBe('sql');
		await h.set('modified', 'b\n');
		await expect.poll(() => modifiedText(h)).toBe('b\n');
		expect(await h.events('change')).toHaveLength(0);
	});

	test('sideBySide, readonly, originalEditable and the options passthrough', async ({ h }) => {
		await mountEditor(h, 'DiffEditor', { sideBySide: false, readonly: true, language: 'sql' }, { props: { originalEditable: true, ignoreTrimWhitespace: false, options: { renderOverviewRuler: false }, label: 'Review' } });
		const o = await ev(h, 'const d = m.editor.getDiffEditors()[0]; const r = d.getModifiedEditor().getRawOptions(); const q = d.getOriginalEditor().getRawOptions(); return { sbs: !!document.querySelector(".monaco-diff-editor.side-by-side"), ro: r.readOnly, oe: q.readOnly, aria: r.ariaLabel, ov: r.overviewRulerLanes }');
		expect(o).toMatchObject({ sbs: false, ro: true, oe: false, aria: 'Review' });
	});

	test('focus() and getEditor() are exported', async ({ h }) => {
		await mountEditor(h, 'DiffEditor', { sideBySide: true, readonly: false, language: 'sql' });
		expect(await h.page.evaluate(() => !!(window as any).__h.call('getEditor'))).toBe(true);
		await h.page.evaluate(() => (window as any).__h.call('focus'));
		await expect.poll(() => h.page.evaluate(() => !!document.activeElement?.closest('.monaco-diff-editor'))).toBe(true);
	});

	test('height, and language and original text that change while open', async ({ h }) => {
		await mountEditor(h, 'DiffEditor', { sideBySide: true, readonly: false, language: 'sql' }, { bind: ['language', 'original'], props: { height: '9rem' } });
		expect(await h.stage.locator('.de').evaluate((el) => el.getBoundingClientRect().height)).toBe(144);
		await h.set('language', 'python');
		await expect.poll(() => ev(h, 'return m.editor.getDiffEditors()[0].getModel().modified.getLanguageId()')).toBe('python');
		await h.set('original', 'changed\n');
		await expect.poll(() => ev(h, 'return m.editor.getDiffEditors()[0].getOriginalEditor().getValue()')).toBe('changed\n');
		await h.mount('DiffEditor', { sideBySide: true, readonly: false, language: 'sql' }, { props: { height: 'fill' } });
		await expect(h.stage.locator('.de')).toHaveCSS('height', /px/);
		await h.mount('DiffEditor', { sideBySide: true, readonly: false, language: 'sql' }, { props: { height: 150 } });
		expect(await h.stage.locator('.de').evaluate((el) => el.getBoundingClientRect().height)).toBe(150);
	});

	test('replaced while a diff is being computed, it throws nothing (a slow worker)', async ({ h }) => {
		// Every diff first pings the editor worker and only then sends it the models. Replaced during that round trip (the CI flake on
		// the test above, on slow runners), the editor's models were gone when the request went out, while the next editor kept the
		// worker alive. The worker found no models, and since Monaco never cancels the diff of a view model it made itself, it threw
		// "no diff result available". Holding every message to the worker back makes that window wide enough to hit every time.
		await mountEditor(h, 'DiffEditor', { sideBySide: true, readonly: false, language: 'sql' }, { bind: ['original'] });
		await expect.poll(() => ev(h, 'return !!m.editor.getDiffEditors()[0].getLineChanges()'), { timeout: 30_000 }).toBe(true);
		await h.page.evaluate(() => {
			const post = Worker.prototype.postMessage;
			(window as any).__unslow = () => (Worker.prototype.postMessage = post);
			Worker.prototype.postMessage = function (this: Worker, ...args: unknown[]) { setTimeout(() => post.apply(this, args as never), 600); };
		});
		try {
			await h.set('original', 'changed\n'); // the diff is computed again 200 ms later
			await h.settle(350);
			// replace it (not h.mount, which forgets the errors seen so far)
			await h.page.evaluate(() => (window as any).__h.mount('DiffEditor', { sideBySide: true, readonly: false, language: 'sql' }, { props: { height: 150 } }));
			await h.settle(1800); // the ping answers, and the old diff goes on without its models
		} finally {
			await h.page.evaluate(() => (window as any).__unslow());
		}
		expect(h.errors).toEqual([]);
		await expect.poll(() => ev(h, 'return m.editor.getDiffEditors().length')).toBe(1);
	});

	test('follows the theme and unmounts cleanly', async ({ h }) => {
		await mountEditor(h, 'DiffEditor', { sideBySide: true, readonly: false, language: 'sql' });
		await h.theme('dark');
		await expect(h.stage.locator('.monaco-diff-editor .monaco-editor.vs-dark').first()).toBeVisible();
		await h.theme('light');
		await h.page.evaluate(() => (document.documentElement.dataset.density = 'compact'));
		await expect.poll(() => ev(h, 'return m.editor.getDiffEditors()[0].getModifiedEditor().getRawOptions().fontSize')).toBe(13);
		await h.page.evaluate(() => document.documentElement.removeAttribute('data-density'));
		await h.clear();
		expect(await ev(h, 'return [m.editor.getDiffEditors().length, m.editor.getModels().filter((x) => x.uri.scheme === "inmemory").length]')).toEqual([0, 0]);
	});

	test('unmounting before Monaco has loaded creates nothing', async ({ h }) => {
		await mountEditor(h, 'DiffEditor', { sideBySide: true, readonly: false, language: 'sql' });
		await h.page.evaluate(async () => { const p = (window as any).__h.mount('DiffEditor', {}); (window as any).__h.clear(); await p; });
		await h.settle(300);
		expect(await ev(h, 'return m.editor.getDiffEditors().length')).toBe(0);
	});

	test('a failed load says so', async ({ h, browser }) => {
		await withFreshPage(browser, originOf(h), async (f) => {
			await f.page.route(/monaco-editor/, (r) => r.abort());
			await f.mount('DiffEditor', {});
			await expect(f.stage.getByRole('alert')).toContainText('could not be loaded');
		});
	});
});
