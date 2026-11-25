<script module lang="ts">
	export type BreadcrumbsLabels = {
		/** Accessible name of the navigation landmark. */
		navigation: string;
		/** Accessible name of the “…” menu button that holds the collapsed crumbs. */
		more: string;
	};
	const DEFAULTS: BreadcrumbsLabels = { navigation: 'Breadcrumb', more: 'Show hidden path' };
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import Icon from '../icons/Icon.svelte';
	import MenuButton from './MenuButton.svelte';
	import type { MenuEntry } from '../types.js';

	type Crumb = { label: string; href?: string; onclick?: () => void };
	let { items, max = 4, label, moreLabel, labels, onnavigate }: {
		items: Crumb[];
		/** Collapse the middle into a “…” menu beyond this many. */
		max?: number;
		/** Accessible name of the navigation landmark. Wins over `labels.navigation`. */
		label?: string;
		/** Accessible name of the “…” menu button that holds the collapsed crumbs. Wins over `labels.more`. */
		moreLabel?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<BreadcrumbsLabels>;
		/** Called with the href when a collapsed crumb is clicked (e.g. SvelteKit's `goto`). Without it the collapsed crumbs are plain links, so a router can handle them and middle-click still works. */
		onnavigate?: (href: string) => void;
	} = $props();

	const L = useLabels('Breadcrumbs', DEFAULTS, () => labels);
	const collapsed = $derived(items.length > max);
	const head = $derived(collapsed ? items.slice(0, 1) : items.slice(0, -1));
	// only read by the collapsed menu, so no `collapsed ? … : []` arm (it could never run)
	const hidden = $derived(items.slice(1, items.length - (max - 2)));
	const tail = $derived(collapsed ? items.slice(items.length - (max - 2), -1) : []);
	const last = $derived(items.at(-1));
	const menu = $derived<MenuEntry[]>(hidden.map((c) => ({ label: c.label, href: c.href, onselect: c.href ? (onnavigate ? () => onnavigate(c.href!) : undefined) : c.onclick })));
</script>

{#snippet crumb(c: Crumb)}
	{#if c.href}<a href={c.href}>{c.label}</a>{:else if c.onclick}<button type="button" onclick={c.onclick}>{c.label}</button>{:else}<span>{c.label}</span>{/if}
{/snippet}

<nav aria-label={label ?? L.navigation}>
	<ol>
		{#each head as c}<li>{@render crumb(c)}<Icon name="chevron-right" /></li>{/each}
		{#if collapsed}<li><MenuButton label={moreLabel ?? L.more} items={menu} variant="minimal" size="sm" iconOnly /><Icon name="chevron-right" /></li>{/if}
		{#each tail as c}<li>{@render crumb(c)}<Icon name="chevron-right" /></li>{/each}
		{#if last}<li aria-current="page"><span class="cur">{last.label}</span></li>{/if}
	</ol>
</nav>

<style>
	ol { display: flex; align-items: center; flex-wrap: wrap; gap: 2px; margin: 0; padding: 0; list-style: none; font-size: var(--tr-text-md); }
	li { display: inline-flex; align-items: center; gap: 2px; color: var(--tr-on-surface-variant); }
	a, button:not(.x) { padding: 2px 6px; border: 0; border-radius: var(--tr-radius-sm); background: none; color: var(--tr-on-surface-variant); font: inherit; text-decoration: none; cursor: pointer; }
	a:hover, li > button:hover { background: var(--tr-surface-container-high); color: var(--tr-primary-text, var(--tr-primary)); }
	a:focus-visible, li > button:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	span:not(.cur) { padding: 2px 6px; }
	.cur { padding: 2px 6px; color: var(--tr-on-surface); font-weight: 700; }
</style>
