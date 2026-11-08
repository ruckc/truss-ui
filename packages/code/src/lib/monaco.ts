import type * as Monaco from 'monaco-editor';
import { readTheme, monacoTheme, type Theme } from './theme.js';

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
