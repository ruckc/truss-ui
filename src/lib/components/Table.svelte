<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLTableAttributes } from 'svelte/elements';

	type Column = string | { header: string; align?: 'start' | 'center' | 'end'; width?: string };
	type Cell = { header: string; align?: 'start' | 'center' | 'end'; width?: string };

	/**
	 * A static, semantic `<table>` styled with tokens, for small read-only data that does not need `DataTable`'s
	 * virtualization, sorting or keyboard grid. `children` are free-form rows (`<tr>`, `<td>`...) rendered inside the `<tbody>`,
	 * so cells can hold buttons, inputs or any markup.
	 *
	 * `columns` renders the header row. A column is a string, or `{ header, align, width }`. `align` applies to the header and to
	 * the body cells of that column (up to 12 columns). For one cell, or for more columns, put `data-align="end"` on the cell.
	 *
	 * The table scrolls horizontally inside a focusable region on narrow screens. Set `maxHeight` to scroll vertically as well, and
	 * `stickyHeader` to keep the header in view while doing so.
	 */
	let {
		caption,
		columns,
		dense = false,
		striped = false,
		hover = false,
		borders = 'rows',
		stickyHeader = false,
		maxHeight,
		class: klass = '',
		children,
		...rest
	}: {
		/** The table's accessible name, rendered as a visible `<caption>`. It also names the scroll region. */
		caption?: string;
		/** Header cells. A string, or `{ header, align?, width? }`. */
		columns?: Column[];
		/** Tighter cell padding and row height. */
		dense?: boolean;
		/** Alternate row shading. */
		striped?: boolean;
		/** Highlight the row under the pointer. */
		hover?: boolean;
		/** `rows` (default) draws a line between rows, `all` adds column lines, `none` draws none. */
		borders?: 'rows' | 'all' | 'none';
		/** Keep the header visible while the table scrolls vertically (needs `maxHeight`, or a parent with a bounded height). */
		stickyHeader?: boolean;
		/** CSS length; the table scrolls vertically past it. */
		maxHeight?: string;
		class?: string;
		/** The body rows. */
		children?: Snippet;
	} & Omit<HTMLTableAttributes, 'children' | 'class'> = $props();

	const cols = $derived((columns ?? []).map((c): Cell => (typeof c === 'string' ? { header: c } : c)));
	const style = $derived(
		[...cols.slice(0, 12).flatMap((c, i) => (c.align ? [`--tr-table-a${i + 1}:${c.align}`] : [])), ...(maxHeight ? [`max-height:${maxHeight}`] : [])].join(';')
	);
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class={["wrap", klass]} role="region" aria-label={caption} tabindex="0" {style} data-sticky={stickyHeader}>
	<table {...rest} data-dense={dense} data-striped={striped} data-hover={hover} data-borders={borders}>
		{#if caption}<caption>{caption}</caption>{/if}
		{#if cols.length}
			<thead>
				<tr>
					{#each cols as c, i (i)}
						<th scope="col" data-align={c.align} style:width={c.width}>{c.header}</th>
					{/each}
				</tr>
			</thead>
		{/if}
		<tbody>{@render children?.()}</tbody>
	</table>
</div>

<style>
	.wrap { overflow: auto; max-width: 100%; border-radius: var(--tr-radius-sm); }
	.wrap:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	table { width: 100%; border-collapse: separate; border-spacing: 0; font: var(--tr-text-md) var(--tr-font-sans); color: var(--tr-on-surface); }
	caption { padding: 0 0 8px; text-align: start; font-weight: 600; color: var(--tr-on-surface); }
	table :global(th), table :global(td) { padding: 0 12px; height: var(--tr-row-h, 32px); text-align: start; vertical-align: middle; }
	[data-dense='true'] :global(th), [data-dense='true'] :global(td) { height: calc(var(--tr-row-h, 32px) - 8px); padding: 0 8px; }
	thead th { height: var(--tr-row-h-head, 28px); background: var(--tr-surface-container); color: var(--tr-on-surface-variant); font-weight: 600; font-size: var(--tr-text-sm); white-space: nowrap; border-bottom: 1px solid var(--tr-outline-variant); }
	[data-sticky='true'] thead th { position: sticky; top: 0; z-index: 1; }
	[data-borders='rows'] :global(tbody tr + tr > *), [data-borders='all'] :global(tbody tr + tr > *) { border-top: 1px solid var(--tr-outline-variant); }
	[data-borders='all'] :global(td + td), [data-borders='all'] :global(th + th) { border-inline-start: 1px solid var(--tr-outline-variant); }
	[data-striped='true'] :global(tbody tr:nth-child(even)) { background: var(--tr-surface-container-low, var(--tr-surface-container)); }
	[data-hover='true'] :global(tbody tr:hover) { background: var(--tr-surface-container-high); }

	/* alignment: per column (the custom properties set from `columns`), or per cell with data-align */
	table :global(:is(th, td):nth-child(1):not([data-align])) { text-align: var(--tr-table-a1, start); }
	table :global(:is(th, td):nth-child(2):not([data-align])) { text-align: var(--tr-table-a2, start); }
	table :global(:is(th, td):nth-child(3):not([data-align])) { text-align: var(--tr-table-a3, start); }
	table :global(:is(th, td):nth-child(4):not([data-align])) { text-align: var(--tr-table-a4, start); }
	table :global(:is(th, td):nth-child(5):not([data-align])) { text-align: var(--tr-table-a5, start); }
	table :global(:is(th, td):nth-child(6):not([data-align])) { text-align: var(--tr-table-a6, start); }
	table :global(:is(th, td):nth-child(7):not([data-align])) { text-align: var(--tr-table-a7, start); }
	table :global(:is(th, td):nth-child(8):not([data-align])) { text-align: var(--tr-table-a8, start); }
	table :global(:is(th, td):nth-child(9):not([data-align])) { text-align: var(--tr-table-a9, start); }
	table :global(:is(th, td):nth-child(10):not([data-align])) { text-align: var(--tr-table-a10, start); }
	table :global(:is(th, td):nth-child(11):not([data-align])) { text-align: var(--tr-table-a11, start); }
	table :global(:is(th, td):nth-child(12):not([data-align])) { text-align: var(--tr-table-a12, start); }
	table :global([data-align='center']) { text-align: center; }
	table :global([data-align='end']) { text-align: end; }
	table :global([data-align='start']) { text-align: start; }
</style>
