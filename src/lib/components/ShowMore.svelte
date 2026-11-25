<script module lang="ts">
	export type ShowMoreLabels = {
		/** Toggle text while the text is clamped. */
		more: string;
		/** Toggle text while the text is expanded. */
		less: string;
	};
	const DEFAULTS: ShowMoreLabels = { more: 'Show more', less: 'Show less' };
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import { cssvars } from '../cssvars.js';
	import SsrStyle from './SsrStyle.svelte';
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import Button from './Button.svelte';
	import { observeResize } from '../env.js';

	let {
		lines = 3,
		expanded = $bindable(false),
		moreLabel,
		lessLabel,
		labels,
		text,
		children,
		class: klass,
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'class'> & {
		/** Lines shown while collapsed. */
		lines?: number;
		/** Whether the full text shows. Bindable. */
		expanded?: boolean;
		/** Toggle text while clamped (default “Show more”). Wins over `labels.more`. */
		moreLabel?: string;
		/** Toggle text while expanded (default “Show less”). Wins over `labels.less`. */
		lessLabel?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<ShowMoreLabels>;
		/** Plain text to clamp; `children` is used instead when given. */
		text?: string;
		children?: Snippet;
		class?: string;
	} = $props();

	const L = useLabels('ShowMore', DEFAULTS, () => labels);
	const id = $props.id();
	let box = $state<HTMLDivElement>();
	let overflowing = $state(false);

	// the toggle is only worth showing when the text does not fit: measured after mount (the server has no layout), and again as the width changes
	$effect(() => {
		const el = box!;
		const measure = () => { if (!expanded) overflowing = el.scrollHeight > el.clientHeight + 1; };
		measure();
		return observeResize(el, measure);
	});
</script>

<div {...rest} class={['tr-show-more', klass]} data-expanded={expanded} data-clamped={overflowing && !expanded}>
	<SsrStyle uid={id} rules={{ '': { '--tr-lines': lines } }} />
	<div class="body" id="{id}-body" data-sv={id} bind:this={box} {@attach cssvars(() => ({ '--tr-lines': lines }))}>{#if children}{@render children()}{:else}{text}{/if}</div>
	{#if overflowing || expanded}
		<Button variant="minimal" size="sm" aria-expanded={expanded} aria-controls="{id}-body" onclick={() => (expanded = !expanded)}>{expanded ? (lessLabel ?? L.less) : (moreLabel ?? L.more)}</Button>
	{/if}
</div>

<style>
	.tr-show-more { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; }
	.body { overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: var(--tr-lines, 3); line-clamp: var(--tr-lines, 3); overflow: hidden; }
	.tr-show-more[data-expanded='true'] .body { display: block; overflow: visible; -webkit-line-clamp: unset; line-clamp: unset; }
</style>
