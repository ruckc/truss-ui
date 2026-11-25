// The Monaco-free entry (`@ruckc/truss-code/lite`): every read-only view and every pure helper, and nothing that names `monaco-editor`.
// A bundler that follows this entry never resolves, bundles or needs Monaco. Highlighting uses the small built-in tokenizer unless the app
// registers Monaco with `setMonacoLoader` (or `useMonaco()` from `@ruckc/truss-code/monaco`).
export { default as CodeBlock } from './CodeBlock.svelte';
export { default as PatchText } from './PatchText.svelte';
export { default as DiffView } from './DiffView.svelte';
export { default as DiffFiles } from './DiffFiles.svelte';
export { default as MergeView } from './MergeView.svelte';

export { detectLanguage, resolveLanguage, modelLanguage } from './lang.js';
export { setMonacoLoader, loadMonaco, isMonacoLoaded } from './monaco.js';
export { fallbackHighlight } from './fallback.js';
export { markLines } from './patch-text.js';
// app-wide editor defaults: config only (its Monaco import is type-only), so calling it at startup pulls no editor code into the entry chunk
export { configureCodeEditor } from './editor-defaults.svelte.js';
export { buildPalette, monacoTheme, ensureContrast, contrast, parseColor } from './theme.js';

// pure diff and patch logic, usable without any component
export { diffLines, diffSeq, intraline, annotateIntraline, pairLines, inlineWords, hunkSpans, toHunks, formatHunks, unifiedPatch, foldItems, expandFold, splitRows, splitDocument, changeStarts, diffStats } from './diff.js';
export { detectMoves } from './moves.js';
export { parsePatch, patchLines, layoutPatch, unquotePath, filePath } from './patch.js';
export { entriesFromPatch, buildTree } from './files.js';
export { diff3, render as renderMerge, mergeText, chosenLines, customResolution } from './merge.js';

export type { CodeEditorDefaults, Highlighter } from './editor-defaults.svelte.js';
export type { MonacoApi, MonacoLoader } from './monaco.js';
export type { SqlDialect } from './lang.js';
export type { CodeMarker, MarkerSeverity, CompletionItem, CompletionKind, CompletionContext, DiffAnnotation } from './types.js';
export type { Palette, Role, Mode } from './theme.js';
export type { Seg } from './highlight.js';
export type { MarkKind, MarkedLine } from './patch-text.js';
export type { DiffLine, Hunk, DiffOptions, IntraSeg, Expansion, LineSelection, Side, WordPart } from './diff.js';
export type { Move, MoveOptions } from './moves.js';
export type { PatchFile, FileStatus } from './patch.js';
export type { DiffFileInput, DiffStatus, FileEntry } from './files.js';
export type { LoadText } from './load.js';
export type { MergeState, MergeViewLabels } from './MergeView.svelte';
export type { CodeBlockLabels } from './CodeBlock.svelte';
export type { PatchTextLabels } from './PatchText.svelte';
export type { DiffViewLabels } from './DiffView.svelte';
export type { DiffFilesLabels } from './DiffFiles.svelte';
export type { ChangeLabels } from './diff.js';
export type { Merge, MergeRegion, RegionKind, Resolution, FileResolution, Choice, MergeLabels, Rendered as RenderedMerge } from './merge.js';
