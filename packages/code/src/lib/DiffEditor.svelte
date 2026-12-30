<script module lang="ts">
	import { useMonacoByDefault } from './monaco-default.js';
	// bundling an editor is what opts the app into Monaco: unless the app registered its own loader, use the built-in one
	useMonacoByDefault();

	export type DiffEditorLabels = {
		/** Accessible name of the editor. */
		diffEditor: string;
		/** Name of the placeholder shown while the editor loads. */
		loading: string;
		/** Shown when the editor could not be loaded; `reason` is the loader's error message. */
		loadFailed: (reason: string) => string;
	};
	const DEFAULTS: DiffEditorLabels = {
		diffEditor: 'Diff editor',
		loading: 'Loading editor',
		loadFailed: (reason) => `The editor could not be loaded: ${reason}`
	};
</script>

<script lang="ts">
	import { useLabels } from './labels.js';
	import { cssvars } from './cssvars.js';
	import SsrStyle from './SsrStyle.svelte';
	import { prepareMonacoCsp } from './monaco-csp.js';
	// with a CSP nonce configured, Monaco's own styles get it too (a no-op without one)
	prepareMonacoCsp();
	import { onMount } from 'svelte';
	import { Skeleton } from '@ruckc/truss-ui';
	import type * as Monaco from 'monaco-editor';
	import { loadMonaco, applyTheme, type MonacoApi } from './monaco.js';
	import { resolveLanguage } from './lang.js';
	import { watchTheme, fontMetrics, type Metrics } from './theme.js';

	let {
		original = '',
		modified = $bindable(''),
		language,
		path,
		sideBySide = true,
		readonly = false,
		originalEditable = false,
		ignoreTrimWhitespace = true,
		height = 320,
		label,
		options,
		onchange,
		onready,
		labels
	}: {
		/** The left side. */
		original?: string;
		/** The right side, the one you edit. */
		modified?: string;
		/** A Monaco language id; defaults to the language of `path`, else plain text. */
		language?: string;
		path?: string;
		/** Two panes (true) or one inline pane (false). Monaco also switches to inline by itself in a narrow container. */
		sideBySide?: boolean;
		/** Make the modified side read-only. */
		readonly?: boolean;
		/** Allow edits on the original side too. */
		originalEditable?: boolean;
		ignoreTrimWhitespace?: boolean;
		/** A pixel height, any CSS length, or `'fill'` for the parent's height. */
		height?: number | string | 'fill';
		/** The accessible name of the editor (default: "Diff editor"). */
		label?: string;
		/** Any Monaco `IDiffEditorConstructionOptions`, applied after the props above. */
		options?: Monaco.editor.IDiffEditorConstructionOptions;
		/** Fires with the modified text after every edit made by the user. */
		onchange?: (value: string) => void;
		onready?: (editor: Monaco.editor.IStandaloneDiffEditor, monaco: MonacoApi) => void;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<DiffEditorLabels>;
	} = $props();

	const L = useLabels('DiffEditor', DEFAULTS, () => labels);

	const id = $props.id();
	let host: HTMLDivElement;
	let monaco = $state.raw<MonacoApi>();
	let editor = $state.raw<Monaco.editor.IStandaloneDiffEditor>();
	let metrics = $state.raw<Metrics>(fontMetrics());
	let failed = $state<string>();
	let models: { original: Monaco.editor.ITextModel; modified: Monaco.editor.ITextModel } | undefined;
	// Ours, not the editor's: given a plain { original, modified }, Monaco makes a view model it never disposes, so a diff it is
	// computing is never cancelled. Each diff waits for a round trip to the worker before sending it the models; unmounted during that
	// wait (a slow machine) while another editor keeps the worker alive, the models were gone, the worker found none, and Monaco threw
	// "no diff result available". Disposing our own view
	// model cancels that diff.
	let view: Monaco.editor.IDiffEditorViewModel | undefined;
	let external = false;
	const ready = $derived(!!editor);
	const lang = $derived(resolveLanguage(language, path));
	const css = $derived(height === 'fill' ? '100%' : typeof height === 'number' ? `${height}px` : height);

	/** The Monaco diff editor, once loaded. */
	export const getEditor = () => editor;
	export const focus = () => editor?.getModifiedEditor().focus();

	onMount(() => {
		let dead = false;
		let stop = () => {};
		const subs: Monaco.IDisposable[] = [];
		loadMonaco().then(
			(m) => {
				if (dead) return;
				monaco = m;
				metrics = applyTheme(m, host).metrics;
				const uri = (side: string) => m.Uri.from({ scheme: 'inmemory', authority: `truss-diff-${id}`, path: `/${side}/${(path ?? 'file').replace(/^\/+/, '')}` });
				models = { original: m.editor.createModel(original, lang, uri('original')), modified: m.editor.createModel(modified, lang, uri('modified')) };
				const ed = m.editor.createDiffEditor(host, { automaticLayout: true, fixedOverflowWidgets: true, scrollBeyondLastLine: false });
				view = ed.createViewModel(models);
				ed.setModel(view);
				subs.push(models.modified.onDidChangeContent(() => {
					if (external) return;
					modified = models!.modified.getValue();
					onchange?.(modified);
				}));
				stop = watchTheme(host, () => (metrics = applyTheme(m, host).metrics));
				editor = ed;
				onready?.(ed, m);
			},
			(e: unknown) => { failed = String(e); }
		);
		return () => {
			dead = true;
			stop();
			subs.forEach((s) => s.dispose());
			editor?.setModel(null);
			view?.dispose(); // cancels a diff still being computed, before its models go
			editor?.dispose();
			models?.original.dispose();
			models?.modified.dispose();
		};
	});

	$effect(() => {
		const m = monaco;
		if (!m || !models || !editor) return;
		for (const x of [models.original, models.modified]) if (x.getLanguageId() !== lang) m.editor.setModelLanguage(x, lang);
		if (models.original.getValue() !== original) models.original.setValue(original);
		if (models.modified.getValue() !== modified) {
			external = true;
			editor.getModifiedEditor().executeEdits('truss-bind', [{ range: models.modified.getFullModelRange(), text: modified }]);
			external = false;
		}
	});

	$effect(() => {
		if (!editor) return;
		editor.updateOptions({
			renderSideBySide: sideBySide,
			readOnly: readonly,
			originalEditable,
			ignoreTrimWhitespace,
			ariaLabel: label ?? L.diffEditor,
			fontSize: metrics.fontSize,
			lineHeight: metrics.lineHeight,
			fontFamily: metrics.fontFamily,
			...options
		});
	});
</script>

<SsrStyle uid={id} rules={{ '': `height:${css}` }} />
<div class="de" data-sv={id} {@attach cssvars(() => ({ 'height': css }))} data-ready={ready} role="group" aria-label={label ?? L.diffEditor}>
	<div class="mount" bind:this={host}></div>
	{#if !ready}
		<div class="ph">
			{#if failed}<p role="alert">{L.loadFailed(failed)}</p>{:else}<Skeleton variant="rect" height="100%" label={L.loading} />{/if}
		</div>
	{/if}
</div>

<style>
	.de { position: relative; min-height: 96px; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); overflow: hidden; background: var(--tr-surface); }
	.de:focus-within { border-color: var(--tr-primary); box-shadow: var(--tr-focus-ring); }
	.mount { position: absolute; inset: 0; }
	.ph { position: absolute; inset: 0; display: grid; }
	.ph :global(.sk-root) { display: block; width: 100%; height: 100%; }
	.ph p { margin: auto; padding: var(--tr-space-4); color: var(--tr-danger); font-size: var(--tr-text-md); }
</style>
