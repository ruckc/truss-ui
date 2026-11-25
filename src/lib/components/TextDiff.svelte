<script module lang="ts">
	export type TextDiffLabels = {
		/** Screen-reader text read before inserted text (the colour and underline are visual only). */
		inserted: string;
		/** Screen-reader text read before deleted text. */
		deleted: string;
	};
	const DEFAULTS: TextDiffLabels = { inserted: 'inserted:', deleted: 'deleted:' };
</script>

<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';
	import { useLabels } from '../labels.js';
	import { diffWords, type DiffToken } from '../diffwords.js';

	let {
		old = '',
		new: next = '',
		tokens,
		labels,
		class: klass = '',
		...rest
	}: Omit<HTMLAttributes<HTMLSpanElement>, 'children'> & {
		/** The original text. */
		old?: string;
		/** The changed text. A word-level diff of `old` and `new` is computed with `diffWords`. */
		new?: string;
		/** A precomputed diff (from a server or your own algorithm). When set, `old` and `new` are ignored. */
		tokens?: DiffToken[];
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<TextDiffLabels>;
	} = $props();

	const L = useLabels('TextDiff', DEFAULTS, () => labels);
	const rootClass = $derived('tr-text-diff ' + klass);
	const parts = $derived(tokens ?? diffWords(old, next));
</script>

<span {...rest} class={rootClass}>{#each parts as p, i (i)}{#if p.type === 'ins'}<span class="tr-visually-hidden">{` ${L.inserted} `}</span><ins>{p.text}</ins>{:else if p.type === 'del'}<span class="tr-visually-hidden">{` ${L.deleted} `}</span><del>{p.text}</del>{:else}{p.text}{/if}{/each}</span>

<style>
	.tr-text-diff { white-space: pre-wrap; overflow-wrap: anywhere; }
	ins, del { border-radius: 2px; padding: 0 1px; }
	/* colour is never the only cue: inserted text is underlined and deleted text struck through */
	ins { background: var(--tr-success-container); color: var(--tr-on-success-container); text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 2px; }
	del { background: var(--tr-danger-container); color: var(--tr-on-danger-container); text-decoration: line-through; }
</style>
