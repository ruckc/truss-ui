<script module lang="ts">
	import { useMonacoByDefault } from './monaco-default.js';
	// bundling an editor is what opts the app into Monaco: unless the app registered its own loader, use the built-in one
	useMonacoByDefault();

	export type CodeEditorLabels = {
		/** Accessible name of the editor. */
		codeEditor: string;
		/** Name of the placeholder shown while the editor loads. */
		loading: string;
		/** Shown when the editor could not be loaded; `reason` is the loader's error message. */
		loadFailed: (reason: string) => string;
		/** Screen-reader description of the editor: how to leave it with Tab. */
		tabHint: string;
	};
	const DEFAULTS: CodeEditorLabels = {
		codeEditor: 'Code editor',
		loading: 'Loading editor',
		loadFailed: (reason) => `The editor could not be loaded: ${reason}`,
		tabHint: 'Tab moves focus out of the editor when you press Control plus M; press Control plus M again to make Tab insert indentation.'
	};
</script>

<script lang="ts">
	import { useLabels } from './labels.js';
	import { csstext } from './cssvars.js';
	import SsrStyle from './SsrStyle.svelte';
	import { prepareMonacoCsp } from './monaco-csp.js';
	// with a CSP nonce configured, Monaco's own styles get it too (a no-op without one)
	prepareMonacoCsp();
	import { onMount } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { Skeleton, matches } from '@ruckc/truss-ui';
	import type * as Monaco from 'monaco-editor';
	import { loadMonaco, applyTheme, ensureLanguage, setJsonSchema, setupTypeScript, type MonacoApi, type TypeScriptSetup } from './monaco.js';
	import { resolveLanguage, modelLanguage, type SqlDialect } from './lang.js';
	import { watchTheme, fontMetrics, type Metrics } from './theme.js';
	import { toMonacoMarker, toMonacoCompletion, completionProvider, type CompletionsOption } from './editor-util.js';
	import type { CodeMarker } from './types.js';
	import { codeEditorDefaults } from './editor-defaults.svelte.js';

	let {
		value = $bindable(''),
		files = $bindable(),
		language,
		dialect,
		schema,
		typescript,
		path,
		readonly = false,
		minimap,
		lineNumbers,
		wordWrap,
		height = 320,
		screenReader,
		label,
		markers = [],
		completions,
		autoSurround,
		autoClosingBrackets,
		autoClosingQuotes,
		options,
		onchange,
		onsave,
		onrun,
		onready,
		labels,
		class: klass = '',
		style,
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'onchange' | 'onsave' | 'onrun' | 'onready'> & {
		/** The document text. One model per `path` keeps each tab's undo history; the text you bind belongs to the current `path`. */
		value?: string;
		/** Controlled documents keyed by path: `path` picks the active one and edits write back to `files[path]`, so switching `path` can never carry one file's text into another's model. Wins over `value` as the source of the text (`value` still mirrors the active text). Recommended for tabs. */
		files?: Record<string, string>;
		/** A Monaco language id (`sql`, `typescript`, `yaml`, ...). Defaults to the language of `path`'s extension, else plain text. */
		language?: string;
		/** The SQL flavour for `language="sql"`: Monaco's tokenizer for `postgres` (`pgsql`) and `mysql`; `sqlite` is the generic SQL tokenizer plus the SQLite keywords; `standard` and `mssql` use Monaco's `sql`, which is Transact-SQL flavoured. Ignored for other languages. */
		dialect?: SqlDialect;
		/** For `language="json"`: a JSON schema object, or the URL of one (fetched by the JSON worker, so it must allow CORS). Drives diagnostics, completion and hover for this editor's document only. */
		schema?: object | string;
		/** For `language="typescript"`: compiler options and extra declaration files for Monaco's TypeScript service. The service is global; see the docs for how several editors combine. */
		typescript?: TypeScriptSetup;
		/** A file name or path. Each distinct path gets its own model (text, undo history, view state), so switching `path` is switching tabs. */
		path?: string;
		readonly?: boolean;
		minimap?: boolean;
		lineNumbers?: boolean;
		wordWrap?: boolean;
		/** A pixel height, any CSS length, or `'fill'` to take the height of the parent (which needs a definite height). */
		height?: number | string | 'fill';
		/** `auto` follows the operating system's screen reader detection; `on` forces Monaco's screen-reader mode, `off` disables it. */
		screenReader?: 'auto' | 'on' | 'off';
		/** The accessible name of the editor (default: "Code editor"). */
		label?: string;
		/** Diagnostics for the current model. */
		markers?: CodeMarker[];
		/** Called as the user types or invokes suggestions; return the items to offer (may be async). Pass `{ provide, triggerCharacters }` to also open suggestions when one of those characters is typed (for example `['.']`). */
		completions?: CompletionsOption;
		/** What typing an opening bracket or quote does to the selection: wrap it (`languageDefined`, `quotes`, `brackets`) or replace it (`never`). Monaco's `autoSurround`. */
		autoSurround?: 'languageDefined' | 'quotes' | 'brackets' | 'never';
		/** Whether typing `(`, `[` or `{` inserts the closing one. Monaco's `autoClosingBrackets`. */
		autoClosingBrackets?: 'always' | 'languageDefined' | 'beforeWhitespace' | 'never';
		/** Whether typing a quote inserts the closing one. Monaco's `autoClosingQuotes`. */
		autoClosingQuotes?: 'always' | 'languageDefined' | 'beforeWhitespace' | 'never';
		/** Any Monaco `IStandaloneEditorConstructionOptions`, applied after the props above (for example `{ lightbulb: { enabled: 'on' } }` to bring back the quick-fix bulb, which is off by default because Monaco gives it no accessible name). */
		options?: Monaco.editor.IStandaloneEditorConstructionOptions;
		/** Fires with the new text after every edit made by the user. */
		onchange?: (value: string) => void;
		/** Ctrl/Cmd+S (`mod+s`) while the editor has focus; the event is stopped there so app-level truss hotkeys do not also fire. While unset, the browser's and the app's own handling is left alone. */
		onsave?: (value: string) => void;
		/** Ctrl/Cmd+Enter (`mod+enter`), with the same focus and propagation rules as `onsave`. While unset, Monaco's "insert line below" keeps the shortcut. */
		onrun?: (value: string) => void;
		/** The Monaco editor is created: gives you the instance and the Monaco namespace for anything not covered by props. */
		onready?: (editor: Monaco.editor.IStandaloneCodeEditor, monaco: MonacoApi) => void;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<CodeEditorLabels>;
	} = $props();

	const L = useLabels('CodeEditor', DEFAULTS, () => labels);

	const id = $props.id();
	let host: HTMLDivElement;
	let monaco = $state.raw<MonacoApi>();
	let editor = $state.raw<Monaco.editor.IStandaloneCodeEditor>();
	let model = $state.raw<Monaco.editor.ITextModel>();
	let metrics = $state.raw<Metrics>(fontMetrics());
	let failed = $state<string>();
	const ready = $derived(!!editor);

	const models = new Map<string, Monaco.editor.ITextModel>();
	const views = new Map<string, Monaco.editor.ICodeEditorViewState | null>();
	let current: string | undefined;
	let external = false;
	let contentSub: Monaco.IDisposable | undefined;
	let keySub: Monaco.IDisposable | undefined;

	const lang = $derived(resolveLanguage(language, path));
	/** The Monaco language of the models: `lang`, or the SQL dialect's tokenizer once that is registered. */
	let mlang = $state<string>();
	const target = $derived(modelLanguage(lang, dialect));
	const css = $derived(height === 'fill' ? '100%' : typeof height === 'number' ? `${height}px` : height);

	/** The focusable Monaco editor instance, once loaded. */
	export const getEditor = () => editor;
	export const focus = () => editor?.focus();

	/** The value last known to match the current model. A `path` change that leaves `value` equal to it has not been given its new value yet. */
	let synced: string | undefined;
	/** The path changed but `value` has not followed yet; the model is left alone until it does. */
	let awaiting = false;
	/** Models created while awaiting hold a placeholder that the arriving value replaces outright. */
	const pristine = new Set<string>();

	function modelFor(m: MonacoApi, key: string, text: string): Monaco.editor.ITextModel {
		let mdl = models.get(key);
		if (!mdl) {
			const uri = m.Uri.from({ scheme: 'inmemory', authority: `truss-${id}`, path: '/' + key.replace(/^\/+/, '') });
			mdl = m.editor.createModel(text, mlang, uri);
			models.set(key, mdl);
		}
		return mdl;
	}

	onMount(() => {
		let dead = false;
		let stop = () => {};
		loadMonaco().then(
			(m) => {
				if (dead) return;
				monaco = m;
				metrics = applyTheme(m, host).metrics;
				const ed = m.editor.create(host, { automaticLayout: true, fixedOverflowWidgets: true, scrollBeyondLastLine: false, model: null });
				// the shortcuts claim their keys only while the matching callback is set, so Monaco's own bindings (and the app's hotkeys) stay otherwise;
				// when claimed the event stops here, before Monaco's keybinding service and before it can reach the window-level truss hotkeys
				keySub = ed.onKeyDown((e) => {
					const cb = matches(e.browserEvent, 'mod+s') ? onsave : matches(e.browserEvent, 'mod+enter') ? onrun : undefined;
					if (!cb) return;
					e.preventDefault();
					e.stopPropagation();
					cb(ed.getValue());
				});
				stop = watchTheme(host, () => (metrics = applyTheme(m, host).metrics));
				editor = ed;
				onready?.(ed, m);
			},
			(e: unknown) => { failed = String(e); }
		);
		return () => {
			dead = true;
			stop();
			contentSub?.dispose();
			keySub?.dispose();
			editor?.dispose();
			for (const mdl of models.values()) mdl.dispose();
			models.clear();
		};
	});

	$effect(() => {
		const m = monaco, id = target;
		if (!m) return;
		let stale = false;
		ensureLanguage(m, id).then(() => { if (!stale) mlang = id; });
		return () => { stale = true; };
	});

	// the model follows `path`; its text follows `files[path]`, or `value` once it has caught up with `path`
	$effect(() => {
		const m = monaco, ed = editor, id = mlang;
		if (!m || !ed || !id) return;
		const key = path ?? '';
		const text = files ? (files[key] ?? '') : value;
		const switching = current !== key;
		if (!files && switching && current !== undefined && text === synced) awaiting = true;
		const fresh = !models.has(key);
		const mdl = modelFor(m, key, text);
		if (fresh && awaiting) pristine.add(key);
		if (switching) {
			if (current !== undefined) views.set(current, ed.saveViewState());
			ed.setModel(mdl);
			if (views.get(key)) ed.restoreViewState(views.get(key)!);
			current = key;
			model = mdl;
			contentSub?.dispose();
			contentSub = mdl.onDidChangeContent(() => {
				if (external) return;
				const v = mdl.getValue();
				if (files) files = { ...files, [key]: v };
				value = synced = v;
				awaiting = false;
				onchange?.(v);
			});
		}
		if (mdl.getLanguageId() !== id) m.editor.setModelLanguage(mdl, id);
		if (awaiting && text === synced) return; // `path` moved but `value` is still the previous file's text: leave this model alone
		if (mdl.getValue() !== text) {
			external = true;
			if (pristine.delete(key)) mdl.setValue(text);
			else {
				ed.executeEdits('truss-bind', [{ range: mdl.getFullModelRange(), text }]);
				ed.pushUndoStop();
			}
			external = false;
		}
		pristine.delete(key);
		awaiting = false;
		synced = text;
	});

	// options: props first (else the `configureCodeEditor` defaults, else Monaco's), then the passthrough, then the theme's type metrics
	$effect(() => {
		if (!editor) return;
		const dflt = codeEditorDefaults();
		editor.updateOptions({
			readOnly: readonly,
			minimap: { enabled: minimap ?? dflt.minimap ?? false },
			lineNumbers: (lineNumbers ?? dflt.lineNumbers ?? true) ? 'on' : 'off',
			wordWrap: (wordWrap ?? dflt.wordWrap ?? false) ? 'on' : 'off',
			accessibilitySupport: screenReader ?? dflt.screenReader ?? 'auto',
			ariaLabel: label ?? L.codeEditor,
			autoSurround: autoSurround ?? dflt.autoSurround ?? 'languageDefined',
			autoClosingBrackets: autoClosingBrackets ?? dflt.autoClosingBrackets ?? 'languageDefined',
			autoClosingQuotes: autoClosingQuotes ?? dflt.autoClosingQuotes ?? 'languageDefined',
			// Monaco's quick-fix bulb is a listbox without an accessible name; keep it off unless you opt in through `options`
			lightbulb: { enabled: 'off' as Monaco.editor.ShowLightbulbIconMode },
			fontSize: metrics.fontSize,
			lineHeight: metrics.lineHeight,
			fontFamily: metrics.fontFamily,
			...dflt.options,
			...options
		});
	});

	$effect(() => {
		const m = monaco, mdl = model, s = schema;
		if (!m || !mdl || s == null) return;
		return setJsonSchema(m, mdl, typeof s === 'string' ? s : $state.snapshot(s));
	});

	$effect(() => {
		const m = monaco, setup = typescript;
		if (!m || !setup) return;
		return setupTypeScript(m, $state.snapshot(setup));
	});

	$effect(() => {
		const m = monaco, mdl = model;
		if (!m || !mdl) return;
		m.editor.setModelMarkers(mdl, 'truss', markers.map((k) => toMonacoMarker(k, m.MarkerSeverity, mdl.getLineContent(Math.min(Math.max(k.line, 1), mdl.getLineCount())))));
		return () => m.editor.setModelMarkers(mdl, 'truss', []);
	});

	const triggers = $derived(completionProvider(completions)?.triggerCharacters?.join(''));
	$effect(() => {
		const m = monaco, id = mlang, on = !!completions, trig = triggers;
		if (!m || !id || !on) return;
		const d = m.languages.registerCompletionItemProvider(id, {
			...(trig ? { triggerCharacters: [...trig] } : {}),
			provideCompletionItems: async (mdl, pos) => {
				if (mdl !== model) return { suggestions: [] };
				const w = mdl.getWordUntilPosition(pos);
				const items = (await completionProvider(completions)?.provide({ value: mdl.getValue(), language: lang, path, line: pos.lineNumber, col: pos.column, word: w.word, prefix: mdl.getLineContent(pos.lineNumber).slice(0, pos.column - 1) })) ?? [];
				const range = { startLineNumber: pos.lineNumber, endLineNumber: pos.lineNumber, startColumn: w.startColumn, endColumn: w.endColumn };
				return { suggestions: items.map((i) => toMonacoCompletion(i, m.languages.CompletionItemKind, range, m.languages.CompletionItemInsertTextRule.InsertAsSnippet)) };
			}
		});
		return () => d.dispose();
	});
</script>

<SsrStyle uid={id} rules={{ '': `${css ? `height:${css};` : ''}${style ?? ''}` }} />
<div {...rest} data-sv={id} class="ce {klass}" {@attach csstext(() => `${css ? `height:${css};` : ''}${style ?? ''}`)} data-ready={ready} role="group" aria-label={label ?? L.codeEditor} aria-describedby="ce-hint-{id}">
	<div class="mount" bind:this={host}></div>
	{#if !ready}
		<div class="ph">
			{#if failed}<p role="alert">{L.loadFailed(failed)}</p>{:else}<Skeleton variant="rect" height="100%" label={L.loading} />{/if}
		</div>
	{/if}
	<span class="vh" id="ce-hint-{id}">{L.tabHint}</span>
</div>

<style>
	.ce {
		position: relative; min-height: 96px; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md);
		overflow: hidden; background: var(--tr-surface); font-family: var(--tr-font-sans);
	}
	.ce:focus-within { border-color: var(--tr-primary); box-shadow: var(--tr-focus-ring); }
	.mount { position: absolute; inset: 0; }
	.ph { position: absolute; inset: 0; display: grid; }
	.ph :global(.sk-root) { display: block; width: 100%; height: 100%; }
	.ph p { margin: auto; padding: var(--tr-space-4); color: var(--tr-danger); font-size: var(--tr-text-md); }
	.vh { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
	/* hovers, suggestions and menus get the tooltip look */
	.ce :global(.monaco-resizable-hover), .ce :global(.suggest-widget) {
		background: var(--tr-surface-container-low); color: var(--tr-on-surface); border: 1px solid var(--tr-outline-variant);
		border-radius: var(--tr-radius-md); box-shadow: var(--tr-elevation-2); font-family: var(--tr-font-sans); font-size: var(--tr-text-sm); overflow: hidden;
	}
	.ce :global(.monaco-hover) { background: transparent; color: inherit; font-family: inherit; font-size: inherit; }
	.ce :global(.suggest-widget .monaco-list .monaco-list-row) { border-radius: var(--tr-radius-sm); }
</style>
