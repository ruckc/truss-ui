<script module lang="ts">
	import type { IconSource } from '../types.js';
	export type TimelineLabels = {
		/** Accessible name of the timeline list. */
		timeline: string;
	};
	/** One entry of a `Timeline`. */
	export type TimelineItem = {
		id: string;
		time: string;
		title: string;
		description?: string;
		kind?: 'neutral' | 'primary' | 'success' | 'warning' | 'danger';
		icon?: IconSource;
		/**
		 * Makes the title a link to this URL (the entry's record or note), with the focus ring of the theme. A plain anchor, so client-side routers intercept it.
		 * The URL is used as given, `javascript:` included: check one that comes from user data (an archive record's link) and pass only
		 * `http(s):` or same-site URLs.
		 */
		href?: string;
	};
	const DEFAULTS: TimelineLabels = { timeline: 'Timeline' };
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon from '../icons/Icon.svelte';
	import SsrStyle from './SsrStyle.svelte';
	import { cssvars } from '../cssvars.js';
	import { useLabels } from '../labels.js';

	type Item = TimelineItem;
	let {
		items,
		body,
		title,
		timeWidth,
		labels
	}: {
		items: Item[];
		/** Custom body under each title. */
		body?: Snippet<[item: Item]>;
		/**
		 * Custom title content in place of the item's `title` text (a badge after it, a highlighted match). With an `href` it renders inside the link, so keep it
		 * free of other interactive elements.
		 */
		title?: Snippet<[item: Item]>;
		/**
		 * Width of the time column: a CSS length (`'8rem'`), a number of px, or `'auto'` to size it to the widest timestamp (shared by every row, capped at half the width)
		 * so long timestamps never wrap. Default `96px`; the `--tr-timeline-time-width` CSS variable sets the default for a whole app. The connector line follows the column.
		 */
		timeWidth?: string | number;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<TimelineLabels>;
	} = $props();
	const L = useLabels('Timeline', DEFAULTS, () => labels);
	const uid = $props.id();
	const col = $derived(timeWidth === 'auto' ? 'fit-content(50%)' : typeof timeWidth === 'number' ? `${timeWidth}px` : timeWidth);
</script>

<SsrStyle {uid} rules={{ '': { '--tl-time': col } }} />
<ol class="tl" aria-label={L.timeline} data-sv={uid} {@attach cssvars(() => ({ '--tl-time': col }))}>
	{#each items as it (it.id)}
		<li data-kind={it.kind ?? 'neutral'}>
			<time class="when">{it.time}</time>
			<span class="mk">{#if it.icon}<Icon name={it.icon} />{/if}</span>
			<div class="what">
				<div class="t">{#if it.href}<a class="tl-link" href={it.href}>{@render titleOf(it)}</a>{:else}{@render titleOf(it)}{/if}</div>
				{#if it.description}<div class="d">{it.description}</div>{/if}
				{#if body}{@render body(it)}{/if}
			</div>
		</li>
	{/each}
</ol>

{#snippet titleOf(it: Item)}{#if title}{@render title(it)}{:else}{it.title}{/if}{/snippet}

<style>
	.tl { margin: 0; padding: 0; list-style: none; display: grid; grid-template-columns: var(--tl-time, var(--tr-timeline-time-width, 96px)) 20px minmax(0, 1fr); column-gap: 12px; }
	li { --c: var(--tr-outline); display: grid; grid-template-columns: subgrid; grid-column: 1 / -1; padding-bottom: 18px; }
	li[data-kind='primary'] { --c: var(--tr-primary); }
	li[data-kind='success'] { --c: var(--tr-success); }
	li[data-kind='warning'] { --c: var(--tr-warning); }
	li[data-kind='danger'] { --c: var(--tr-danger); }
	/* the connector is a grid item in the marker's column, so it follows the time column's width */
	li:not(:last-child)::before { content: ''; grid-column: 2; grid-row: 1; justify-self: center; align-self: stretch; margin: 20px 0 -18px; width: 2px; background: var(--tr-outline-variant); }
	.when { grid-column: 1; grid-row: 1; text-align: right; padding-top: 1px; font-size: var(--tr-text-sm); color: var(--tr-on-surface-variant); font-variant-numeric: tabular-nums; }
	.mk { grid-column: 2; grid-row: 1; align-self: start; z-index: 1; position: relative; display: grid; place-items: center; width: 20px; height: 20px; border-radius: 50%; background: var(--c); border: 3px solid var(--tr-surface); box-shadow: 0 0 0 1px var(--c); color: var(--tr-surface); }
	.mk :global(svg) { width: 12px; height: 12px; stroke-width: 2; }
	.what { grid-column: 3; grid-row: 1; min-width: 0; }
	.t { font-weight: 600; }
	.tl-link { color: var(--tr-primary-text, var(--tr-primary)); text-decoration: none; border-radius: var(--tr-radius-sm); }
	.tl-link:hover { text-decoration: underline; text-underline-offset: 3px; }
	.tl-link:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	.d { color: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); margin-top: 2px; }
	@media (max-width: 520px) {
		.tl { display: block; }
		li { grid-template-columns: 20px minmax(0, 1fr); column-gap: 12px; }
		li:not(:last-child)::before { grid-column: 1; }
		.mk { grid-column: 1; }
		.what { grid-column: 2; }
		.when { grid-column: 2; grid-row: 2; text-align: left; }
	}
</style>
