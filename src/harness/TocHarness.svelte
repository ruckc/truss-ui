<script lang="ts">
	import { onMount } from 'svelte';
	import { TableOfContents } from '#lib';
	import type { ComponentProps } from 'svelte';
	import { fn } from './kit';

	let {
		explicit = false,
		pageScroll = false,
		scroller = undefined,
		container = undefined,
		offset = 0,
		activeZone,
		minItems = undefined,
		title = undefined,
		ghost = undefined,
		active = $bindable(undefined),
		labels = undefined
	}: {
		labels?: ComponentProps<typeof TableOfContents>['labels'];
		/** Pass `items` (the headings carry ids) instead of collecting them. */
		explicit?: boolean;
		/** The page scrolls instead of an inner box. */
		pageScroll?: boolean;
		scroller?: 'selector' | 'element';
		container?: 'selector' | 'element';
		offset?: number;
		activeZone?: number;
		minItems?: number;
		title?: string;
		/** An item whose heading does not exist: with `only` it is the whole list. */
		ghost?: 'extra' | 'only';
		active?: string;
	} = $props();

	const items = [
		{ id: 'overview', label: 'Overview', level: 1 },
		{ id: 'details', label: 'Details', level: 2 },
		{ id: 'usage', label: 'Usage', level: 1 },
		{ id: 'last', label: 'Last section', level: 1 }
	];
	const list = $derived(ghost === 'only' ? [{ id: 'nope', label: 'Nope' }] : ghost ? [...items, { id: 'nope', label: 'Nope' }] : items);
	let box = $state<HTMLElement>();
	let doc = $state<HTMLElement>();
	const picked = fn('select');
	onMount(() => () => scrollTo(0, 0));
	const pickScroller = $derived(scroller === 'selector' ? '[data-testid=scroller]' : scroller === 'element' ? box : undefined);
	const pickContainer = $derived(container === 'selector' ? '[data-testid=doc]' : container === 'element' ? doc : undefined);
</script>

<div class="wrap">
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div bind:this={box} class={['box', { page: pageScroll }]} tabindex={pageScroll ? undefined : 0} data-testid="scroller">
		<div bind:this={doc} data-testid="doc">
			<h2 id={explicit ? 'overview' : undefined}>Overview</h2>
			<p class="tall">Intro text.</p>
			<h3 id={explicit ? 'details' : undefined}>Details</h3>
			<p class="tall">Detail text.</p>
			<h2 id={explicit ? 'usage' : undefined}>Usage</h2>
			<p class="tall">Usage text.</p>
			{#if !explicit}
				<h2>Usage</h2>
				<p class="tall">Usage again.</p>
				<h2>{' '}</h2>
			{/if}
			<h2 id={explicit ? 'last' : undefined}>Last section</h2>
			<p class="short">The end.</p>
		</div>
	</div>
	<div class="side">
		<TableOfContents
			items={explicit || ghost ? list : undefined}
			scroller={pickScroller}
			container={pickContainer}
			{offset}
			{activeZone}
			{minItems}
			{title}
			{labels}
			bind:active
			onselect={(id) => picked(id)}
		/>
	</div>
</div>

<style>
	.wrap { display: flex; gap: 24px; align-items: flex-start; }
	.box { flex: 1; height: 260px; overflow: auto; border: 1px solid var(--tr-outline-variant); padding: 0 12px; }
	.box.page { height: auto; overflow: visible; border: 0; }
	.tall { min-height: 320px; margin: 0; }
	.short { min-height: 40px; margin: 0; }
	.page .short { min-height: 1400px; }
	.side { position: sticky; top: 8px; width: 200px; }
	h2, h3 { margin: 12px 0 4px; }
</style>
