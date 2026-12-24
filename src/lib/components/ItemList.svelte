<script lang="ts" generics="T">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	/**
	 * A list of rows, each one a link (or a button, or static text) with inline content, a meta line and trailing actions.
	 * Unlike `ReorderList`, a row's content is not inside a pick button, so it can hold badges and tags.
	 *
	 * `href` makes the row's main area an `a` (stretched-link pattern: its `::after` covers the whole row, so the whole row is
	 * clickable). `actions` sit beside it, never inside it, so a row with a link and buttons has no nested interactive elements and
	 * each action is its own Tab stop. Without `href`, an `onselect` makes the main area a `button`; with neither, rows are static.
	 * Name each action after its row, e.g. `aria-label={`Open ${it.title}`}`. The link's accessible name is its content
	 * (`item` and `meta`). Rows wrap their meta under the content on narrow widths.
	 */
	let {
		items,
		getKey = (item: T) => String((item as { id?: unknown } | null)?.id ?? item),
		getLabel = (item: T) => String((item as { label?: unknown } | null)?.label ?? (item as { title?: unknown } | null)?.title ?? (item as { name?: unknown } | null)?.name ?? getKey(item)),
		href,
		onselect,
		item: row,
		meta,
		actions,
		rowAttrs,
		linkAttrs,
		bordered = false,
		dense = false,
		empty,
		label = 'Items',
		class: klass = '',
		...rest
	}: {
		/** The rows, in order. */
		items: T[];
		/** A stable key per item. Default: `item.id`, else `String(item)`. */
		getKey?: (item: T) => string;
		/** The row text when there is no `item` snippet. Default: `item.label`, `item.title`, `item.name`, else the key. */
		getLabel?: (item: T) => string;
		/** The row's link target; return `undefined` for a row that is not a link. */
		href?: (item: T, index: number) => string | undefined;
		/** The row was activated (click, Enter, Space on a button row; click on a link row). */
		onselect?: (key: string, item: T) => void;
		/** Row content: text, badges, tags. Inside the link or button, so no interactive elements in it. Default: the label. */
		item?: Snippet<[item: T, index: number]>;
		/** Secondary text after the content (wraps under it on narrow widths). Inside the link. */
		meta?: Snippet<[item: T, index: number]>;
		/** Trailing controls per row, outside the link. Name each one after the row. */
		actions?: Snippet<[item: T, index: number]>;
		/** Attributes per row's `<li>` (`data-testid`, ...). Return nothing for a row with none. */
		rowAttrs?: (item: T, index: number) => Omit<HTMLAttributes<HTMLLIElement>, 'children'> | undefined;
		/** Attributes per row's main link or button (or static text). */
		linkAttrs?: (item: T, index: number) => Record<string, unknown> | undefined;
		/** An outline around the list and dividers between rows. */
		bordered?: boolean;
		/** Rows exactly `--tr-row-h` high, with tighter padding. */
		dense?: boolean;
		/** Shown instead of the list when `items` is empty. */
		empty?: string | Snippet;
		/** The list's accessible name. */
		label?: string;
		class?: string;
	} & Omit<HTMLAttributes<HTMLUListElement>, 'children' | 'class' | 'onselect'> = $props();
</script>

{#snippet body(it: T, i: number)}
	<span class="lbl">{#if row}{@render row(it, i)}{:else}{getLabel(it)}{/if}</span>
	{#if meta}<span class="meta">{@render meta(it, i)}</span>{/if}
{/snippet}

{#if items.length === 0 && empty}
	<p class="empty {klass}" data-bordered={bordered}>{#if typeof empty === 'string'}{empty}{:else}{@render empty()}{/if}</p>
{:else}
	<ul {...rest} class="il {klass}" aria-label={label} data-bordered={bordered} data-dense={dense}>
		{#each items as it, i (getKey(it))}
			{const key = $derived(getKey(it))}
			{const to = $derived(href?.(it, i))}
			{const ra = $derived(rowAttrs?.(it, i))}
			{const la = $derived(linkAttrs?.(it, i))}
			<li {...ra} data-interactive={!!to || !!onselect}>
				{#if to}
					<a {...la} class="main" href={to} onclick={() => onselect?.(key, it)}>{@render body(it, i)}</a>
				{:else if onselect}
					<button type="button" {...la} class="main" onclick={() => onselect(key, it)}>{@render body(it, i)}</button>
				{:else}
					<div {...la} class="main">{@render body(it, i)}</div>
				{/if}
				{#if actions}<span class="acts">{@render actions(it, i)}</span>{/if}
			</li>
		{/each}
	</ul>
{/if}

<style>
	.il { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; color: var(--tr-on-surface); font-size: var(--tr-text-md); }
	.il[data-bordered='true'] { border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); overflow: hidden; background: var(--tr-surface-container-low); }
	li { position: relative; display: flex; align-items: center; gap: var(--tr-space-2); min-height: calc(var(--tr-row-h, 32px) + 8px); padding: 4px 12px; }
	.il[data-dense='true'] li { min-height: var(--tr-row-h, 32px); padding: 0 8px; }
	.il[data-bordered='true'] li + li { border-top: 1px solid var(--tr-outline-variant); }
	li[data-interactive='true']:hover { background: var(--tr-surface-container-high); }
	.main { flex: 1 1 auto; min-width: 0; display: flex; flex-wrap: wrap; align-items: center; column-gap: var(--tr-space-2); row-gap: 0; box-sizing: border-box; margin: 0; padding: 0; border: 0; background: none; color: inherit; font: inherit; text-align: start; text-decoration: none; }
	a.main, button.main { cursor: pointer; }
	a.main:focus-visible, button.main:focus-visible { outline: none; }
	/* the link or button covers the whole row; actions sit above it */
	a.main::after, button.main::after { content: ''; position: absolute; inset: 0; }
	a.main:focus-visible::after, button.main:focus-visible::after { box-shadow: inset 0 0 0 2px var(--tr-primary); }
	.lbl { min-width: 0; overflow-wrap: anywhere; }
	.meta { margin-inline-start: auto; font-size: var(--tr-text-sm); color: var(--tr-on-surface-variant); }
	.acts { position: relative; z-index: 1; flex: none; display: inline-flex; align-items: center; gap: var(--tr-space-1); }
	.empty { margin: 0; padding: var(--tr-space-3) var(--tr-space-4); color: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); text-align: center; }
	.empty[data-bordered='true'] { border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
