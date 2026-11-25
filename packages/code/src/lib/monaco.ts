import type * as Monaco from 'monaco-editor';
import { ambientNonce } from './csp.js';
import { installMonacoCsp } from './monaco-csp.js';
import { readTheme, monacoTheme, type Theme } from './theme.js';

export type MonacoApi = typeof Monaco;

/** A worker constructor, as produced by Vite's `?worker` imports. */
export type WorkerFactory = () => Worker;

/** Loads the Monaco module. Register one with `setMonacoLoader` (or `useMonaco()` from `@ruckc/truss-code/monaco`). */
export type MonacoLoader = () => Promise<MonacoApi>;
/** Prepares one language once Monaco is loaded (the built-in loader uses it to register `truss-sqlite`). */
export type LanguageSetup = (monaco: MonacoApi) => Promise<void>;

let loader: MonacoLoader | undefined;
let pending: Promise<MonacoApi> | undefined;
let loaded = false;
const loadedListeners = new Set<() => void>();
const languageSetups = new Map<string, LanguageSetup>();

/**
 * Tells the package where Monaco comes from, so that this module never names `monaco-editor` itself and a bundler sees no import of it.
 * Apps that use only the diff, merge and code-block views never call this and never bundle Monaco; they keep working with the built-in
 * fallback highlighter. The most recent loader wins. Pass `undefined` to forget it.
 */
export function setMonacoLoader(next: MonacoLoader | undefined): void {
	loader = next;
	pending = undefined;
	loaded = false;
}

/** Whether Monaco has finished loading (an editor mounted, or something called `loadMonaco`). The read-only views use it to highlight with Monaco only when that costs nothing. */
export const isMonacoLoaded = (): boolean => loaded;

/** Calls `fn` once Monaco has loaded (immediately never: check `isMonacoLoaded` first). Returns the function that cancels it. */
export function onMonacoLoaded(fn: () => void): () => void {
	loadedListeners.add(fn);
	return () => void loadedListeners.delete(fn);
}

/** Monaco's worker label to the kind of worker that serves it. */
export const workerKind = (label: string): string =>
	label === 'json' ? 'json' : ['css', 'scss', 'less'].includes(label) ? 'css' : ['html', 'handlebars', 'razor'].includes(label) ? 'html' : ['typescript', 'javascript'].includes(label) ? 'typescript' : 'editor';

/** Whether a loader has been registered (`CodeEditor` and `DiffEditor` register the built-in one when they are bundled). */
export const hasMonacoLoader = (): boolean => !!loader;

/** Registers the setup that `ensureLanguage` runs for language `id`. */
export function setLanguageSetup(id: string, setup: LanguageSetup | undefined): void {
	if (setup) languageSetups.set(id, setup);
	else languageSetups.delete(id);
	registered.delete(id);
}

/**
 * Loads Monaco once through the registered loader (never during SSR). It rejects when no loader was registered, which the highlighting
 * callers treat as "use the fallback highlighter".
 */
export function loadMonaco(): Promise<MonacoApi> {
	if (!loader) return Promise.reject(new Error('@ruckc/truss-code: Monaco is not configured. Call setMonacoLoader(() => import("monaco-editor")) or useMonaco() from "@ruckc/truss-code/monaco".'));
	if (!pending) {
		installMonacoCsp(ambientNonce()); // under a strict style-src Monaco's styles need the nonce (no-op without one)
		const mine = (pending = loader());
		mine.then(() => {
			if (pending !== mine) return;
			loaded = true;
			for (const fn of [...loadedListeners]) fn();
			loadedListeners.clear();
		}, () => { if (pending === mine) pending = undefined; }); // a failed load (offline, blocked chunk) can be retried by the next mount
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
/** Makes `id` a usable language: runs its registered setup once (Monaco's own ids need nothing; they load on first use). */
export function ensureLanguage(monaco: MonacoApi, id: string): Promise<void> {
	const setup = languageSetups.get(id);
	if (!setup) return Promise.resolve();
	let p = registered.get(id);
	if (!p) {
		p = setup(monaco);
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
