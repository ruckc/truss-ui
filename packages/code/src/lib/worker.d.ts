// Vite's `?worker` imports (the consuming app's bundler resolves them).
declare module '*?worker&external=.marko' {
	const WorkerCtor: new () => Worker;
	export default WorkerCtor;
}

// Monaco's own SQL definition, which the SQLite dialect extends (the package has no declaration for it).
declare module 'monaco-editor/languages/definitions/sql/sql.js' {
	export const conf: import('monaco-editor').languages.LanguageConfiguration;
	export const language: import('monaco-editor').languages.IMonarchLanguage & { keywords: string[] };
}
