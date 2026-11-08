<script lang="ts">
	import { onMount } from 'svelte';
	import { loadMonaco, ensureLanguage } from './monaco.js';
	import { highlight, segmentLine, splitLines, paletteVars, type Seg } from './highlight.js';
	import { resolveLanguage, modelLanguage, type SqlDialect } from './lang.js';
	import { readTheme, watchTheme, type Theme } from './theme.js';

	let {
		code,
		language,
		dialect,
		path,
		lineNumbers = false,
		wrap = false,
		label = 'Code',
		maxHeight
	}: {
		/** The text to show. */
		code: string;
		/** A Monaco language id. Defaults to the language of `path`, else plain text. */
		language?: string;
		/** The SQL flavour for `language="sql"`: `standard`, `postgres`, `mysql`, `sqlite` or `mssql`. Ignored for other languages. */
		dialect?: SqlDialect;
		path?: string;
		lineNumbers?: boolean;
		/** Wrap long lines instead of scrolling sideways. */
		wrap?: boolean;
		/** Accessible name of the scrollable region. */
		label?: string;
		/** A CSS length; the block scrolls beyond it. */
		maxHeight?: string | number;
	} = $props();

	let el: HTMLPreElement;
	let theme = $state.raw<Theme>();
	let tokens = $state.raw<{ code: string; lang: string; segs: Seg[][] }>();
	const lang = $derived(modelLanguage(resolveLanguage(language, path), dialect));
	// until the tokenizer has run (and on the server) the text is shown as it is
	const lines = $derived(tokens && tokens.code === code && tokens.lang === lang ? tokens.segs : splitLines(code).map((l) => segmentLine(l, [])));
	const style = $derived((theme ? paletteVars(theme.palette) + `;font-size:${theme.metrics.fontSize}px;line-height:${theme.metrics.lineHeight}px` : '') + (maxHeight != null ? `;max-height:${typeof maxHeight === 'number' ? maxHeight + 'px' : maxHeight}` : ''));

	onMount(() => {
		theme = readTheme(el);
		return watchTheme(el, () => (theme = readTheme(el)));
	});

	$effect(() => {
		const text = code, language = lang;
		let stale = false;
		loadMonaco().then(
			(m) => ensureLanguage(m, language).then(() => highlight(m, text, language)).then((segs) => { if (!stale) tokens = { code: text, lang: language, segs }; }),
			() => {} // without Monaco the block stays plain text
		);
		return () => { stale = true; };
	});
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<pre bind:this={el} role="region" class="cb" class:wrap class:nums={lineNumbers} {style} tabindex="0" aria-label={label}><code>{#each lines as segs, i (i)}<span class="ln">{#if lineNumbers}<span class="no" aria-hidden="true">{i + 1}</span>{/if}<span class="tx">{#each segs as s}<span class={s.role ? `s-${s.role}` : undefined}>{s.text}</span>{/each}{'\n'}</span></span>{/each}</code></pre>

<style>
	.cb {
		margin: 0; padding: var(--tr-space-3) var(--tr-space-4); overflow: auto; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md);
		background: var(--code-bg, var(--tr-surface)); color: var(--code-fg, var(--tr-on-surface)); font-family: var(--tr-font-mono); font-size: var(--tr-text-md); line-height: 1.5; tab-size: 4;
	}
	.cb:focus-visible { outline: none; border-color: var(--tr-primary); box-shadow: var(--tr-focus-ring); }
	code { font: inherit; }
	.ln { display: block; }
	.wrap .ln { white-space: pre-wrap; overflow-wrap: anywhere; }
	.nums .ln { display: grid; grid-template-columns: 3ch 1fr; column-gap: var(--tr-space-3); }
	.no { text-align: right; color: var(--code-comment, var(--tr-on-surface-variant)); user-select: none; }
	.tx { white-space: inherit; }
	.s-keyword { color: var(--code-keyword); } .s-string { color: var(--code-string); } .s-number { color: var(--code-number); }
	.s-type { color: var(--code-type); } .s-function { color: var(--code-function); } .s-variable { color: var(--code-variable); }
	.s-constant { color: var(--code-constant); } .s-operator { color: var(--code-operator); } .s-tag { color: var(--code-tag); }
	.s-attribute { color: var(--code-attribute); } .s-regexp { color: var(--code-regexp); } .s-comment { color: var(--code-comment); font-style: italic; }
	.s-invalid { color: var(--code-invalid); } .s-delimiter { color: var(--code-delimiter); } .s-meta { color: var(--code-meta); }
</style>
