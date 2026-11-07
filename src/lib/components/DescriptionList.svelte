<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	let {
		items,
		layout = 'stacked',
		dividers = false,
		class: klass = '',
		children,
		...rest
	}: {
		items?: { term: string; description: string | Snippet }[];
		layout?: 'stacked' | 'inline' | 'grid';
		dividers?: boolean;
		class?: string;
		/** `DescriptionTerm` / `DescriptionDetail` pairs, rendered after `items`. */
		children?: Snippet;
	} & HTMLAttributes<HTMLDListElement> = $props();
</script>

<dl class="dl {klass}" data-layout={layout} data-dividers={dividers} {...rest}>
	{#each items ?? [] as it}
		<dt>{it.term}</dt>
		<dd>{#if typeof it.description === 'string'}{it.description}{:else}{@render it.description()}{/if}</dd>
	{/each}
	{@render children?.()}
</dl>

<style>
	.dl { margin: 0; font-size: var(--tr-text-md); color: var(--tr-on-surface); }
	.dl :global(dt) { font-size: var(--tr-text-sm); font-weight: 600; color: var(--tr-on-surface-variant); }
	.dl :global(dd) { margin: 0; overflow-wrap: anywhere; }

	/* stacked: term above description */
	.dl[data-layout='stacked'] :global(dt) { margin-bottom: 2px; }
	.dl[data-layout='stacked'] :global(dd) { padding-bottom: 10px; margin-bottom: 10px; }
	.dl[data-layout='stacked'] :global(dd:last-child) { padding-bottom: 0; margin-bottom: 0; }

	/* inline: "Term: description" flowing on one line */
	.dl[data-layout='inline'] :global(dt) { display: inline; }
	.dl[data-layout='inline'] :global(dt)::after { content: ':'; }
	.dl[data-layout='inline'] :global(dd) { display: inline; margin-left: 0.4em; }
	.dl[data-layout='inline'] :global(dd)::after { content: ''; display: block; height: 10px; margin-bottom: 10px; }
	.dl[data-layout='inline'] :global(dd:last-child)::after { display: none; }

	/* grid: terms and descriptions aligned in two columns, one column on narrow screens */
	.dl[data-layout='grid'] { display: grid; grid-template-columns: minmax(80px, max-content) minmax(0, 1fr); column-gap: 20px; }
	.dl[data-layout='grid'] :global(dt),
	.dl[data-layout='grid'] :global(dd) { padding: 8px 0; }
	@media (max-width: 480px) {
		.dl[data-layout='grid'] { grid-template-columns: minmax(0, 1fr); }
		.dl[data-layout='grid'] :global(dt) { padding-bottom: 0; }
		.dl[data-layout='grid'] :global(dd) { padding-top: 2px; }
	}

	/* dividers */
	.dl[data-dividers='true'][data-layout='stacked'] :global(dd) { border-bottom: 1px solid var(--tr-outline-variant); }
	.dl[data-dividers='true'][data-layout='stacked'] :global(dd:last-child) { border-bottom: 0; }
	.dl[data-dividers='true'][data-layout='inline'] :global(dd)::after { border-bottom: 1px solid var(--tr-outline-variant); }
	.dl[data-dividers='true'][data-layout='grid'] :global(dt),
	.dl[data-dividers='true'][data-layout='grid'] :global(dd) { border-bottom: 1px solid var(--tr-outline-variant); }
	.dl[data-dividers='true'][data-layout='grid'] :global(dd:last-child),
	.dl[data-dividers='true'][data-layout='grid'] :global(dt:nth-last-child(2)) { border-bottom: 0; }
	@media (max-width: 480px) {
		.dl[data-dividers='true'][data-layout='grid'] :global(dt) { border-bottom: 0; }
	}
</style>
