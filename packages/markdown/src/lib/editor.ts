// The editor entry (`@ruckc/truss-markdown/editor`): `MarkdownEditor`, a textarea with a formatting toolbar and a preview. An entry of its
// own, so an app that only renders Markdown never resolves the editor or the form components it is made of.
import type { ComponentProps } from 'svelte';
import type MarkdownEditorComponent from './MarkdownEditor.svelte';

export { default as MarkdownEditor } from './MarkdownEditor.svelte';
/** The props of `MarkdownEditor`. */
export type MarkdownEditorProps = ComponentProps<typeof MarkdownEditorComponent>;
export type { MarkdownEditorLabels, MarkdownEditorShortcuts, MarkdownPreviewOptions } from './MarkdownEditor.svelte';
export { editMarkdown, type MarkdownCommand, type TextEdit } from './edit.js';
