<script lang="ts">
	import { csstext } from '../cssvars.js';
	import SsrStyle from './SsrStyle.svelte';
	import GeneratedStyle from './GeneratedStyle.svelte';
	import { DEV } from 'esm-env';
	import { bodyRoles, cssString, stackCss, stackRoles, stackWidth, type StackRole } from '../table-stack.js';
	const uid = $props.id();
	import { cssvars } from '../cssvars.js';
	import { scrollFocus } from '../scrollfocus.js';
	import type { Snippet } from 'svelte';
	import type { HTMLTableAttributes } from 'svelte/elements';

	type Header = string | Snippet<[number]>;
	type Stack = {
		/** With `stackBelow`: the column's place in the stacked block (default `secondary`; the first column leads when none is `title`). */
		stack?: StackRole;
		/** With `stackBelow`: show the (string) header before the cell's content in the stacked block. */
		stackLabel?: boolean;
	};
	type Column = string | ({ header: Header; align?: 'start' | 'center' | 'end'; width?: string } & Stack);
	type Cell = { header: Header; align?: 'start' | 'center' | 'end'; width?: string } & Stack;

	/**
	 * A static, semantic `<table>` styled with tokens, for small read-only data that does not need `DataTable`'s
	 * virtualization, sorting or keyboard grid. `children` are free-form rows (`<tr>`, `<td>`...) rendered inside the `<tbody>`,
	 * so cells can hold buttons, inputs or any markup.
	 *
	 * `columns` renders the header row. A column is a string, or `{ header, align, width }`. `align` applies to the header and to
	 * the body cells of that column (up to 12 columns). For one cell, or for more columns, put `data-align="end"` on the cell.
	 *
	 * A column's `header` may be a Snippet (receiving the column index) for markup such as a link or a second line, or pass `head` to
 * render every header cell yourself (it receives the column and its index). Either way the cell stays a `<th scope="col">`.
 *
 * `stickyFirstColumn` pins the first column while the table scrolls sideways (the row headers of a matrix). With `stickyHeader` the
 * corner cell sticks on both axes and stays above the rest.
 *
 * `stackBelow` (#449) turns each body row into a block while the table's container (the wrapper, not the viewport) is narrower than that
 * many px: the cell of the `title` column leads, the `action` column sits at the end of the title line, the `secondary` cells flow under
 * them (each after its header when the column has `stackLabel`), and `hidden` columns are not shown. Columns map to the cells of each
 * row by position. Above that width it is the normal table. The elements stay a table and get explicit `table`, `row`, `cell` and
 * `columnheader` roles, and every body cell names its header with `headers`, so screen readers still read rows, cells and their column
 * headers (counting `colspan` and `rowspan`; the stacked layout itself places a row's cells by their position in it). Rows the app renders get their
 * roles once the page runs (the table, header and row group carry them in the server markup too): for a page that must be read before it
 * hydrates, write `role="row"` and `role="cell"` on the rows yourself. An explicit `role` on the table is kept (and warned about in
 * development when it is not a table role). The header row is visually hidden while stacked (it stays in the accessibility tree), so keep links and buttons out of it.
 * A `hidden` column is `display: none` while stacked: hidden from screen readers too. On a coarse pointer the row's controls get 44px
 * targets. The wrapper gets `container-type: inline-size`, so it takes its width from its parent (a block, or a stretched flex or grid item).
 *
 * The table scrolls horizontally on narrow screens; while it scrolls (and holds no link or button of its own) the wrapper is a named, focusable region, so the keyboard can scroll it. Set `maxHeight` to scroll vertically as well, and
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
		stickyFirstColumn = false,
		maxHeight,
		stackBelow,
		class: klass = '',
		children,
		head,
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
		/** Pin the first column (header and body cells) while the table scrolls horizontally. It gets an opaque background, and an edge shadow once scrolled. */
		stickyFirstColumn?: boolean;
		/** Render each header cell's content: receives the column (`{ header, align?, width? }`) and its index. Overrides `header`. */
		head?: Snippet<[Cell, number]>;
		/** CSS length; the table scrolls vertically past it. */
		maxHeight?: string;
		/** Stack each row into a block while the table's container is narrower than this many px (a container query, not the viewport width). Columns choose their place with `stack` and `stackLabel`. */
		stackBelow?: number;
		class?: string;
		/** The body rows. */
		children?: Snippet;
	} & Omit<HTMLTableAttributes, 'children' | 'class'> = $props();

	const cols = $derived((columns ?? []).map((c): Cell => (typeof c === 'string' ? { header: c } : c)));
	let scrolled = $state(false);
	const below = $derived(stackWidth(stackBelow));
	const headIds = $derived(cols.map((_, i) => `${uid}-h${i}`));
	$effect(() => {
		// an app's own role is kept; one that is not a table leaves the stacked rows without table semantics
		if (DEV && below !== undefined && rest.role && !['table', 'grid', 'treegrid'].includes(String(rest.role))) console.warn(`[truss] <Table role="${rest.role}" stackBelow>: the role is kept, so the stacked rows are not announced as a table. Drop the role, or stackBelow.`);
	});
	const stackSheet = $derived.by(() => {
		if (below === undefined) return '';
		const roles = stackRoles(cols);
		const cells: Record<StackRole, string[]> = { title: [], secondary: [], action: [], hidden: [] };
		roles.forEach((r, i) => cells[r].push(`:nth-child(${i + 1})`));
		if (!cols.length) cells.title.push(':first-child');
		const labels = cols.flatMap((c, i) => (c.stackLabel && typeof c.header === 'string' && c.header && roles[i] !== 'hidden' ? [`S > table > tbody > tr > :nth-child(${i + 1})::before { content: ${cssString(c.header)} / ""; margin-inline-end: 6px; font-weight: 600; }`] : []));
		return stackCss({
			id: uid,
			below,
			table: '> table',
			cells,
			extra: [
				'S > table > thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }',
				"S > table:not([data-borders='none']) > tbody > tr + tr { border-top: 1px solid var(--tr-outline-variant); }",
				"S > table[data-dense='true'] > tbody > tr { padding: 4px 8px; }",
				...labels
			].join('\n')
		});
	});
	const style = $derived(
		[...cols.slice(0, 12).flatMap((c, i) => (c.align ? [`--tr-table-a${i + 1}:${c.align}`] : [])), ...(maxHeight ? [`max-height:${maxHeight}`] : [])].join(';')
	);
</script>

<SsrStyle {uid} rules={{ '': style }} />
{#if stackSheet}<GeneratedStyle css={stackSheet} />{/if}
<div class={["wrap", klass]} data-stack-id={below === undefined ? undefined : uid} {@attach scrollFocus(() => ({ label: caption }))} data-sv={uid} {@attach csstext(() => style)} data-sticky={stickyHeader} data-sticky-col={stickyFirstColumn} data-scrolled={stickyFirstColumn && scrolled} onscroll={(e) => (scrolled = e.currentTarget.scrollLeft !== 0)}>
	<table {...rest} role={below === undefined ? rest.role : (rest.role ?? 'table')} {@attach below === undefined ? undefined : bodyRoles(() => headIds)} data-dense={dense} data-striped={striped} data-hover={hover} data-borders={borders}>
		{#if caption}<caption>{caption}</caption>{/if}
		{#if cols.length}
			<thead role={below === undefined ? undefined : 'rowgroup'}>
				<tr role={below === undefined ? undefined : 'row'}>
					{#each cols as c, i (i)}
						<th scope="col" id={below === undefined ? undefined : headIds[i]} role={below === undefined ? undefined : 'columnheader'} data-align={c.align} {@attach cssvars(() => ({ 'width': c.width }))}>{#if head}{@render head(c, i)}{:else if typeof c.header === 'string'}{c.header}{:else}{@render c.header(i)}{/if}</th>
					{/each}
				</tr>
			</thead>
		{/if}
		<tbody role={below === undefined ? undefined : 'rowgroup'}>{@render children?.()}</tbody>
	</table>
</div>

<style>
	.wrap { overflow: auto; max-width: 100%; border-radius: var(--tr-radius-sm); }
	.wrap:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	table { width: 100%; border-collapse: separate; border-spacing: 0; font: var(--tr-text-md) var(--tr-font-sans); color: var(--tr-on-surface); }
	caption { padding: 0 0 8px; text-align: start; font-weight: 600; color: var(--tr-on-surface); }
	table :global(th), table :global(td) { padding: 0 12px; height: var(--tr-row-h, 32px); text-align: start; vertical-align: middle; }
	[data-dense='true'] :global(th), [data-dense='true'] :global(td) { height: calc(var(--tr-row-h, 32px) - 8px); padding: 0 8px; }
	thead th { height: var(--tr-row-h-head, 28px); background: var(--tr-surface-container); color: var(--tr-on-surface-variant); font-family: var(--tr-table-head-font, var(--tr-label-font, inherit)); font-weight: var(--tr-table-head-weight, var(--tr-label-weight, 600)); font-size: var(--tr-table-head-size, var(--tr-label-size, var(--tr-text-sm))); letter-spacing: var(--tr-table-head-tracking, var(--tr-label-tracking, inherit)); text-transform: var(--tr-table-head-transform, var(--tr-label-transform, inherit)); white-space: nowrap; border-bottom: 1px solid var(--tr-outline-variant); }
	[data-sticky='true'] thead th { position: sticky; top: 0; z-index: 2; }
	/* sticky first column: opaque so scrolled content never shows through; the corner sits above both axes */
	[data-sticky-col='true'] :global(tr > :first-child) { position: sticky; inset-inline-start: 0; z-index: 1; background: var(--tr-surface); }
	[data-sticky-col='true'] thead th:first-child { background: var(--tr-surface-container); z-index: 2; }
	[data-sticky-col='true'][data-sticky='true'] thead th:first-child { z-index: 3; }
	[data-sticky-col='true'][data-scrolled='true'] :global(tr > :first-child) { box-shadow: 1px 0 0 var(--tr-outline-variant), 4px 0 8px -2px color-mix(in srgb, var(--tr-on-surface) 25%, transparent); }
	[data-sticky-col='true'] table[data-striped='true'] :global(tbody tr:nth-child(even) > :first-child) { background: var(--tr-surface-container-low, var(--tr-surface-container)); }
	[data-sticky-col='true'] table[data-hover='true'] :global(tbody tr:hover > :first-child) { background: var(--tr-surface-container-high); }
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
