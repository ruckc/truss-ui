<script lang="ts">
	import { onMount } from 'svelte';
	import type { ClassValue } from 'svelte/elements';
	import { highlightText } from './syntax.js';
	import { segmentLine, splitLines, paletteVars, type Seg } from './highlight.js';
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
		maxHeight,
		maxLines,
		height,
		follow = $bindable(false),
		class: klass,
		style: userStyle,
		...rest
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
		/** Show at most this many lines, then scroll: a compact block whose height follows the line height of the theme (the lines wrap with `wrap`, so each may take several rows). */
		maxLines?: number;
		/** A fixed CSS length (or pixels): the block is exactly this tall and scrolls. Wins over `maxHeight` and `maxLines`. */
		height?: string | number;
		/**
		 * Stick to the end while the content grows (a streaming log): the block scrolls to the last line when `code` changes or the block resizes.
		 * It turns `false` when the reader scrolls up and `true` again at the bottom, so setting it to `true` jumps to the end. Bindable.
		 */
		follow?: boolean;
		class?: ClassValue;
		style?: string;
		[attr: string]: unknown;
	} = $props();

	let el: HTMLPreElement;
	let theme = $state.raw<Theme>();
	let tokens = $state.raw<{ code: string; lang: string; segs: Seg[][] }>();
	const lang = $derived(modelLanguage(resolveLanguage(language, path), dialect));
	// until the tokenizer has run (and on the server) the text is shown as it is
	const lines = $derived(tokens && tokens.code === code && tokens.lang === lang ? tokens.segs : splitLines(code).map((l) => segmentLine(l, [])));
	const len = (v: string | number) => (typeof v === 'number' ? v + 'px' : v);
	// `maxLines` counts line boxes: the line height of the theme, else 1.5 (the stylesheet's), plus the block's padding and border
	const lineH = $derived(theme ? `${theme.metrics.lineHeight}px` : '1.5em');
	const style = $derived(
		(theme ? paletteVars(theme.palette) + `;font-size:${theme.metrics.fontSize}px;line-height:${theme.metrics.lineHeight}px` : '') +
		(height != null ? `;height:${len(height)}` : maxLines != null ? `;max-height:calc(${maxLines} * ${lineH} + 2 * var(--tr-space-3) + 2px)` : maxHeight != null ? `;max-height:${len(maxHeight)}` : '') +
		(userStyle ? `;${userStyle}` : '')
	);

	// Only a scroll *up* means the reader left the end (as in ChatThread): the scroll event caused by pinning can arrive after more
	// content has been added, and judged by position alone it would look like "not at the end" and stop following mid-stream.
	let lastTop = 0;
	const pin = (e: HTMLElement) => {
		e.scrollTop = e.scrollHeight;
		lastTop = e.scrollTop;
	};
	const onscroll = (e: Event & { currentTarget: HTMLElement }) => {
		const top = e.currentTarget.scrollTop;
		if (e.currentTarget.scrollHeight - top - e.currentTarget.clientHeight <= 8) follow = true;
		else if (top < lastTop) follow = false;
		lastTop = top;
	};
	$effect(() => {
		void lines;
		if (follow) pin(el);
	});
	$effect(() => {
		const e = el;
		const ro = new ResizeObserver(() => follow && pin(e));
		ro.observe(e);
		ro.observe(e.firstElementChild!);
		return () => ro.disconnect();
	});

	onMount(() => {
		theme = readTheme(el);
		return watchTheme(el, () => (theme = readTheme(el)));
	});

	$effect(() => {
		const text = code, language = lang;
		let stale = false;
		highlightText(text, language).then((segs) => { if (!stale) tokens = { code: text, lang: language, segs }; });
		return () => { stale = true; };
	});
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<pre {...rest} bind:this={el} role="region" class={['cb', klass]} class:wrap class:nums={lineNumbers} {style} {onscroll} tabindex="0" aria-label={label}><code>{#each lines as segs, i (i)}<span class="ln">{#if lineNumbers}<span class="no" aria-hidden="true">{i + 1}</span>{/if}<span class="tx">{#each segs as s}<span class={s.role ? `s-${s.role}` : undefined}>{s.text}</span>{/each}{'\n'}</span></span>{/each}</code></pre>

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
