export { default as CodeEditor } from './CodeEditor.svelte';
export { default as CodeBlock } from './CodeBlock.svelte';
export { default as DiffView } from './DiffView.svelte';
export { default as DiffFiles } from './DiffFiles.svelte';
export { default as DiffEditor } from './DiffEditor.svelte';

export { detectLanguage, resolveLanguage } from './lang.js';
export { loadMonaco } from './monaco.js';
export { buildPalette, monacoTheme, ensureContrast, contrast, parseColor } from './theme.js';

// pure diff and patch logic, usable without any component
export { diffLines, diffSeq, intraline, annotateIntraline, pairLines, inlineWords, hunkSpans, toHunks, formatHunks, unifiedPatch, foldItems, expandFold, splitRows, splitDocument, changeStarts, diffStats } from './diff.js';
export { detectMoves } from './moves.js';
export { parsePatch, patchLines, unquotePath, filePath } from './patch.js';
export { entriesFromPatch, buildTree } from './files.js';

export type { CodeMarker, MarkerSeverity, CompletionItem, CompletionKind, CompletionContext, DiffAnnotation } from './types.js';
export type { Palette, Role, Mode } from './theme.js';
export type { DiffLine, Hunk, DiffOptions, IntraSeg, Expansion, LineSelection, Side, WordPart } from './diff.js';
export type { Move, MoveOptions } from './moves.js';
export type { PatchFile, FileStatus } from './patch.js';
export type { DiffFileInput, DiffStatus } from './files.js';
