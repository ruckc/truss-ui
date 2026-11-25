// The full entry: everything in `lite` plus the Monaco editors. Importing CodeEditor or DiffEditor is what opts an app into Monaco; a
// bundle that imports only the read-only views from here still tree-shakes Monaco away (the package has no side effects), but a dev server
// and the type checker still see the editors, so apps without `monaco-editor` installed should import from `@ruckc/truss-code/lite`.
export * from './lite.js';
export { default as CodeEditor } from './CodeEditor.svelte';
export { default as DiffEditor } from './DiffEditor.svelte';
export { useMonaco } from './monaco-default.js';
export type { TypeScriptSetup } from './monaco.js';
export type { CodeEditorLabels } from './CodeEditor.svelte';
export type { DiffEditorLabels } from './DiffEditor.svelte';
export type { CompletionsOption } from './editor-util.js';
