import { test, expect, Harness } from './fixtures';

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

test.describe('SQL dialects', () => {
	test('modelLanguage maps each dialect to a Monarch language and leaves everything else alone', async ({ h }) => {
		const M = (l: string, d?: string) => h.lib('codeLang.modelLanguage', l, d);
		expect(await M('sql')).toBe('sql');
		expect(await M('sql', 'standard')).toBe('sql');
		expect(await M('sql', 'postgres')).toBe('pgsql');
		expect(await M('sql', 'mysql')).toBe('mysql');
		expect(await M('sql', 'sqlite')).toBe('truss-sqlite');
		expect(await M('sql', 'mssql')).toBe('sql');
		expect(await M('typescript', 'postgres')).toBe('typescript');
		expect(await h.lib('codeLang.detectLanguage', 'q.psql')).toBe('pgsql');
		expect(await h.lib('codeLang.detectLanguage', 'q.pgsql')).toBe('pgsql');
	});

	test('the editor model uses the dialect, and follows it while open', async ({ h }) => {
		await mountEditor(h, 'CodeEditor', { language: 'sql' }, { bind: ['dialect'], props: { dialect: 'postgres' } });
		const id = () => ev(h, 'return model.getLanguageId()');
		await expect.poll(id).toBe('pgsql');
		for (const [dialect, want] of [['mysql', 'mysql'], ['sqlite', 'truss-sqlite'], ['mssql', 'sql'], ['standard', 'sql'], ['postgres', 'pgsql']]) {
			await h.set('dialect', dialect);
			await expect.poll(id, dialect).toBe(want);
		}
		await h.set('dialect', undefined);
		await expect.poll(id).toBe('sql');
	});

	test('SQLite adds its keywords to the generic tokenizer; the other dialects do not', async ({ h }) => {
		await mountEditor(h, 'CodeEditor', { language: 'sql' }, { props: { dialect: 'sqlite' } });
		// the model appears once the dialect's language is registered, which loads its tokenizer first
		await expect.poll(() => ev(h, 'return model?.getLanguageId()'), { timeout: 15_000 }).toBe('truss-sqlite');
		// ROWID is one of the keywords SQLite adds (Monaco's generic list already has PRAGMA, VACUUM, GLOB…, so those cannot tell
		// the two apart). Monaco loads the generic `sql` tokenizer on first use and tokenizes plain text until then, which is why
		// this used to pass or fail on whether an earlier test on the worker's page had loaded it: the poll waits for the real one.
		const types = (lang: string) => ev<string[]>(h, `return m.editor.tokenize('select rowid', ${JSON.stringify(lang)})[0].map((t) => t.type)`);
		expect(await types('truss-sqlite')).toEqual(['keyword.sqlite', 'white.sqlite', 'keyword.sqlite']);
		await expect.poll(() => types('sql'), { timeout: 15_000 }).toEqual(['keyword.sql', 'white.sql', 'identifier.sql']);
		// registering twice reuses the first registration, and Monaco's own ids need nothing
		expect(await ev(h, "await __h.lib.codeMonaco.ensureLanguage(m, 'truss-sqlite'); await __h.lib.codeMonaco.ensureLanguage(m, 'pgsql'); return m.languages.getLanguages().filter((l) => l.id === 'truss-sqlite').length")).toBe(1);
		// and so does a second useMonaco() (the latest loader wins, and it forgets which setups ran; on the shared page another test may
		// already have done this, which registered SQLite a second time)
		expect(await ev(h, "__h.lib.codeMonacoDefault.useMonaco(); await __h.lib.codeMonaco.ensureLanguage(await __h.lib.codeMonaco.loadMonaco(), 'truss-sqlite'); return m.languages.getLanguages().filter((l) => l.id === 'truss-sqlite').length")).toBe(1);
		expect((await ev<string[]>(h, "return m.editor.tokenize('select rowid', 'truss-sqlite')[0].map((t) => t.type)"))[2]).toBe('keyword.sqlite');
	});

	test('a code block tokenizes with the dialect', async ({ h }) => {
		await h.mount('CodeBlock', { language: 'sql', dialect: 'sqlite' });
		const block = h.stage.locator('pre.cb');
		await expect(block.locator('.s-keyword').first()).toHaveText('SELECT');
		await h.mount('CodeBlock', { language: 'sql', dialect: 'postgres' });
		await expect(h.stage.locator('pre.cb').locator('.s-keyword').first()).toHaveText('SELECT');
		await h.mount('CodeBlock', { language: 'json', dialect: 'postgres' });
		await expect(h.stage.locator('pre.cb').locator('.s-number').first()).toHaveText('1');
	});
});

/**
 * How long to wait for diagnostics that need a language worker to (re)start. Monaco stops a language's worker whenever its
 * configuration changes (`setDiagnosticsOptions`, `setCompilerOptions`), so applying a schema or a TypeScript setup to an
 * editor whose model has already started the worker means a second cold start, and every schema change or removal another.
 * Each start loads the worker's whole module graph again (the TypeScript one carries the ~10 MB compiler); measured at 3–8 s
 * on one free core, two workers sharing a contended CI runner with coverage on need several times that. Only these waits get it.
 */
const WORKER_START = 30_000;
const personSchema = { type: 'object', properties: { name: { type: 'string', description: 'Full name' }, age: { type: 'number' } }, required: ['name'], additionalProperties: false };
const jsonMarkers = (h: Harness, uri?: string) =>
	ev<string[]>(h, `return m.editor.getModelMarkers({ owner: 'json'${uri ? `, resource: m.Uri.parse(${JSON.stringify(uri)})` : ''} }).map((k) => k.message)`);

test.describe('JSON schema', () => {
	test('an object schema drives diagnostics and completion', async ({ h }) => {
		await mountEditor(h, 'CodeEditor', { language: 'json' }, { props: { path: 'person.json', schema: personSchema, value: '{ "age": "old", "extra": 1 }' }, bind: ['value', 'schema'] });
		await expect.poll(() => jsonMarkers(h), { timeout: WORKER_START }).toEqual(expect.arrayContaining([expect.stringMatching(/Incorrect type.*number/), expect.stringMatching(/extra is not allowed/), expect.stringMatching(/Missing property "name"/)]));
		// completion offers the schema's properties
		await h.set('value', '{\n  \n}');
		await ev(h, 'ed.focus(); ed.setPosition({ lineNumber: 2, column: 3 }); ed.trigger("t", "editor.action.triggerSuggest", {})');
		const rows = h.page.locator('.suggest-widget .monaco-list-row');
		await expect(rows.filter({ hasText: 'name' })).toHaveCount(1);
		await expect(rows.filter({ hasText: 'age' })).toHaveCount(1);
		await h.page.keyboard.press('Escape');
		// a valid document has no problems
		await h.set('value', '{ "name": "Ada", "age": 36 }');
		await expect.poll(() => jsonMarkers(h)).toEqual([]);
		// another schema replaces the first, and removing it clears the diagnostics
		await h.set('schema', { type: 'object', properties: { name: { type: 'number' } } });
		await expect.poll(() => jsonMarkers(h), { timeout: WORKER_START }).toEqual([expect.stringMatching(/Incorrect type.*number/)]);
		await h.set('schema', undefined);
		await expect.poll(() => jsonMarkers(h), { timeout: WORKER_START }).toEqual([]);
		expect(await ev(h, 'return m.json.jsonDefaults.diagnosticsOptions.schemas.length')).toBe(0);
	});

	test('the schema is scoped to its editor and removed on unmount; two schemas never clash', async ({ h }) => {
		await mountEditor(h, 'CodeEditor', { language: 'json' }, { props: { path: 'one.json', schema: personSchema, value: '{ "name": 1 }' } });
		await expect.poll(() => jsonMarkers(h), { timeout: WORKER_START }).toEqual([expect.stringMatching(/Incorrect type.*string/)]);
		// a second model under another schema, in the same Monaco
		const second = await ev<string[]>(h, `
			const other = m.editor.createModel('{ "name": 1 }', 'json', m.Uri.parse('inmemory://other/two.json'));
			const off = __h.lib.codeMonaco.setJsonSchema(m, other, { type: 'object', properties: { name: { type: 'number' } } });
			const n = m.json.jsonDefaults.diagnosticsOptions.schemas.length;
			await new Promise((r) => setTimeout(r, 1200));
			const marks = m.editor.getModelMarkers({ resource: other.uri }).map((k) => k.message);
			off(); off(); other.dispose();
			return [String(n), ...marks]`);
		expect(second).toEqual(['2']);
		await expect.poll(() => jsonMarkers(h), { timeout: WORKER_START }).toEqual([expect.stringMatching(/Incorrect type.*string/)]);
		expect(await ev(h, 'return m.json.jsonDefaults.diagnosticsOptions.schemas.length')).toBe(1);
		await h.clear();
		expect(await h.page.evaluate(async () => (await (window as any).__h.lib.codeMonaco.loadMonaco()).json.jsonDefaults.diagnosticsOptions.schemas.length)).toBe(0);
	});

	test('a URL schema is shared by the models that use it and fetched by the worker', async ({ h }) => {
		await h.page.route('**/__schema/person.json', (route) => route.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(personSchema) }));
		const url = `${new URL(h.page.url()).origin}/__schema/person.json`;
		await mountEditor(h, 'CodeEditor', { language: 'json' }, { props: { path: 'url.json', schema: url, value: '{ "name": 1 }' } });
		const opts = await ev<any>(h, `
			const other = m.editor.createModel('{}', 'json', m.Uri.parse('inmemory://other/shared.json'));
			const off = __h.lib.codeMonaco.setJsonSchema(m, other, ${JSON.stringify(url)});
			const o = m.json.jsonDefaults.diagnosticsOptions;
			const r = { schemas: o.schemas.map((s) => [s.uri, s.fileMatch.length, !!s.schema]), request: o.enableSchemaRequest };
			off(); other.dispose();
			return r`);
		expect(opts).toEqual({ schemas: [[url, 2, false]], request: true });
		await expect.poll(() => jsonMarkers(h), { timeout: WORKER_START }).toEqual([expect.stringMatching(/Incorrect type.*string/)]);
	});
});

const tsLib = 'declare function trussHello(n: number): string;';
const tsLibs = { extraLibs: [{ content: tsLib, filePath: 'file:///truss-hello.d.ts' }] };
const tsMarkers = (h: Harness) => ev<string[]>(h, "return m.editor.getModelMarkers({ owner: 'typescript' }).map((k) => k.message)");

test.describe('TypeScript setup', () => {
	test('defaults, overrides, and an extra lib that shows up in diagnostics and completions', async ({ h }) => {
		await mountEditor(h, 'CodeEditor', { language: 'typescript' }, {
			props: { path: 'a.ts', value: 'const s: string = trussHello("x");\ntrussHel', typescript: { compilerOptions: { noImplicitAny: false }, ...tsLibs } }, bind: ['value']
		});
		const opts = await ev<any>(h, 'return m.typescript.typescriptDefaults.getCompilerOptions()');
		expect(opts).toMatchObject({ target: 99, module: 99, strict: true, allowNonTsExtensions: true, noEmit: true, noImplicitAny: false });
		// the TypeScript worker starts on first use and restarts on the compiler options (see WORKER_START)
		await expect.poll(() => tsMarkers(h), { timeout: WORKER_START }).toEqual(expect.arrayContaining([expect.stringMatching(/'string' is not assignable to parameter of type 'number'|Argument of type '"x"'/)]));
		await ev(h, 'ed.focus(); ed.setPosition({ lineNumber: 2, column: 9 }); ed.trigger("t", "editor.action.triggerSuggest", {})');
		await expect(h.page.locator('.suggest-widget .monaco-list-row').filter({ hasText: 'trussHello' }).first()).toBeVisible({ timeout: 15_000 });
		await h.page.keyboard.press('Escape');
		// fixing the call clears the error
		await h.set('value', 'const s: string = trussHello(1);\n');
		await expect.poll(() => tsMarkers(h), { timeout: 15_000 }).toEqual([]);
		// unmounting removes the lib and restores the options
		await h.clear();
		const after = await h.page.evaluate(async () => {
			const m = await (window as any).__h.lib.codeMonaco.loadMonaco();
			const d = m.typescript.typescriptDefaults;
			return { libs: Object.keys(d.getExtraLibs()).filter((k) => k.includes('truss-hello')), strict: d.getCompilerOptions().strict };
		});
		expect(after).toEqual({ libs: [], strict: undefined });
	});

	test('without extra libs or options the defaults still apply; several setups merge and unwind in any order', async ({ h }) => {
		await mountEditor(h, 'CodeEditor', { language: 'typescript' }, { props: { path: 'b.ts', typescript: {} } });
		const r = await ev<any>(h, `
			const d = m.typescript.typescriptDefaults;
			const mon = __h.lib.codeMonaco;
			const a = d.getCompilerOptions();
			const off1 = mon.setupTypeScript(m, { compilerOptions: { target: 5, strict: false }, extraLibs: [{ content: 'declare const one: 1;' }] });
			const b = d.getCompilerOptions();
			const off2 = mon.setupTypeScript(m, { compilerOptions: { target: 7 } });
			const c = d.getCompilerOptions();
			off1();
			const e = d.getCompilerOptions();
			off2();
			const f = d.getCompilerOptions();
			return [a, b, c, e, f].map((o) => [o.target, o.strict])`);
		// editor's setup (ESNext, strict) -> ES5 non-strict -> a later 7 (strict stays off) -> the first removed (strict is back to the default) -> the third removed
		expect(r).toEqual([[99, true], [5, false], [7, false], [7, true], [99, true]]);
	});
});

test.describe('hover and suggest widgets look like the truss popover', () => {
	/** The probe carries the Popover's own declarations; the widget must compute to the same. */
	const props = ['backgroundColor', 'color', 'borderTopColor', 'borderTopWidth', 'borderTopLeftRadius', 'boxShadow', 'fontFamily', 'fontSize'] as const;
	const probe = (h: Harness) => h.page.evaluate((ps) => {
		const el = document.createElement('div');
		el.style.cssText = 'position:fixed;background:var(--tr-surface-container-low);color:var(--tr-on-surface);border:1px solid var(--tr-outline-variant);border-radius:var(--tr-radius-md);box-shadow:var(--tr-elevation-2);font-family:var(--tr-font-sans);font-size:var(--tr-text-sm)';
		document.getElementById('stage')!.appendChild(el);
		const cs = getComputedStyle(el);
		const r = Object.fromEntries(ps.map((p) => [p, cs[p]]));
		el.remove();
		return r;
	}, props);
	const widget = (h: Harness, sel: string) => h.page.evaluate(([s, ps]) => {
		const cs = getComputedStyle(document.querySelector(s as string)!);
		return Object.fromEntries((ps as readonly string[]).map((p) => [p, (cs as any)[p]]));
	}, [sel, props] as const);

	for (const mode of ['light', 'dark'] as const) {
		test(`hover and suggest match the popover surface, border, radius, shadow and fonts (${mode})`, async ({ h }) => {
			await mountEditor(h, 'CodeEditor', { language: 'sql', markers: true }, { props: { value: 'select', completions: undefined }, fns: { completions: '() => () => [{ label: "select_all", detail: "d" }]' } });
			await h.theme(mode);
			await h.settle(300);
			await focusEditor(h);
			await ev(h, 'ed.setPosition({ lineNumber: 1, column: 2 }); ed.trigger("t", "editor.action.showHover", {})');
			await expect(h.page.locator('.monaco-hover:not(.hidden)').first()).toBeVisible();
			expect(await widget(h, '.monaco-resizable-hover')).toEqual(await probe(h));
			await h.page.keyboard.press('Escape');
			await ev(h, 'ed.setPosition({ lineNumber: 1, column: 7 }); ed.trigger("t", "editor.action.triggerSuggest", {})');
			await expect(h.page.locator('.suggest-widget .monaco-list-row').first()).toBeVisible();
			expect(await widget(h, '.suggest-widget')).toEqual(await probe(h));
		});
	}

	test('the built Monaco theme colours the same widgets from the popover token', async ({ h }) => {
		const pal = await h.lib('codeTheme.buildPalette', {}, 'light');
		expect(pal.popover).toBe('#f4f5fa');
		const colors = (await h.lib('codeTheme.monacoTheme', pal)).colors;
		for (const k of ['editorHoverWidget.background', 'editorSuggestWidget.background']) expect(colors[k]).toBe(pal.popover);
	});
});

test.describe('truss hotkeys', () => {
	/** Registers an app-level truss hotkey that counts its presses (allowed while typing, as an app-wide save would be). */
	const appKeys = (h: Harness) => h.page.evaluate(() => {
		const w = window as any;
		w.__app = { s: 0, enter: 0 };
		w.__unreg = [
			w.__h.api.hotkeys.register('mod+s', () => w.__app.s++, { allowInInput: true }),
			w.__h.api.hotkeys.register('mod+enter', () => w.__app.enter++, { allowInInput: true })
		];
	});
	const counts = (h: Harness) => h.page.evaluate(() => (window as any).__app);
	const cleanup = (h: Harness) => h.page.evaluate(() => { for (const u of (window as any).__unreg ?? []) u(); (window as any).__unreg = []; });

	test('in the editor mod+s and mod+enter call the callbacks and the app hotkeys do not also fire', async ({ h }) => {
		await mountEditor(h, 'CodeEditor', { handlers: true });
		await appKeys(h);
		try {
			await focusEditor(h);
			await h.page.keyboard.press('Control+s');
			await h.page.keyboard.press('Control+Enter');
			await expect.poll(async () => (await h.events('save')).length + (await h.events('run')).length).toBe(2);
			expect(await counts(h)).toEqual({ s: 0, enter: 0 });
			// Monaco did not also run "insert line below"
			expect(await ev(h, 'return model.getLineCount()')).toBe(4);
			// outside the editor the app's hotkeys handle the same keys
			await h.page.locator('body').click({ position: { x: 2, y: 2 } });
			await h.page.keyboard.press('Control+s');
			await h.page.keyboard.press('Control+Enter');
			expect(await counts(h)).toEqual({ s: 1, enter: 1 });
			expect(await h.events('save')).toHaveLength(1);
		} finally {
			await cleanup(h);
		}
	});

	test('without callbacks Control+S is left to the app and Control+Enter to Monaco', async ({ h }) => {
		await mountEditor(h, 'CodeEditor', { handlers: false }, { props: { value: 'one' }, bind: ['value'] });
		await appKeys(h);
		try {
			await focusEditor(h);
			await h.page.keyboard.press('Control+s');
			await h.page.keyboard.press('Control+Enter');
			// Control+S reaches the app; Control+Enter is Monaco's own "insert line below", which keeps it
			expect(await counts(h)).toEqual({ s: 1, enter: 0 });
			await expect.poll(() => h.val('value')).toBe('one\n');
		} finally {
			await cleanup(h);
		}
	});

	test('other keys and modifiers pass through untouched', async ({ h }) => {
		await mountEditor(h, 'CodeEditor', { handlers: true }, { props: { value: '' }, bind: ['value'] });
		await focusEditor(h);
		await h.page.keyboard.type('s');
		await h.page.keyboard.press('Control+Shift+s');
		await h.page.keyboard.press('Control+a');
		await expect.poll(() => h.val('value')).toBe('s');
		expect(await h.events('save')).toHaveLength(0);
	});
});
