<script lang="ts">
	import { onDestroy } from 'svelte';
	import { Button, Tooltip, LogView } from '@ruckc/truss-ui';
	import { highlight, resolveLanguage, type Token } from './highlight.js';
	import { use, MARKDOWN_DEFAULTS } from './context.js';
	import { useLabels } from './labels.js';
	import { scrollFocus } from './scrollfocus.js';

	/** A fenced code block: highlighted tokens inside a scrollable `<pre>`, a language label and a Copy button; a `LogView` for a log fence (#298); or the caller's `code` snippet. */
	let { lang, text }: { lang: string; text: string } = $props();
	const ctx = use();
	const L = useLabels('Markdown', MARKDOWN_DEFAULTS, () => ctx.labels);

	/** One flat run of tokens, with a plain "\n" token between lines. */
	const tokens = $derived(highlight(text, lang).flatMap((line, i): Token[] => (i ? [{ type: 'plain', text: '\n' }, ...line] : line)));
	const label = $derived(lang || L.plainText);
	const log = $derived(lang ? ctx.logLanguages.some((l) => l.toLowerCase() === lang.toLowerCase()) : ctx.plainFences === 'log');
	let status = $state<'' | 'copied' | 'failed'>('');
	let timer: ReturnType<typeof setTimeout>;
	onDestroy(() => clearTimeout(timer));

	async function copy() {
		try {
			await navigator.clipboard.writeText(text);
			status = 'copied';
		} catch {
			status = 'failed';
		}
		clearTimeout(timer);
		timer = setTimeout(() => (status = ''), 2000);
	}
</script>

{#if ctx.code}
	{@render ctx.code({ lang, text })}
{:else if log}
	<LogView {...ctx.logOptions} {text} class="md-log {ctx.logOptions?.class ?? ''}" data-lang={lang || undefined} />
{:else}
	<figure class="code" data-lang={resolveLanguage(lang) ?? 'plain'}>
		<figcaption>
			<span class="lang">{label}</span>
			<Tooltip text={L.copyCode}>
				<Button variant="minimal" size="sm" icon={status === 'copied' ? 'tick' : 'copy'} aria-label={L.copyCode} tooltip={false} onclick={copy} />
			</Tooltip>
			<span class="tr-visually-hidden" role="status" aria-live="polite">{status === 'copied' ? L.copied : status === 'failed' ? L.copyFailed : ''}</span>
		</figcaption>
		<pre {@attach scrollFocus(() => ({ label: L.codeRegion(label) }))}><code class={lang ? `language-${lang}` : undefined}
				>{#each tokens as t}{#if t.type === 'plain'}{t.text}{:else}<span class="tok-{t.type}">{t.text}</span>{/if}{/each}</code></pre>
	</figure>
{/if}

<style>
	.code { margin: 0 0 0.6em; max-width: 100%; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); background: var(--tr-surface-container); overflow: hidden; }
	figcaption { display: flex; align-items: center; justify-content: space-between; gap: var(--tr-space-2); padding: 0 var(--tr-space-1) 0 var(--tr-space-3); border-bottom: 1px solid var(--tr-outline-variant); color: var(--tr-on-surface-variant); font-size: var(--tr-text-xs); }
	.lang { font-family: var(--tr-font-mono); }
	pre { margin: 0; max-width: 100%; overflow-x: auto; padding: var(--tr-space-3); border: 0; border-radius: 0; background: none; color: var(--tr-on-surface); font-family: var(--tr-font-mono); font-size: 0.875em; line-height: 1.5; tab-size: 2; }
	pre:focus-visible { outline: none; box-shadow: var(--tr-focus-ring-inset); }
	code { padding: 0; background: none; font: inherit; white-space: pre; }
	.tok-keyword { color: var(--tr-syntax-keyword); }
	.tok-string { color: var(--tr-syntax-string); }
	.tok-number { color: var(--tr-syntax-number); }
	.tok-comment { color: var(--tr-syntax-comment); font-style: italic; }
	.tok-function { color: var(--tr-syntax-function); }
	.tok-type { color: var(--tr-syntax-type); }
	.tok-variable { color: var(--tr-syntax-variable); }
	.tok-constant { color: var(--tr-syntax-constant); }
	.tok-operator { color: var(--tr-syntax-operator); }
	.tok-punctuation { color: var(--tr-syntax-punctuation); }
	.tok-tag { color: var(--tr-syntax-tag); }
	.tok-attr { color: var(--tr-syntax-attr); }
	.tok-regexp { color: var(--tr-syntax-regexp); }
</style>
