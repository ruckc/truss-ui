// The only module that names `monaco-editor`. It is reached from CodeEditor, DiffEditor and the `@ruckc/truss-code/monaco` entry, so a
// bundle that uses none of them never sees (or needs) Monaco.
import type * as Monaco from 'monaco-editor';
import { setMonacoLoader, setLanguageSetup, hasMonacoLoader, workerKind, type MonacoApi, type MonacoLoader, type WorkerFactory } from './monaco.js';
import { SQLITE_ID, SQLITE_KEYWORDS } from './lang.js';

// `external=.marko`: a consuming app's `vite dev` pre-bundles this package with an optimizer that knows no `?worker`. It leaves an import alone
// when its specifier ends like a file that needs a plugin, and the dev server then builds the worker. Nothing else reads the parameter;
// `.marko` is on the optimizer's list but, unlike `.txt`, `.wasm` or `.vue`, means nothing to a build or to the scanner (#391).
//
// Relies on `externalTypes` in Vite's optimizer plugin (`vite:dep-pre-bundle`), which matches `.marko` at the end of the id, query included.
// Tested with Vite 8.4.0 (dev and build). If a Vite upgrade drops it, `tests-ssr/optimize-deps-391.test.mjs` fails.
const workers: Record<string, () => Promise<WorkerFactory>> = {
	json: () => import('monaco-editor/language/json/json.worker.js?worker&external=.marko').then((m) => () => new m.default()),
	css: () => import('monaco-editor/language/css/css.worker.js?worker&external=.marko').then((m) => () => new m.default()),
	html: () => import('monaco-editor/language/html/html.worker.js?worker&external=.marko').then((m) => () => new m.default()),
	typescript: () => import('monaco-editor/language/typescript/ts.worker.js?worker&external=.marko').then((m) => () => new m.default()),
	editor: () => import('monaco-editor/editor/editor.worker.js?worker&external=.marko').then((m) => () => new m.default())
};

/**
 * Loads Monaco and wires its workers through the bundler: every language service worker is its own lazy chunk, fetched only when that
 * language is used. If the app already set `self.MonacoEnvironment`, it is left alone.
 */
export const monacoLoader: MonacoLoader = async () => {
	const g = globalThis as { MonacoEnvironment?: Monaco.Environment };
	if (!g.MonacoEnvironment) {
		const cache = new Map<string, WorkerFactory>();
		await Promise.all(Object.entries(workers).map(async ([k, load]) => cache.set(k, await load())));
		g.MonacoEnvironment = { getWorker: (_id: string, label: string) => cache.get(workerKind(label))!() };
	}
	return (await import('monaco-editor')) as MonacoApi;
};

/** `truss-sqlite`: Monaco's generic SQL tokenizer with the SQLite keywords added. */
async function sqliteSetup(monaco: MonacoApi): Promise<void> {
	// once per Monaco: calling useMonaco() again (allowed: the latest loader wins) forgets which setups ran, and registering the id
	// a second time listed SQLite twice among Monaco's languages
	if (!monaco.languages.getLanguages().some((l) => l.id === SQLITE_ID)) monaco.languages.register({ id: SQLITE_ID, aliases: ['SQLite'] });
	const { conf, language } = await import('monaco-editor/languages/definitions/sql/sql.js');
	monaco.languages.setLanguageConfiguration(SQLITE_ID, conf);
	monaco.languages.setMonarchTokensProvider(SQLITE_ID, { ...language, tokenPostfix: '.sqlite', keywords: [...language.keywords, ...SQLITE_KEYWORDS] });
}

/** Makes this package load Monaco itself (with its workers wired for Vite) and registers the SQLite dialect. Call it once; nothing is loaded until a component needs it. */
export function useMonaco(): void {
	setMonacoLoader(monacoLoader);
	setLanguageSetup(SQLITE_ID, sqliteSetup);
}

/** `useMonaco()` unless the app already registered its own loader. The editors call this when their module is evaluated. */
export function useMonacoByDefault(): void {
	if (!hasMonacoLoader()) useMonaco();
}
