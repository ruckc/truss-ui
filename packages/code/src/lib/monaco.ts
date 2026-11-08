import type * as Monaco from 'monaco-editor';
import { readTheme, monacoTheme, type Theme } from './theme.js';
import { SQLITE_ID, SQLITE_KEYWORDS } from './lang.js';

export type MonacoApi = typeof Monaco;

let pending: Promise<MonacoApi> | undefined;

/** A worker constructor, as produced by Vite's `?worker` imports. */
export type WorkerFactory = () => Worker;
const workers: Record<string, () => Promise<WorkerFactory>> = {
	json: () => import('monaco-editor/language/json/json.worker.js?worker').then((m) => () => new m.default()),
	css: () => import('monaco-editor/language/css/css.worker.js?worker').then((m) => () => new m.default()),
	html: () => import('monaco-editor/language/html/html.worker.js?worker').then((m) => () => new m.default()),
	typescript: () => import('monaco-editor/language/typescript/ts.worker.js?worker').then((m) => () => new m.default()),
	editor: () => import('monaco-editor/editor/editor.worker.js?worker').then((m) => () => new m.default())
};
/** Monaco's worker label to the kind of worker that serves it. */
export const workerKind = (label: string): string =>
	label === 'json' ? 'json' : ['css', 'scss', 'less'].includes(label) ? 'css' : ['html', 'handlebars', 'razor'].includes(label) ? 'html' : ['typescript', 'javascript'].includes(label) ? 'typescript' : 'editor';

/**
 * Loads Monaco once (a separate chunk, never during SSR) and wires its workers through the bundler:
 * every language service worker is its own lazy chunk that is fetched only when that language is used.
 * If the app already set `self.MonacoEnvironment`, it is left alone.
 */
export function loadMonaco(): Promise<MonacoApi> {
	if (!pending) {
		pending = (async () => {
			const g = globalThis as { MonacoEnvironment?: Monaco.Environment };
			if (!g.MonacoEnvironment) {
				const cache = new Map<string, WorkerFactory>();
				const ready = Promise.all(Object.entries(workers).map(async ([k, load]) => cache.set(k, await load())));
				await ready;
				g.MonacoEnvironment = { getWorker: (_id: string, label: string) => cache.get(workerKind(label))!() };
			}
			return (await import('monaco-editor')) as MonacoApi;
		})();
		pending.catch(() => { pending = undefined; }); // a failed load (offline, blocked chunk) can be retried by the next mount
	}
	return pending;
}

/** Defines and selects the Truss theme for the tokens in effect at `host`. Monaco themes are global, so the last editor to call this wins. */
export function applyTheme(monaco: MonacoApi, host: Element): Theme {
	const theme = readTheme(host);
	const name = `truss-${theme.mode}`;
	monaco.editor.defineTheme(name, monacoTheme(theme.palette) as Monaco.editor.IStandaloneThemeData);
	monaco.editor.setTheme(name);
	return theme;
}

// ───── SQL dialects

const registered = new Map<string, Promise<void>>();
/**
 * Makes `id` a usable language. Monaco's own ids need nothing (they load on first use); `truss-sqlite` is registered here once, as Monaco's
 * generic SQL tokenizer with the SQLite keywords added.
 */
export function ensureLanguage(monaco: MonacoApi, id: string): Promise<void> {
	if (id !== SQLITE_ID) return Promise.resolve();
	let p = registered.get(id);
	if (!p) {
		p = (async () => {
			monaco.languages.register({ id, aliases: ['SQLite'] });
			const { conf, language } = await import('monaco-editor/languages/definitions/sql/sql.js');
			monaco.languages.setLanguageConfiguration(id, conf);
			monaco.languages.setMonarchTokensProvider(id, { ...language, tokenPostfix: '.sqlite', keywords: [...language.keywords, ...SQLITE_KEYWORDS] });
		})();
		registered.set(id, p);
	}
	return p;
}

// ───── JSON schemas

interface SchemaEntry { uri: string; fileMatch: string[]; schema?: object }
const schemas = new Map<string, SchemaEntry>();
let schemaSeq = 0;

/** Hands the JSON language service every live schema: one entry per URL (shared by the models that use it) or per inline schema. */
function pushSchemas(monaco: MonacoApi) {
	const byUri = new Map<string, SchemaEntry>();
	for (const e of schemas.values()) {
		const seen = byUri.get(e.uri);
		if (seen) seen.fileMatch.push(...e.fileMatch);
		else byUri.set(e.uri, { ...e, fileMatch: [...e.fileMatch] });
	}
	const list = [...byUri.values()];
	const defaults = monaco.json.jsonDefaults;
	defaults.setDiagnosticsOptions({ ...defaults.diagnosticsOptions, validate: true, enableSchemaRequest: list.some((e) => !e.schema), schemas: list });
}

/**
 * Validates and completes one model against a JSON schema: an object, or the URL of one (fetched by the JSON worker, so it must allow CORS).
 * The schema is matched on the model's own URI, so editors with different schemas never meet. Returns the function that removes it.
 */
export function setJsonSchema(monaco: MonacoApi, model: Monaco.editor.ITextModel, schema: object | string): () => void {
	const key = model.uri.toString();
	const entry: SchemaEntry = typeof schema === 'string' ? { uri: schema, fileMatch: [key] } : { uri: `inmemory://truss-schema/${++schemaSeq}.json`, fileMatch: [key], schema };
	schemas.set(key, entry);
	pushSchemas(monaco);
	return () => {
		schemas.delete(key);
		pushSchemas(monaco);
	};
}

// ───── TypeScript language service

export interface TypeScriptSetup {
	/** Merged over the defaults: target and module `ESNext`, bundler-style resolution, `strict`, `allowNonTsExtensions`, `noEmit`. */
	compilerOptions?: Monaco.typescript.CompilerOptions;
	/** Declaration files (or any source) the editor's code can see, such as your API's types. `filePath` is the name it is known by, for example `file:///node_modules/@types/app/index.d.ts`. */
	extraLibs?: { content: string; filePath?: string }[];
}

const active = new Set<Monaco.typescript.CompilerOptions>();
let saved: Monaco.typescript.CompilerOptions | undefined;

/**
 * Applies compiler options and extra libs to Monaco's TypeScript service. The service is global, so options of several editors are merged
 * (the most recently mounted wins on a conflict) and the original options return when the last one is disposed; extra libs are removed with
 * the editor that added them. Returns the disposer.
 */
export function setupTypeScript(monaco: MonacoApi, setup: TypeScriptSetup): () => void {
	const ts = monaco.typescript;
	const defaults = ts.typescriptDefaults;
	if (!active.size) saved = defaults.getCompilerOptions();
	const base: Monaco.typescript.CompilerOptions = {
		target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.NodeJs,
		strict: true, allowNonTsExtensions: true, noEmit: true
	};
	const merged = () => Object.assign({}, saved, base, ...active);
	const own = { ...setup.compilerOptions };
	active.add(own);
	defaults.setCompilerOptions(merged());
	const libs = (setup.extraLibs ?? []).map((l) => defaults.addExtraLib(l.content, l.filePath));
	return () => {
		for (const l of libs) l.dispose();
		active.delete(own);
		defaults.setCompilerOptions(active.size ? merged() : saved!);
	};
}
