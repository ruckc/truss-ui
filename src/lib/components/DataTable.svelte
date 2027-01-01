<script module lang="ts">
	import type { PaginationLabels } from './Pagination.svelte';

	export type DataTableLabels = {
		// ----- toolbar
		/** Selection count beside the toolbar (live region); `formatted` is `n` in the table's locale. */
		selected: (n: number, formatted: string) => string;
		/** Toolbar button that clears the one active filter. */
		clearFilter: string;
		/** Toolbar button that clears several active filters. */
		clearFilters: (n: number) => string;
		/** Row count of a table without pagination; `formatted` is `n` in the table's locale, `more` is true while more rows can load. */
		rowCount: (n: number, formatted: string, more: boolean) => string;
		/** Toolbar button that opens the copy and export menu. */
		copyExport: string;
		/** Accessible name of the copy and export menu. */
		copyExportMenu: string;
		/** Menu entry that copies the rows in a format (`TSV`, `CSV`, `JSON` or an exporter's label). */
		copyAs: (format: string) => string;
		/** Menu entry that downloads the rows in a format (`CSV`, `JSON`). */
		download: (format: string) => string;
		/** Toast after a copy; `format` is the format's name. */
		copied: (n: number, formatted: string, format: string) => string;
		/** Toast when the clipboard refused. */
		copyFailed: string;
		/** Name of a format given as a function, in the "copied" toast. */
		customFormat: string;
		/** Toolbar button that opens the column chooser. */
		columns: string;
		/** Accessible name of the column chooser list. */
		visibleColumns: string;
		/** Accessible name of the quick search field (`searchable`). */
		search: string;
		/** Placeholder of the quick search field. */
		searchPlaceholder: string;
		/** Accessible name of the quick search field's clear button. */
		clearSearch: string;
		// ----- selection and rows
		/** Accessible name of the select-all checkbox of a paginated table. */
		selectAllPage: string;
		/** Accessible name of the select-all checkbox. */
		selectAll: string;
		/** Accessible name of a row's checkbox. */
		selectRow: string;
		/** Accessible name of a row's detail button when the detail is open. */
		hideDetails: string;
		/** Accessible name of a row's detail button when the detail is closed. */
		showDetails: string;
		/** Accessible name of a tree row's button when it is expanded. */
		collapse: string;
		/** Accessible name of a tree row's button when it is collapsed. */
		expand: string;
		/** Accessible name of the row context menu. */
		rowActions: string;
		/** Shown in place of an empty group or filter value. */
		emptyValue: string;
		/** Text of a table without rows (the `empty` prop wins). */
		empty: string;
		/** Accessible name of the spinner under the rows while more load. */
		loadingMoreRows: string;
		/** Visible text under the rows while more load. */
		loadingMore: string;
		/** Button that cancels the loading. */
		cancel: string;
		// ----- column header: filters, sort, menu
		/** Placeholder of a text filter. */
		filterPlaceholder: string;
		/** Accessible name of a column's text filter. */
		filterOf: (header: string) => string;
		/** Accessible name of a column's value filter button; `summary` is `all` or the choice. */
		filterOfValue: (header: string, summary: string) => string;
		/** Value filter summary when nothing is picked. */
		all: string;
		/** Value filter summary when several values are picked. */
		valuesSelected: (n: number) => string;
		/** Placeholder of a number filter's lower bound. */
		min: string;
		/** Placeholder of a number filter's upper bound. */
		max: string;
		/** Accessible name of a number filter's lower bound. */
		minimum: (header: string) => string;
		/** Accessible name of a number filter's upper bound. */
		maximum: (header: string) => string;
		/** Accessible name of a column's menu button. */
		columnMenu: (header: string) => string;
		/** Tooltip of a column's menu button. */
		filterAndSort: string;
		/** Accessible name of a column's resize handle. */
		resizeColumn: (header: string) => string;
		/** Accessible name of a column's list of filter values. */
		values: (header: string) => string;
		/** Heading of the sort group of the column menu. */
		sort: string;
		/** Column menu: sort ascending. */
		sortAscending: string;
		/** Column menu: sort descending. */
		sortDescending: string;
		/** Column menu: remove the sort. */
		clearSort: string;
		/** Accessible name of the sort control shown above stacked rows (`stackBelow`). */
		sortBy: string;
		/** Sort control above stacked rows: the choice that removes the sort. */
		unsorted: string;
		/** Sort control above stacked rows: a sortable column and a direction. */
		sortOption: (header: string, descending: boolean) => string;
		/** Sort control above stacked rows: the current sort, on a key that is not a column. */
		customSort: string;
		/** Heading of the filter group of the column menu. */
		filter: string;
		/** Column menu: remove this column's filter. */
		clearColumnFilter: string;
		/** Value filter popover: remove the filter. */
		clear: string;
		/** Column menu: hide the column. */
		hideColumn: string;
		// ----- cell editing
		/** Keyboard help of a table with editable cells. */
		editHint: string;
		/** Announcement when a cell enters edit mode. */
		editing: (header: string) => string;
		/** Announcement after an edit was saved. */
		updated: (header: string) => string;
		/** Announcement after an edit was cancelled. */
		editCancelled: string;
		// ----- drag and drop (announcements)
		/** Announcement after rows were dropped on a row; `target` is that row's first cell. */
		moved: (what: string, target: string) => string;
		/** Announcement after rows were cut (Ctrl+X). */
		cut: (what: string) => string;
		/** Announcement when a paste was refused. */
		cannotMove: (what: string) => string;
		/** Announcement after Escape cleared the cut rows. */
		cutCancelled: string;
		/** Announcement after a pointer drag was cancelled. */
		moveCancelled: string;
	};
	const DEFAULTS: DataTableLabels = {
		selected: (_n, formatted) => `${formatted} selected`,
		clearFilter: 'Clear filter',
		clearFilters: (n) => `Clear ${n} filters`,
		rowCount: (_n, formatted, more) => `${formatted}${more ? '+' : ''} rows`,
		copyExport: 'Copy / Export',
		copyExportMenu: 'Copy and export',
		copyAs: (format) => `Copy as ${format}`,
		download: (format) => `Download ${format}`,
		copied: (n, formatted, format) => `Copied ${formatted} ${n === 1 ? 'row' : 'rows'} as ${format}`,
		copyFailed: 'Could not copy to the clipboard',
		customFormat: 'custom format',
		columns: 'Columns',
		visibleColumns: 'Visible columns',
		search: 'Search rows',
		searchPlaceholder: 'Search…',
		clearSearch: 'Clear search',
		selectAllPage: 'Select all rows on this page',
		selectAll: 'Select all rows',
		selectRow: 'Select row',
		hideDetails: 'Hide details',
		showDetails: 'Show details',
		collapse: 'Collapse',
		expand: 'Expand',
		rowActions: 'Row actions',
		emptyValue: '(empty)',
		empty: 'No matching rows',
		loadingMoreRows: 'Loading more rows',
		loadingMore: 'Loading more…',
		cancel: 'Cancel',
		filterPlaceholder: 'Filter…',
		filterOf: (header) => `Filter ${header}`,
		filterOfValue: (header, summary) => `Filter ${header}: ${summary}`,
		all: 'All',
		valuesSelected: (n) => `${n} selected`,
		min: 'Min',
		max: 'Max',
		minimum: (header) => `${header} minimum`,
		maximum: (header) => `${header} maximum`,
		columnMenu: (header) => `${header} column menu`,
		filterAndSort: 'Filter and sort',
		resizeColumn: (header) => `Resize ${header} column`,
		values: (header) => `${header} values`,
		sort: 'Sort',
		sortAscending: 'Sort ascending',
		sortDescending: 'Sort descending',
		clearSort: 'Clear sort',
		sortBy: 'Sort by',
		unsorted: 'Unsorted',
		sortOption: (header, descending) => `${header}, ${descending ? 'descending' : 'ascending'}`,
		customSort: 'Custom sort',
		filter: 'Filter',
		clearColumnFilter: 'Clear filter',
		clear: 'Clear',
		hideColumn: 'Hide column',
		editHint: "Editable cells: press Right Arrow to move into a row's cells, then Enter or F2 to edit.",
		editing: (header) => `Editing ${header}. Enter saves, Escape cancels, Tab moves to the next editable cell.`,
		updated: (header) => `${header} updated`,
		editCancelled: 'Edit cancelled',
		moved: (what, target) => `Moved ${what} into ${target}`,
		cut: (what) => `${what} cut. Move to a target and press Control V to move it there.`,
		cannotMove: (what) => `Cannot move ${what} here`,
		cutCancelled: 'Cut cancelled',
		moveCancelled: 'Move cancelled'
	};

	/** What `DataTable`'s `onexport` reports after a copy or download from the Copy / Export menu, or a Control+C copy of rows. */
	export type DataTableExportEvent = {
		/** `'csv'`, `'tsv'` or `'json'` for the built-in formats; a custom exporter's `label`. */
		format: string;
		/** How many rows were exported. */
		rows: number;
		/** Copied to the clipboard, or downloaded as a file. */
		action: 'copy' | 'download';
		/** The Copy / Export menu, or Control+C (Cmd+C) on a row (always `'tsv'`, the checked rows or that row). */
		source: 'menu' | 'keyboard';
	};
</script>

<script lang="ts" generics="T extends Record<string, any>">
	import { tick, untrack, type Snippet } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import type { HTMLAttributes } from 'svelte/elements';
	import Icon from '../icons/Icon.svelte';
	import { writeClipboard } from '../clipboard.js';
	import { kindIcons } from '../datatypes.js';
	import Button from './Button.svelte';
	import SsrStyle from './SsrStyle.svelte';
	import { cssvars } from '../cssvars.js';
	import { scrollFocus } from '../scrollfocus.js';
	import Pagination from './Pagination.svelte';
	import Checkbox from './Checkbox.svelte';
	import Input from './Input.svelte';
	import Menu from './Menu.svelte';
	import NumberInput from './NumberInput.svelte';
	import Popover from './Popover.svelte';
	import SearchField from './SearchField.svelte';
	import Select from './Select.svelte';
	import Spinner from './Spinner.svelte';

	import { toasts } from '../toast.svelte.js';
	import { useLabels } from '../labels.js';
	import { consumeEscape } from '../popover.js';
	import GeneratedStyle from './GeneratedStyle.svelte';
	import { DEV } from 'esm-env';
	import { stackCss, stackRoles, stackWidth, type StackRole } from '../table-stack.js';
	import { displayValue, titleValue, serializeRows, type ExportFormat, type ExportSerializer } from '../table-export.js';
	import type { Column, ColumnFilters, DataTableQuery, MenuEntry, SortState } from '../types.js';
	import { startDrag } from '../drag.js';
	import { startPayloadDrag, registerDropZone, cutPayload, peekCut, clearCut, announce, type DragPayload } from '../dnd.js';

	/** Any other attribute (`data-*`, `aria-*`, `id`, `class`, `style`, ...) is forwarded to the root `<div class="tr-table">` that wraps the toolbar, the scrolling grid and the pager. */
	let {
		columns,
		rows,
		rowKey,
		getChildren,
		groupBy,
		groupMode = 'header',
		group,
		detail,
		detailMode = 'always',
		cell,
		selected = $bindable(),
		selectable = false,
		checked = $bindable([]),
		columnMenu = false,
		hiddenColumns = $bindable(),
		widths = $bindable({}),
		persist,
		oncolumnresize,
		toolbar,
		caption,
		maxHeight = '420px',
		height = 'auto',
		width = 'auto',
		stackBelow,
		// pagination vs. continuous
		pagination = true,
		pageSize = $bindable(10),
		page = $bindable(1),
		total,
		// virtual scrolling + infinite loading
		virtual = false,
		rowHeight,
		overscan = 6,
		hasMore = false,
		loading = false,
		loadThreshold = 8,
		onloadmore,
		// streaming / refresh state
		stale = false,
		status,
		oncancel,
		// rows: activation, focus, context menu
		onactivate,
		onfocusrow,
		onrowhover,
		highlighted,
		rowMenu,
		dragRows,
		canDropOnRow,
		ondroprow,
		// inline editing
		editCell,
		oncommit,
		// formatting + export
		locale,
		headerExtra,
		header,
		headerMenu,
		exporters,
		formulaGuard = true,
		onexport,
		// column filtering / sorting
		filterable = false,
		filters = $bindable({}),
		search = $bindable(''),
		searchable = false,
		sort = $bindable(null),
		remote = false,
		onquery,
		filterDelay,
		empty,
		labels,
		paginationLabels,
		class: cls,
		...rest
	}: {
		columns: Column<T>[];
		rows: T[];
		rowKey: (row: T) => string;
		/** Provide to render a tree-grid; first column gets indentation + expander. The table is `role="treegrid"` whenever rows open and close (here, with `groupBy` headers and with `detailMode="expand"`), else `role="grid"`. */
		getChildren?: (row: T) => T[] | undefined;
		/**
		 * Group the rows by a column key or a function returning the group label. Applied after sorting and filtering: groups appear in the order
		 * their first row appears, rows keep their sort order inside a group. With `getChildren`, only the top-level rows are grouped (children stay under their parent).
		 * Export, copy, drag and select-all see the plain rows (headers are never exported; a collapsed group's rows are still exported).
		 */
		groupBy?: keyof T | ((row: T) => string);
		/**
		 * `'header'` (default): a full-width, collapsible header row (label and count) before each group; keyboard: focus it, then Enter / Space toggles, ArrowRight expands, ArrowLeft collapses.
		 * `'span'`: no header row; the group's column (the `groupBy` key, or the first column when `groupBy` is a function) shows its value only on the first row of each group (and on the first row of the
		 * rendered window or page), with the separators between the group's cells removed. This is CSS, not a real rowspan, so sticky headers and virtualization keep working; continuation cells keep the value for screen readers as hidden text.
		 */
		groupMode?: 'header' | 'span';
		/** Content of a group header (`groupMode="header"`): the group label and its top-level rows. Default: the label and the row count. */
		group?: Snippet<[key: string, rows: T[]]>;
		/**
		 * Renders an extra full-width row under each record (a multi-line record layout). With `virtual` the row is exactly one row tall (content is clipped), otherwise it grows with its content.
		 * It is a row of the grid: focusable, in `aria-rowcount`, counted by pagination.
		 */
		detail?: Snippet<[row: T]>;
		/** `'always'` (default): every record shows its detail row. `'expand'`: a toggle in the first column (and ArrowRight / ArrowLeft on the row) shows or hides it. */
		detailMode?: 'always' | 'expand';
		/**
		 * Table-level cell renderer: it replaces the rendering of EVERY column (columns without their own `cell`), so a column it does not handle
		 * renders nothing unless the snippet falls back to `{text}`. To customise a single column, set `Column.cell` instead: that affects only
		 * that column and every other column keeps its default text. A column's own `cell` wins over this snippet.
		 * The third argument is the default text for the cell (what `displayValue(row, column, locale)` returns:
		 * `Column.type`, `Column.format` and `locale` applied), so a snippet can customise some columns and
		 * render `{text}` for the rest. Display only: sorting, filtering and export keep using the raw value.
		 */
		cell?: Snippet<[row: T, column: Column<T>, text: string]>;
		/**
		 * Active (highlighted) row id. Bindable. When the app changes it (not a click or key in the table), the row is scrolled into view
		 * without taking focus, as `scrollToRow` does: across a virtual list, on its page when paged, in a collapsed group or tree parent.
		 */
		selected?: string;
		/** Show checkbox column; `checked` holds the checked row ids. */
		selectable?: boolean;
		checked?: string[];
		/** Show a column visibility menu (the Columns button in the bar, and Hide column in a heading's menu). It never hides the last visible column. */
		columnMenu?: boolean;
		/**
		 * Keys of the hidden columns. Bindable: the Columns menu and Hide column write it, and the app can set it. Left unset, it starts from
		 * `Column.hidden` (or, with `persist`, the stored choices); a column added later gets its `Column.hidden` when it first appears, unless the user or the app already chose.
		 * Writing it counts as an explicit choice for every key it adds or removes. A value that would hide every column keeps the first one visible.
		 */
		hiddenColumns?: string[];
		/** Column widths in px by column key, set by resizing (drag or ArrowLeft/ArrowRight on the handle). Bindable; seed it to restore saved widths. A key that is absent uses `Column.width` (default 160). */
		widths?: Record<string, number>;
		/**
		 * localStorage key: column widths and visibility are restored on mount and written whenever they change, as JSON
		 * `{ widths: { [key]: px }, shown: [key], hidden: [key] }`. `shown` and `hidden` hold only the columns the user (or the app, via
		 * `hiddenColumns`) explicitly showed or hid, so `Column.hidden` keeps applying to columns never touched. Older values are still restored:
		 * the widths object alone (no visibility choices) and `{ widths, hidden }` (each listed key is user-hidden).
		 * Stale or unknown keys and invalid values are ignored; restored widths are clamped to each column's `minWidth`/`maxWidth`.
		 * A width already present in `widths` (a seeded binding) wins over the stored one, and so does a `hiddenColumns` the app passes
		 * at mount (leave it `undefined` to let the stored visibility apply). Unavailable storage is ignored.
		 */
		persist?: string;
		/** A resize changed a column's width (called on every step of a drag, and on each key press), with the clamped width in px. */
		oncolumnresize?: (key: Column<T>['key'], width: number) => void;
		toolbar?: Snippet;
		caption: string;
		/**
		 * Height cap of the table: the toolbar, the scrolling area and the pager together (the rows scroll in what the toolbar and the pager leave);
		 * any CSS length (`'420px'`, `'60vh'`). Virtual mode needs it bounded.
		 * A percentage caps the scrolling area and only resolves when the table itself has a height, so to fill a parent use `height="fill"` instead.
		 * `'viewport'` fits a page-level table to the viewport: the table reaches down to 16px above the bottom of the viewport, measured from
		 * where its top sits in the page (as if the page, and every scroller around the table, were scrolled to the top), and never below 240px.
		 * Inside a modal dialog, a popover or a `position: fixed` container, which do not scroll with the page, the top is measured in that container
		 * instead (as if it, and the scrollers inside it, were scrolled to the top). It follows window resizes (`100dvh`, so a phone's collapsing
		 * toolbar too), content above it that grows, shrinks, appears or goes, and the end of a container's opening animation. Before it is measured
		 * (the server-rendered first paint) the top is taken to be 17rem down, so the table paints short and grows on hydration.
		 */
		maxHeight?: 'viewport' | (string & {});
		/**
		 * `'auto'` (default): as tall as the rows, up to `maxHeight`. `'fill'`: the table takes the full height of its parent
		 * (`maxHeight` is ignored) and the rows scroll inside it, also when the content is shorter. The parent needs a definite
		 * height: a fixed size, a flex or grid item that is sized by its container (give a flex item `min-height: 0`), or a
		 * `height: 100%` chain up to a sized ancestor. Works with `virtual`: the window follows the parent as it resizes.
		 */
		height?: 'auto' | 'fill';
		/**
		 * `'auto'` (default): the table is exactly as wide as its columns (`Column.width`, default 160), which can leave blank space on the right of a wider container.
		 * `'fill'`: the table is at least as wide as its container (measured with a ResizeObserver) and the leftover space is shared out. With a theme's `--tr-table-inset` that is the width inside the inset, so the table fills without scrolling sideways. Which columns take it:
		 * the columns with `Column.flex`, in proportion to `flex`; if none has `flex`, every column in proportion to its width. A column you resized (a key in `widths`, also a restored `persist` or seeded one) keeps
		 * that width and no longer takes leftover (if every column was resized, the last one takes it); a `Column.pinned` column takes none unless it has `flex`; `minWidth` / `maxWidth` are respected. Resizing a column gives to or takes from the flexible columns. When the columns are wider
		 * than the container the table scrolls horizontally as usual. Until measured (SSR) the table is `min-width: 100%`, so it already fills.
		 */
		width?: 'auto' | 'fill';
		/**
		 * Stack each row into a block while the table is narrower than this many px (#449): a container query on the table's root, never the
		 * viewport width. Columns choose their place with `Column.stack` (`title`, `secondary`, `action`, `hidden`) and `Column.stackLabel`;
		 * above the width it is the normal table with every column. The root gets `container-type: inline-size`, so it takes its width from its
		 * parent (a block, or a stretched flex or grid item), not from its columns.
		 *
		 * While stacked the table keeps its grid semantics: the elements stay a table, with explicit `row`, `gridcell`, `columnheader` and `rowgroup`
		 * roles, and every cell names its column header with `headers`. The header row is visually hidden (it stays in the accessibility tree; its
		 * sort buttons leave the Tab order) and a sort control above the blocks lists every sortable column in both directions. The action column's
		 * controls, the checkboxes and the twisties get 44px targets on a coarse pointer.
		 * - `selectable`: each block starts with its checkbox; the select-all checkbox stays above the blocks.
		 * - `pinned` columns do not stick (they take their `stack` place); resizing is off (the grips are hidden).
		 * - `groupBy`: header rows become full-width blocks; in `groupMode="span"` every block shows its group value.
		 * - Inline editing (`Column.editable`), `detail` rows, trees, drag and drop and the row menu work as in the table.
		 * - Not supported: `virtual` (its rows must be one fixed height: a virtual table never stacks), and the filter row and heading menus of
		 *   `filterable` (hidden while stacked; the filters keep applying, Clear filters and `searchable` stay). Both warn in development.
		 */
		stackBelow?: number;

		/** Page the rows with a pager under the table (it has its own space there and never covers the rows, since 1.86.0). Turn off for one continuous (optionally virtual) list. */
		pagination?: boolean;
		/** Rows per page (when paginated). Bindable. */
		pageSize?: number;
		/**
		 * The page shown, 1-based. Bindable: bind it to keep the page in the URL, or (with `remote` and `total`) to fetch that page.
		 * Changing the filters, the sort or the search returns to page 1, unless `page` changes in the same update (an app restoring a whole
		 * state, such as a back navigation that puts back the filters and page 3, keeps that page). Server-paged (`remote` with `total`), only a
		 * change made in the table itself (the filter row, the column menu, a header sort, the search field) returns to page 1: filters, sort or
		 * search the app sets through their bindings leave `page` as the app has it, so a restore of filter A and page 3 while already on page 3
		 * keeps page 3 (set `page = 1` yourself when an app-side filter change should start over). Kept within the page count.
		 */
		page?: number;
		/**
		 * With `remote`: how many rows the server has for the current filters and search (#414). The table then takes `rows` as the current
		 * page (it does not slice them), the pager counts its pages from `total` ("21–40 of 1,240"), and Next / Previous set `page` (and call
		 * `onquery`) for you to fetch that page. `page` is not pulled back within the page count while `stale` or `loading` is set, nor (with
		 * `onquery`) before the server first answers after mount (`rows` or `total` change), so a page restored from the URL survives until the
		 * first fetch comes back, whatever placeholder `total` has meanwhile (give it a number, such as 0, from the first render). Without `pagination` the row count in the bar shows `total`.
		 * Ignored without `remote`; a remote table without `total` pages its `rows` locally, as before.
		 */
		total?: number;

		/** Render only the rows in view (fixed `rowHeight`). Needs a bounded `maxHeight`. Use with `pagination={false}`. */
		virtual?: boolean;
		/** px; every row is exactly this tall when `virtual`. Defaults to the `--tr-row-h` density token (32px). */
		rowHeight?: number;
		/** Extra rows rendered above/below the viewport. */
		overscan?: number;
		/** Infinite scroll: more rows exist beyond `rows`. */
		hasMore?: boolean;
		/** Infinite scroll: a fetch is in flight (shows a spinner row). */
		loading?: boolean;
		/** Request more when within this many rows of the bottom. */
		loadThreshold?: number;
		/** Called near the end of the list. Append to `rows` (or flip `hasMore` off); it is not called again until `rows.length` changes. */
		onloadmore?: () => void | Promise<void>;
		/** The rows are out of date while a refresh loads: dims them but keeps them visible and interactive, and marks the table `aria-busy`. */
		stale?: boolean;
		/** Status text in the bar (paged or continuous), e.g. "1,240 rows · streaming…". Replaces the default row count. `info.total` is the server's `total` with `remote`. */
		status?: Snippet<[info: { count: number; hasMore: boolean; loading: boolean; total?: number }]>;
		/** Shows a Cancel button in the loading row; call it to abort the in-flight fetch. */
		oncancel?: () => void;
		/** Enter or double-click on a row (Space only selects). */
		onactivate?: (row: T) => void;
		/**
		 * The focused row changed: the row or one of its cells took focus, by a click, a cell click, the arrow keys (also between cells in
		 * cell-navigation mode) or a programmatic focus. Called once per change: not again until another row takes focus (moving between one row's cells does not call it); not called for focus
		 * on a row's inner controls (checkbox, expander, editor).
		 */
		onfocusrow?: (row: T) => void;
		/**
		 * The pointer moved onto another row, or off the rows (`null`), e.g. to light up the record on a map beside the table. Called once per change,
		 * not for every pointer move; a detail row counts as its record, and a group header, the heading and the pager as no row. Not called for touch,
		 * which has no hover. For keyboard users, do the same from `onfocusrow`. To light up a row from outside, use `highlighted`.
		 */
		onrowhover?: (row: T | null) => void;
		/**
		 * Keys of rows to show as hovered, set by the app: the record under the pointer on a map or chart beside the table. Visual only (it does not select,
		 * scroll or announce; `scrollToRow` scrolls). A change updates only the rows whose state changed, but every rendered row checks it: make a table of thousands of rows
		 * `virtual` if this follows the pointer. Keys without a visible row are ignored.
		 */
		highlighted?: string[];
		/** Context menu for a row: right-click, the Menu key or Shift+F10. Return an empty list to keep the browser's menu. */
		rowMenu?: (row: T) => MenuEntry[];
		/**
		 * Makes rows draggable (pointer) and cuttable (Ctrl+X, then Ctrl+V on a target). Called with the rows being moved: the checked rows when
		 * the pressed row is one of them, else just that row. Return the payload they carry (`{ type, items, label }`), or null to veto.
		 * Drop it on a Tree node (`Tree.ondropexternal`) or on a row of any DataTable with `ondroprow`. For a "Move to..." alternative, offer an entry in `rowMenu`.
		 */
		dragRows?: (rows: T[]) => DragPayload | null;
		/** Veto dropping (or pasting) `payload` on `row`. This table's own dragged rows are never offered themselves. Default: every row accepts. */
		canDropOnRow?: (payload: DragPayload, row: T) => boolean;
		/** `payload` was dropped on (or pasted onto) `row`. Setting this makes the rows drop targets; the table never moves data itself, so update yours here. */
		ondroprow?: (payload: DragPayload, row: T) => void;
		/**
		 * Custom editor for an editable cell (see `Column.editable`), replacing the default Input / NumberInput / Select.
		 * `value` is the cell's current value; call `set(v)` as the user types so Enter, Tab and click-outside save it, or
		 * `commit(v)` to save right away (`commit()` saves the last `set` value); `cancel()` discards. Escape always cancels.
		 * The first focusable element inside the snippet receives focus. Label it with `column.header`.
		 */
		editCell?: Snippet<[edit: { row: T; column: Column<T>; value: unknown; set: (value: unknown) => void; commit: (value?: unknown) => void; cancel: () => void }]>;
		/** An edit was saved. The table never changes `rows`: apply `value` to your data. Not called when the value is unchanged. */
		oncommit?: (row: T, key: Column<T>['key'], value: unknown) => void;
		/** BCP 47 locale for default number and date formatting (default: the runtime locale). */
		locale?: string;
		/** Replaces each column's label text (the sort indicator, resize handle, column menu and keyboard handling stay). Keep it inline text-level content so the header stays one line; use `Column.icon` for a plain glyph. */
		header?: Snippet<[column: Column<T>]>;
		/**
		 * App entries for a column's heading menu (Rename column, Delete column...), appended after the built-in sort, filter and hide
		 * entries, below a divider. Same entries as `Menu`. A column with entries gets the heading menu even without `filterable="menu"`:
		 * a menu button in the heading, right-click, Shift+F10 or the Menu key. Return an empty list for a column without app entries.
		 */
		headerMenu?: (column: Column<T>) => MenuEntry[];
		/** Rendered on its own line BELOW each column's label, for genuinely multi-line content such as null %, stats or a sparkline. This makes every header taller; for a single-line glyph use `Column.icon`. */
		headerExtra?: Snippet<[column: Column<T>]>;
		/** Extra entries in the toolbar's Copy / Export menu, e.g. SQL `VALUES`. */
		exporters?: { label: string; serialize: ExportSerializer<T> }[];
		/**
		 * CSV and TSV (copy, download, `exportRows`, `copyRows`) prefix text that a spreadsheet would run as a formula (it starts with
		 * `=`, `+`, `-`, `@`, TAB or CR, or one of the first four after leading spaces) with `'`; numbers, formatted ones too, stay numbers.
		 * In CSV each piece after a `;` is guarded as well and fields holding `;` are quoted (Excel in German, French or Dutch splits
		 * fields at `;`). Default true.
		 * Set false only for exports read by programs that are not spreadsheets. JSON and custom `exporters` are never changed
		 * (an exporter can call `guardFormula` itself).
		 */
		formulaGuard?: boolean;
		/**
		 * Called after a successful copy or download from the Copy / Export menu (custom `exporters` included, `source: 'menu'`) and
		 * after a Control+C (Cmd+C) copy of rows (`source: 'keyboard'`), e.g. to keep an audit record. Not called when the clipboard
		 * refused, nor for a `copyRows` or `exportRows` call from the app, which knows about those itself.
		 */
		onexport?: (e: DataTableExportEvent) => void;

		/** Show a filter row; columns opt in with `filter`. */
		/**
		 * Column filtering UI (columns opt in with `filter`): `'row'` (or `true`) adds a filter row under the header;
		 * `'menu'` has no row — filters live in each column heading's menu (funnel button, right-click, or Shift+F10);
		 * `'both'` offers both. `false` turns filtering off.
		 */
		filterable?: boolean | 'row' | 'menu' | 'both';
		/** Active filters by column key: text → string, select → string[], number → { min, max }. */
		filters?: ColumnFilters;
		/**
		 * Quick search across the rows. Bindable. Keeps the rows where any visible column's display text (what `displayValue` returns, also for a
		 * column with a `cell` snippet) contains it, ignoring case and accents. Combines with the column filters and the sort, and returns to the
		 * first page. In a tree, the parents of matching rows stay. With `remote` the table only reports it.
		 */
		search?: string;
		/** Shows a search field in the bar that edits `search` (debounced like the typed filters, at once on Enter or clear). */
		searchable?: boolean;
		sort?: SortState;
		/** Your data source filters and sorts: the table only reports `filters`/`sort` (bind them) and shows `rows` as-is. */
		remote?: boolean;
		/**
		 * With `remote`: called with the whole query (`filters`, `sort`, `search`, `page`, `pageSize`) once on mount and again whenever any part
		 * of it changes (typed filters and the search after their debounce): fetch that page, then set `rows` and `total`. A filter, sort or
		 * search change made in the table returns to page 1 in the same call, so one change makes one request (see `page`). Not called without `remote`.
		 */
		onquery?: (query: DataTableQuery) => void;
		/** ms to debounce typed filters (default 120 client, 300 remote). */
		filterDelay?: number;
		/** Text of a table without rows. Wins over `labels.empty`. */
		empty?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<DataTableLabels>;
		/** The `labels` of the pager under the rows (`pagination`). */
		paginationLabels?: Partial<PaginationLabels>;
	} & Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'oncancel'> = $props();

	const L = useLabels('DataTable', DEFAULTS, () => labels);

	// ---------- columns / widths
	const w = (c: Column<T>) => widths[c.key] ?? c.width ?? 160;
	/** The app passed `hiddenColumns` at mount: it wins over the stored visibility (as a seeded width does). */
	const seededHidden = untrack(() => hiddenColumns !== undefined);
	/** Explicit visibility choices by key (true = hidden, false = shown): the user's (menu, Hide column, restored) or the app's (`hiddenColumns`). A column with no choice follows `Column.hidden` the first time it appears. */
	const choice = new Map<string, boolean>();
	const seen = new Set<string>();
	/** The `hiddenColumns` this component last wrote or saw; a different value is an app write. */
	let known: string[] = [];
	if (seededHidden) {
		known = [...untrack(() => hiddenColumns!)];
		for (const c of untrack(() => columns)) choice.set(c.key, known.includes(c.key));
	} else hiddenColumns = [];
	const hidden = $derived(hiddenColumns ?? []);
	let menuOpen = $state(false);
	const isPinned = (c: Column<T>) => c.pinned === 'start' || c.pinned === 'end';
	/** Display order (#436): the start-pinned columns, then the others, then the end-pinned ones, each group in declaration order. */
	const arrange = (list: Column<T>[]) => (list.some(isPinned) ? [...list.filter((c) => c.pinned === 'start'), ...list.filter((c) => !isPinned(c)), ...list.filter((c) => c.pinned === 'end')] : list);
	/** The visible columns in declaration order; never empty while there are columns (the last visible one cannot be hidden). */
	const shownCols = $derived.by(() => {
		const shown = columns.filter((c) => !hidden.includes(c.key));
		return shown.length || !columns.length ? shown : [columns[0]];
	});
	/** The visible columns in display order (see `arrange`): what the header, the rows, the keyboard, copy and export follow. */
	const cols = $derived(arrange(shownCols));
	// ---------- stacked rows (#449): the layout is the container query in `stackSheet`; `stacked` (measured) only adjusts behaviour
	const below = $derived(virtual ? undefined : stackWidth(stackBelow));
	/**
	 * Whether the container query matches, read from CSS itself: inside the query a probe element (`.stackprobe`) is 1px wide instead of 0,
	 * and a ResizeObserver on it reports the change. So `stacked` never disagrees with the layout (padding, rounding, zoom), and a table
	 * without `stackBelow` has no probe and no observer.
	 */
	let probeOn = $state(false);
	const watchProbe = (el: HTMLElement) => {
		const read = () => (probeOn = el.getBoundingClientRect().width > 0);
		read();
		const ro = new ResizeObserver(read);
		ro.observe(el);
		return () => { ro.disconnect(); probeOn = false; };
	};
	/** The rows are stacked now (the same width test as the container query; false until measured, e.g. on the server). */
	const stacked = $derived(below !== undefined && probeOn);
	/** Explicit table roles (and `headers`), so the semantics survive the stacked layout's `display` changes. Rendered whenever the table can stack. */
	const aria = $derived(below !== undefined);
	/** Each visible column's role in the block, by key. */
	const roleOf = $derived(Object.fromEntries(stackRoles(cols).map((r, i) => [cols[i].key, r])) as Record<string, StackRole>);
	const sortables = $derived(cols.filter((c) => c.sortable));
	const sortChoices = $derived.by(() => {
		const list = [{ value: '', label: L.unsorted }, ...sortables.flatMap((c) => [{ value: `${c.key}:1`, label: L.sortOption(c.header, false) }, { value: `${c.key}:-1`, label: L.sortOption(c.header, true) }])];
		// a sort the control does not list (a hidden or non-sortable column, a key the app set): shown as its own choice, never an unknown value
		const cur = sort ? `${sort.key}:${sort.dir}` : '';
		if (cur && !list.some((o) => o.value === cur)) {
			const col = columns.find((c) => c.key === sort!.key);
			list.push({ value: cur, label: col ? L.sortOption(col.header, sort!.dir === -1) : L.customSort });
		}
		return list;
	});
	function sortFrom(v: string) {
		own = true;
		const at = v.lastIndexOf(':');
		sort = at < 0 ? null : { key: v.slice(0, at), dir: v.slice(at + 1) === '-1' ? -1 : 1 };
	}
	$effect(() => {
		if (!DEV || stackBelow === undefined) return;
		if (virtual) console.warn('[truss] <DataTable virtual stackBelow>: a virtual table never stacks (its rows must all be one height), so stackBelow is ignored.');
		else if (filterable) console.warn('[truss] <DataTable filterable stackBelow>: the filter row and the heading menus are hidden while the rows are stacked (the filters keep applying). Offer searchable, or filters in your own toolbar.');
	});
	/** The first visible column in declaration order: it carries the tree indentation and the twisties, spans a function `groupBy`, and names a row in announcements. */
	const firstKey = $derived(shownCols[0]?.key);
	let avail = $state(0);
	// clientWidth includes the scroller's side padding (a theme's --tr-table-inset), which the columns cannot use. Re-read it when the
	// width changes, and when only the content box does: a theme switched at runtime changes the padding but not clientWidth (#293)
	let padX = $state(0);
	let box = $state<DOMRectReadOnly>();
	$effect(() => {
		void avail;
		void box;
		if (!wrap) return; // bind:this clears it while the table is torn down
		const pad = getComputedStyle(wrap);
		padX = parseFloat(pad.paddingLeft) + parseFloat(pad.paddingRight);
	});
	/** Rendered widths: `w` plus, with `width="fill"`, the share of the leftover space (see the `width` prop). */
	const eff = $derived.by(() => {
		const out: Record<string, number> = {};
		for (const c of cols) out[c.key] = w(c);
		if (width !== 'fill' || !avail || !cols.length) return out;
		let left = avail - padX - (selectable ? 40 : 0) - cols.reduce((a, c) => a + out[c.key], 0);
		if (left <= 0) return out;
		const free = cols.filter((c) => widths[c.key] === undefined && (!isPinned(c) || (c.flex ?? 0) > 0)); // a pinned column keeps its width unless it has flex
		const flexy = free.filter((c) => (c.flex ?? 0) > 0);
		let pool = flexy.length ? flexy : free;
		const weight = (c: Column<T>) => (flexy.length ? c.flex! : out[c.key]);
		if (!pool.length) pool = [cols.findLast((c) => !isPinned(c)) ?? cols[cols.length - 1]];
		while (left >= 1 && pool.length) {
			const sum = pool.reduce((a, c) => a + weight(c), 0);
			const next: Column<T>[] = [];
			let given = 0;
			for (const c of pool) {
				const want = Math.floor((left * weight(c)) / sum);
				const room = (c.maxWidth ?? Infinity) - out[c.key];
				const add = Math.min(want, room);
				out[c.key] += add; given += add;
				if (add < room) next.push(c);
			}
			if (given === 0) { // rounding remainder goes to the last column that can still grow
				const c = next[next.length - 1];
				if (c) out[c.key] += Math.min(left, (c.maxWidth ?? Infinity) - out[c.key]);
				break;
			}
			left -= given; pool = next;
		}
		return out;
	});
	const ew = (c: Column<T>) => eff[c.key] ?? w(c);
	const colWidths = $derived([...(selectable ? [40] : []), ...cols.map((c) => ew(c))]);
	const tableW = $derived(cols.reduce((a, c) => a + ew(c), selectable ? 40 : 0));
	// ---------- pinned columns (#436): position: sticky cells, offset by the widths of the pinned columns before them on their side
	/**
	 * Which groups stick. Pinned columns that would take most of a narrow scroller would hide every other column, so: the end group sticks
	 * only while both groups (and the checkbox column) take at most 60% of the scroller's inner width, the start group only while it alone
	 * does. The columns keep their display order either way. Unmeasured (server render), both stick.
	 */
	const PIN_SHARE = 0.6;
	const startW = $derived(cols.some((c) => c.pinned === 'start') ? cols.reduce((a, c) => a + (c.pinned === 'start' ? ew(c) : 0), selectable ? 40 : 0) : 0);
	const endW = $derived(cols.reduce((a, c) => a + (c.pinned === 'end' ? ew(c) : 0), 0));
	const room = $derived(avail ? (avail - padX) * PIN_SHARE : Infinity);
	const stickStart = $derived(startW > 0 && startW <= room && !stacked);
	const stickEnd = $derived(endW > 0 && startW + endW <= room && !stacked);
	/** The side a column sticks to now (its `pinned`, unless that group does not stick at this width). */
	const sideOf = (c: Column<T>) => (c.pinned === 'start' ? (stickStart ? 'start' : undefined) : c.pinned === 'end' && stickEnd ? 'end' : undefined);
	const pinStart = $derived(stickStart);
	const pinned = $derived(stickStart || stickEnd);
	/** The sticky offset in px of each sticking column: the start side counts from the checkbox column (which sticks first), the end side from the end. */
	const pinOff = $derived.by(() => {
		const out: Record<string, number> = {};
		let s = selectable ? 40 : 0, e = 0;
		if (stickStart) for (const c of cols) if (c.pinned === 'start') { out[c.key] = s; s += ew(c); }
		if (stickEnd) for (const c of [...cols].reverse()) if (c.pinned === 'end') { out[c.key] = e; e += ew(c); }
		return out;
	});
	/** The columns at the inner edge of each sticking group (the last start-pinned, the first end-pinned): they cast the shadow. Strings, so a cell re-reads them only when they change. */
	const edgeStart = $derived(stickStart ? cols.findLast((c) => c.pinned === 'start')?.key : undefined);
	const edgeEnd = $derived(stickEnd ? cols.find((c) => c.pinned === 'end')?.key : undefined);
	const edgeOf = (c: Column<T>) => (c.key === edgeStart ? 'start' : c.key === edgeEnd ? 'end' : undefined);
	/** Sets a sticking cell's offset (`--pin`) through the CSSOM (CSP-safe); nothing (no attachment at all) for the other cells. */
	const pinAt = (c: Column<T>) => (sideOf(c) ? cssvars(() => ({ '--pin': `${pinOff[c.key] ?? 0}px` })) : undefined);
	/** Rows are scrolled under the start (end) group, so its edge shadow shows. Read from the scroll position; nothing is written to the layout. */
	let underStart = $state(false), underEnd = $state(false);
	function readX(el: HTMLElement) {
		if (!pinned) { underStart = underEnd = false; return; }
		const x = Math.abs(el.scrollLeft); // negative in a right-to-left scroller
		underStart = x >= 1;
		underEnd = el.scrollWidth - el.clientWidth - x >= 1;
	}
	// the columns or the scroller changed width, or columns were pinned or unpinned: the end group may now cover rows, or no longer
	$effect(() => {
		void tableW; void avail; void pinned;
		untrack(() => tick().then(() => wrap && readX(wrap)));
	});
	/**
	 * A cell the keyboard focused (or an editor it opened) under a sticking column: scroll the rows so it shows between the groups of its
	 * row. Sticking cells, a table without them, and a gap too narrow for anything are left alone.
	 */
	function unpin(td: HTMLElement | null | undefined) {
		if (!pinned || !wrap || !td || td.dataset.pin) return;
		const rtl = getComputedStyle(wrap).direction === 'rtl';
		const r = td.getBoundingClientRect();
		let lo = wrap.getBoundingClientRect().left + wrap.clientLeft, hi = lo + wrap.clientWidth, before = true;
		for (const p of td.parentElement!.children) {
			if (p === td) { before = false; continue; }
			if (!(p as HTMLElement).dataset.pin) continue;
			const pr = p.getBoundingClientRect();
			// the start group is on the left of a left-to-right table, on the right of a right-to-left one
			if (before !== rtl) lo = Math.max(lo, pr.right);
			else hi = Math.min(hi, pr.left);
		}
		hi = Math.max(hi, lo); // never inverted, even if the groups met
		const dx = r.left < lo ? r.left - lo : r.right > hi ? Math.min(r.right - hi, r.left - lo) : 0;
		if (dx) wrap.scrollLeft += dx;
	}
	function toggleCol(key: string) {
		const was = hidden.includes(key);
		choice.set(key, !was);
		known = was ? hidden.filter((k) => k !== key) : [...hidden, key];
		hiddenColumns = known;
	}
	// Visibility: apply app writes as explicit choices, then give each column its default (`Column.hidden`) the first time it appears.
	$effect(() => {
		const cur = hiddenColumns ?? [];
		const cs = columns;
		untrack(() => {
			if (persist) restore(persist);
			if (cur.length !== known.length || cur.some((k, i) => k !== known[i])) {
				for (const k of cur) if (!known.includes(k)) choice.set(k, true);
				for (const k of known) if (!cur.includes(k)) choice.set(k, false);
				known = [...cur];
			}
			const next = [...known];
			for (const c of cs) {
				if (seen.has(c.key)) continue;
				seen.add(c.key);
				if ((choice.get(c.key) ?? !!c.hidden) && !next.includes(c.key)) next.push(c.key);
			}
			if (next.length !== known.length) hiddenColumns = known = next;
		});
	});
	const alignOf = (c: Column<T>) => c.align ?? (c.type === 'number' || c.type === 'date' || c.type === 'datetime' || (!c.type && (c.dataType === 'number' || c.dataType === 'datetime')) ? 'end' : 'start');
	/** The header glyph: `Column.icon`, else the glyph of `Column.dataType` (labelled with the kind). */
	const hicon = (c: Column<T>) => c.icon ?? (c.dataType ? kindIcons[c.dataType] : undefined);
	const hlabel = (c: Column<T>) => c.iconLabel ?? (c.icon ? undefined : c.dataType);
	const ncols = $derived(cols.length + (selectable ? 1 : 0));
	const rowFilters = $derived(filterable === true || filterable === 'row' || filterable === 'both');
	const menuFilters = $derived(filterable === 'menu' || filterable === 'both');

	// ---------- filtering
	const isActive = (v: unknown) =>
		v != null && v !== '' && !(Array.isArray(v) && !v.length) && !(typeof v === 'object' && !Array.isArray(v) && (v as { min?: number; max?: number }).min == null && (v as { max?: number }).max == null);
	const activeFilters = $derived(Object.entries(filters).filter(([, v]) => isActive(v)));
	const activeCount = $derived(activeFilters.length);
	/** Case- and accent-insensitive form of a text, for the quick search. */
	const fold = (v: string) => v.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
	const query = $derived(fold(search.trim()));
	const clientFilter = $derived(!remote && (activeCount > 0 || query !== ''));

	function matches(row: T): boolean {
		if (query && !cols.some((c) => fold(displayValue(row, c, locale)).includes(query))) return false;
		for (const [key, v] of activeFilters) {
			const kind = columns.find((c) => c.key === key)?.filter;
			const raw = row[key];
			if (kind === 'select') { if (!(v as string[]).includes(String(raw ?? ''))) return false; }
			else if (kind === 'number') {
				const n = Number(raw), { min, max } = v as { min?: number; max?: number };
				if (Number.isNaN(n) || (min != null && n < min) || (max != null && n > max)) return false;
			} else if (!String(raw ?? '').toLowerCase().includes(String(v).toLowerCase())) return false;
		}
		return true;
	}
	/** With filters on, keep matching rows plus the ancestors of matching descendants. */
	const kept = $derived.by(() => {
		if (!clientFilter) return null;
		const kids = new Map<string, T[]>();
		const prune = (list: T[]): T[] => {
			const out: T[] = [];
			for (const row of list) {
				const k = prune(getChildren?.(row) ?? []);
				if (k.length) kids.set(rowKey(row), k);
				if (matches(row) || k.length) out.push(row);
			}
			return out;
		};
		return { roots: prune(rows), kids };
	});

	const distinct = $derived.by(() => {
		const out: Record<string, string[]> = {};
		const sel = columns.filter((c) => c.filter === 'select' && !c.filterOptions);
		if (!sel.length) return out;
		const sets = Object.fromEntries(sel.map((c) => [c.key, new Set<string>()]));
		const walk = (list: T[]) => list.forEach((r) => { for (const c of sel) sets[c.key].add(String(r[c.key] ?? '')); const k = getChildren?.(r); if (k) walk(k); });
		walk(rows);
		for (const c of sel) out[c.key] = [...sets[c.key]].sort();
		return out;
	});
	const optionsFor = (c: Column<T>) => c.filterOptions ?? distinct[c.key] ?? [];

	/** A filter, sort or search change was made in the table itself (not through a binding): server-paged, only those return to page 1. */
	let own = false;
	const setFilter = (key: string, v: ColumnFilters[string]) => { own = true; filters = { ...filters, [key]: v }; };
	const clearFilters = () => { own = true; filters = {}; drafts = {}; };

	// typed filters keep a local draft and commit after a short debounce
	let drafts = $state<Record<string, string>>({});
	const timers: Record<string, ReturnType<typeof setTimeout>> = {};
	const delay = $derived(filterDelay ?? (remote ? 300 : 120));
	function typed(key: string, value: string, commit: () => void) {
		drafts[key] = value;
		clearTimeout(timers[key]);
		timers[key] = setTimeout(commit, delay);
	}
	$effect(() => () => Object.values(timers).forEach(clearTimeout));
	// the search field keeps its own draft, committed after the same debounce (at once on Enter or clear)
	let searchDraft = $state('');
	$effect(() => {
		const q = search;
		untrack(() => (searchDraft = q));
	});
	const setSearch = (v: string) => { if (v !== search) { own = true; search = v; } };
	const commitSearch = (v: string) => { clearTimeout(timers['\0search']); setSearch(v); };
	function typedSearch(v: string) {
		searchDraft = v;
		clearTimeout(timers['\0search']);
		timers['\0search'] = setTimeout(() => setSearch(v), delay);
	}
	$effect(() => {
		// keep drafts in step when filters change from outside (e.g. cleared)
		const f = filters;
		untrack(() => {
			const next: Record<string, string> = {};
			for (const c of columns) {
				const v = f[c.key];
				if (c.filter === 'text' || (c.filter === undefined && typeof v === 'string')) next[c.key] = typeof v === 'string' ? v : '';
				if (c.filter === 'number') {
					const r = (v ?? {}) as { min?: number; max?: number };
					next[`${c.key}:min`] = r.min != null ? String(r.min) : '';
					next[`${c.key}:max`] = r.max != null ? String(r.max) : '';
				}
			}
			drafts = next;
		});
	});
	function commitNumber(key: string) {
		const mn = (drafts[`${key}:min`] ?? '').trim(), mx = (drafts[`${key}:max`] ?? '').trim();
		const min = mn === '' || Number.isNaN(Number(mn)) ? undefined : Number(mn);
		const max = mx === '' || Number.isNaN(Number(mx)) ? undefined : Number(mx);
		setFilter(key, min == null && max == null ? undefined : { min, max });
	}

	// select-filter popover lives at the root so it can escape the scroll container
	let filterMenu = $state<{ key: string; el: HTMLElement } | null>(null);
	let menuCol = $derived(columns.find((c) => c.key === filterMenu?.key));

	// column-heading menu: sort, filter, hide — opened from a funnel button, right-click, or Shift+F10 / the Menu key
	let headMenu = $state<{ key: string; el: HTMLElement; opener?: HTMLElement | null } | null>(null);
	const headCol = $derived(columns.find((c) => c.key === headMenu?.key));
	let headMenuEl = $state<HTMLDivElement>();
	const appEntries = (c: Column<T>) => headerMenu?.(c) ?? [];
	const headItems = $derived(headCol ? appEntries(headCol) : []);
	const hasHeadMenu = (c: Column<T>) => (menuFilters && (!!c.filter || !!c.sortable)) || appEntries(c).length > 0;
	function closeHeadMenu(refocus: boolean) {
		const o = headMenu?.opener;
		headMenu = null;
		if (refocus) o?.focus();
	}
	function openHeadMenu(c: Column<T>, th: HTMLElement, opener?: HTMLElement) {
		filterMenu = null;
		headMenu = { key: c.key, el: th, opener: opener ?? th.querySelector<HTMLElement>('button.hf, button.head') };
	}
	function onHeadContext(e: MouseEvent, c: Column<T>) {
		if (!hasHeadMenu(c)) return; // keep the browser's own menu where we have nothing to offer
		e.preventDefault();
		openHeadMenu(c, e.currentTarget as HTMLElement);
	}
	function onHeadKey(e: KeyboardEvent, c: Column<T>) {
		if (!hasHeadMenu(c)) return;
		if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) { e.preventDefault(); openHeadMenu(c, e.currentTarget as HTMLElement, e.target as HTMLElement); }
	}
	const setSort = (c: Column<T>, dir: 1 | -1 | null) => { own = true; sort = dir ? { key: c.key, dir } : null; };
	$effect(() => { if (headMenu && headMenuEl) tick().then(() => headMenuEl?.querySelector<HTMLElement>('input, button:not(:disabled)')?.focus()); });
	function togglePick(key: string, opt: string) {
		const cur = (filters[key] as string[] | undefined) ?? [];
		const next = cur.includes(opt) ? cur.filter((x) => x !== opt) : [...cur, opt];
		setFilter(key, next.length ? next : undefined);
	}
	const selLabel = (key: string) => {
		const v = (filters[key] as string[] | undefined) ?? [];
		return v.length === 0 ? L.all : v.length === 1 ? v[0] : L.valuesSelected(v.length);
	};

	// ---------- sorting + flattening
	const expanded = new SvelteSet<string>();

	function sorted(list: T[]): T[] {
		if (!sort || remote) return list;
		const { key, dir } = sort;
		return [...list].sort((a, b) => (a[key] > b[key] ? dir : a[key] < b[key] ? -dir : 0));
	}
	type Flat = { key: string; kind: 'row' | 'group' | 'detail'; row: T; depth: number; expandable: boolean; detailable?: boolean; gk?: string; groupRows?: T[] };
	const groupKeyOf = (row: T) => (typeof groupBy === 'function' ? groupBy(row) : String(row[groupBy as keyof T] ?? ''));
	const grouped = $derived(!!groupBy && groupMode === 'header');
	/** Rows that open and close (tree rows, group headers, toggled detail rows) make the table a treegrid: ARIA allows `aria-expanded` and `aria-level` on a row only there (#397). */
	const treegrid = $derived(!!getChildren || grouped || (!!detail && detailMode === 'expand'));
	const spanKey = $derived(!groupBy || groupMode !== 'span' ? undefined : typeof groupBy === 'function' ? firstKey : String(groupBy));
	const collapsedGroups = new SvelteSet<string>();
	const openDetail = new SvelteSet<string>();
	/** The records in display order (grouped, tree-expanded); group collapse is not applied, so export and drag still see every row. */
	const flatRows = $derived.by(() => {
		const out: Flat[] = [];
		const kidsOf = (row: T) => (kept ? kept.kids.get(rowKey(row)) : getChildren?.(row));
		const detailable = !!detail && detailMode === 'expand';
		let top = sorted(kept ? kept.roots : rows);
		const gkOf = new Map<T, string>();
		if (groupBy) {
			const buckets = new Map<string, T[]>();
			for (const row of top) { const g = groupKeyOf(row); gkOf.set(row, g); (buckets.get(g) ?? buckets.set(g, []).get(g)!).push(row); }
			top = [...buckets.values()].flat();
		}
		const walk = (list: T[], depth: number, gk?: string) => {
			for (const row of depth ? sorted(list) : list) {
				const kids = kidsOf(row);
				const expandable = !!kids?.length;
				const g = depth ? gk : gkOf.get(row);
				out.push({ key: rowKey(row), kind: 'row', row, depth, expandable, detailable, gk: g });
				if (expandable && (expanded.has(rowKey(row)) || !!kept)) walk(kids!, depth + 1, g);
			}
		};
		walk(top, 0);
		return out;
	});
	/** What the grid renders: the records plus group headers and detail rows. */
	const flat = $derived.by(() => {
		if (!grouped && !detail) return flatRows;
		const members = new Map<string, T[]>();
		if (grouped) for (const f of flatRows) if (!f.depth) (members.get(f.gk!) ?? members.set(f.gk!, []).get(f.gk!)!).push(f.row);
		const out: Flat[] = [];
		let prev: string | undefined;
		for (const f of flatRows) {
			if (grouped && !f.depth && f.gk !== prev) { prev = f.gk; out.push({ key: `\0g:${f.gk}`, kind: 'group', row: f.row, depth: 0, expandable: false, gk: f.gk, groupRows: members.get(f.gk!) }); }
			if (grouped && collapsedGroups.has(f.gk!)) continue;
			out.push(f);
			if (detail && (detailMode === 'always' || openDetail.has(f.key))) out.push({ key: `${f.key}\0d`, kind: 'detail', row: f.row, depth: f.depth, expandable: false, gk: f.gk });
		}
		return out;
	});

	/** `remote` with a server `total` (#414): `rows` is the current page and the pager counts from `total`. */
	const serverPaged = $derived(remote && total !== undefined);
	/** Rows in all: the server's, else the records in the grid. */
	const count = $derived(serverPaged ? total! : flatRows.length);
	const pages = $derived(Math.max(1, Math.ceil((serverPaged ? total! : flat.length) / pageSize)));
	/**
	 * Whether the server has answered since mount (#414). Until it has, `total` is only a placeholder (often 0), so a page restored from
	 * the URL would be pulled back to 1 before the first `onquery` even ran. Rows and a positive `total` already there at mount (data from a
	 * `load` function) count as an answer. Otherwise the first answer is the first change of `total`, or of `rows` to a non-empty list, after
	 * mount, or `stale` / `loading` going back to false after being set; an `onquery` that clears `rows` before it fetches is not an
	 * answer, and an app whose `onquery` answers with the very same total and no rows keeps its page until the next answer.
	 */
	let answered = $state(untrack(() => rows.length > 0 && (total ?? 0) > 0));
	let renders = 0, busy = false, lastTotal = untrack(() => total);
	$effect(() => {
		const r = rows, t = total;
		if (renders++ && (t !== lastTotal || r.length > 0)) answered = true;
		lastTotal = t;
	});
	$effect(() => { if (stale || loading) busy = true; else if (busy) answered = true; });
	/**
	 * A server page is on its way, or the first one has not come back yet (with `onquery`): `page` is not pulled back within the page
	 * count meanwhile, by the table or by its pager.
	 */
	const awaiting = $derived(serverPaged && (stale || loading || (!answered && !!onquery)));
	const list = $derived(pagination && !serverPaged ? flat.slice((page - 1) * pageSize, page * pageSize) : flat);
	/**
	 * `page` as of the last update. The table's own writes (clamping, the pager, returning to page 1) keep it in step at once; a write from
	 * outside shows as a `page` that differs from it until the effect below catches up, which is how a filter change tells an app restoring
	 * a whole state (filters and page together) from a filter change on its own.
	 */
	let settledPage = untrack(() => page);
	const setPage = (p: number) => { page = settledPage = p; };
	$effect(() => { if (page > pages && !awaiting) setPage(pages); });

	// ---------- virtual window
	let wrap = $state<HTMLDivElement>();
	let viewH = $state(0);
	let headH = $state(28);
	let headRowH = $state(28);
	let scrollTop = $state(0);
	// row height: explicit `rowHeight`, else whatever the --tr-row-h density token resolves to (measured via a hidden probe)
	let probe = $state<HTMLElement>();
	let probeH = $state(32);
	$effect(() => {
		if (!probe) return;
		const read = () => { const h = probe!.getBoundingClientRect().height; if (h > 0) probeH = h; };
		read();
		const ro = new ResizeObserver(read);
		ro.observe(probe);
		return () => ro.disconnect();
	});
	const rowH = $derived(rowHeight ?? probeH);
	const start = $derived(virtual ? Math.max(0, Math.floor(scrollTop / rowH) - overscan) : 0);
	const end = $derived(Math.min(list.length, Math.ceil((scrollTop + viewH) / rowH) + overscan));
	const shown = $derived(virtual ? list.slice(start, end) : list);

	// ---------- infinite loading
	let calledAt = -1;
	function maybeLoad(el: HTMLElement) {
		if (!onloadmore || !hasMore || loading || pagination) return;
		if (el.scrollHeight - el.scrollTop - el.clientHeight > loadThreshold * rowH) return;
		if (calledAt === rows.length) return;
		calledAt = rows.length;
		onloadmore();
	}
	function onScroll(e: Event) {
		const el = e.currentTarget as HTMLElement;
		scrollTop = el.scrollTop;
		if (pinned) readX(el);
		maybeLoad(el);
	}
	// Fill the viewport when the first batch is shorter than the container
	$effect(() => {
		rows.length; hasMore; viewH; flat.length;
		untrack(() => { if (wrap) tick().then(() => wrap && maybeLoad(wrap)); });
	});
	// Filter/sort/search changes restart from the top. Not on mount, so a bound `page` keeps its value. Server-paged, only a change made in
	// the table's own UI does (`own`): what the app sets through the bindings leaves `page` as the app set it, so restoring filter A and page 3
	// while already on page 3 keeps page 3. Otherwise (local data) not when `page` changed in the same update, which is the app restoring a
	// whole state at once: a filter, sort or search change on its own (the user's, or the app's) returns to page 1.
	let mounted = false;
	$effect(() => {
		filters; sort; void search;
		if (!mounted) { mounted = true; return; }
		untrack(() => {
			edit = null; calledAt = -1;
			if (serverPaged ? own : page === settledPage) setPage(1);
			own = false;
			if (wrap) { wrap.scrollTop = 0; scrollTop = 0; }
		});
	});
	$effect(() => { settledPage = page; }); // declared after the reset, so the reset still sees the previous value
	// remote: report the whole query. Declared after the reset above, so a filter change and its return to page 1 make one call.
	$effect(() => {
		if (!remote || !onquery) return;
		const q: DataTableQuery = { filters: $state.snapshot(filters) as ColumnFilters, sort: $state.snapshot(sort) as SortState, search, page, pageSize };
		untrack(() => onquery(q));
	});

	// ---------- selection
	const scopeIds = $derived(list.filter((f) => f.kind === 'row').map((f) => f.key));
	const allOn = $derived(scopeIds.length > 0 && scopeIds.every((id) => checked.includes(id)));
	const someOn = $derived(scopeIds.some((id) => checked.includes(id)));
	function toggleAll(on: boolean) {
		checked = on ? [...new Set([...checked, ...scopeIds])] : checked.filter((id) => !scopeIds.includes(id));
	}
	const toggleRow = (id: string) => (checked = checked.includes(id) ? checked.filter((x) => x !== id) : [...checked, id]);

	function toggleSort(c: Column<T>) {
		own = true;
		sort = sort?.key !== c.key ? { key: c.key, dir: 1 } : sort.dir === 1 ? { key: c.key, dir: -1 } : null;
	}
	const flip = (set: SvelteSet<string>, id: string) => (set.has(id) ? set.delete(id) : set.add(id));
	const toggleExpand = (id: string) => flip(expanded, id);
	const toggleDetail = (id: string) => flip(openDetail, id);
	const toggleGroup = (gk: string) => flip(collapsedGroups, gk);

	// ---------- persisted widths and visibility: restore once per key (a seeded `widths` / `hiddenColumns` wins), then write every change.
	// Stored as { widths, shown, hidden }: the columns the user explicitly showed or hid. Older versions stored the widths object itself
	// (no visibility choices) or { widths, hidden } (each listed key is a user-hidden column); both are still restored.
	let restored: string | undefined;
	const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
	function restore(key: string) {
		if (restored === key) return;
		restored = key;
		try {
			const saved: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
			const v2 = isObj(saved) && isObj(saved.widths);
			const sw = v2 ? saved.widths : saved;
			if (isObj(sw)) {
				for (const c of columns) {
					const v = Object.hasOwn(sw, c.key) ? sw[c.key] : undefined;
					if (widths[c.key] === undefined && typeof v === 'number' && Number.isFinite(v) && v > 0) widths[c.key] = clampWidth(c, v);
				}
			}
			if (v2 && !seededHidden) {
				for (const [list, val] of [['shown', false], ['hidden', true]] as const) {
					const l = saved[list];
					if (Array.isArray(l)) for (const k of l) if (typeof k === 'string' && !choice.has(k)) choice.set(k, val);
				}
			}
		} catch { /* unreadable: nothing is restored */ }
	}
	$effect(() => {
		const key = persist;
		restored = key ? restored : undefined;
		void hiddenColumns; // a visibility change re-runs this
		if (!key) return;
		try {
			restore(key);
			const out: Record<string, number> = {};
			for (const c of columns) if (widths[c.key] !== undefined) out[c.key] = widths[c.key];
			const dflt = new Map(columns.map((c) => [c.key, !!c.hidden]));
			const shown = [...choice].filter(([, v]) => !v).map(([k]) => k);
			const hid = [...choice].filter(([, v]) => v).map(([k]) => k);
			// nothing differs from the defaults yet (no width, no choice against `Column.hidden`, nothing stored): leave storage alone
			if (Object.keys(out).length || [...choice].some(([k, v]) => v !== (dflt.get(k) ?? false)) || localStorage.getItem(key) !== null) localStorage.setItem(key, JSON.stringify({ widths: out, shown, hidden: hid }));
		} catch { /* storage unavailable: widths and visibility just aren't remembered */ }
	});

	// ---------- resize
	let resizing = $state(false);
	const clampWidth = (c: Column<T>, want: number) => Math.min(c.maxWidth ?? Infinity, Math.max(c.minWidth ?? 60, want));
	function setWidth(c: Column<T>, want: number) {
		const v = clampWidth(c, want);
		if (v === ew(c)) return;
		widths[c.key] = v;
		oncolumnresize?.(c.key, v);
	}
	function startResize(e: PointerEvent, c: Column<T>) {
		const w0 = ew(c);
		stopResize?.();
		stopResize = startDrag(e, { move: (_, dx) => setWidth(c, w0 + dx), end: () => ((stopResize = undefined), (resizing = false)), cursor: 'col-resize' });
		resizing = !!stopResize; // user-select: none on the table for the length of the drag
	}
	let stopResize: (() => void) | undefined;
	$effect(() => () => stopResize?.());
	function resizeKey(e: KeyboardEvent, c: Column<T>) {
		const d = e.key === 'ArrowRight' ? 12 : e.key === 'ArrowLeft' ? -12 : 0;
		if (d) { e.preventDefault(); setWidth(c, ew(c) + d); }
	}

	// ---------- keyboard (index based so it works across the virtual window)
	async function reveal(i: number) {
		if (virtual && wrap && (i < start + 1 || i >= end - 1)) {
			scrollTop = wrap.scrollTop = Math.max(0, i * rowH - viewH / 2 + headH);
			await tick();
		}
	}
	/** Focus row `i`, or (with `ci`) that row's cell in column `ci`. */
	async function focusIndex(i: number, ci = -1) {
		if (i < 0 || i >= list.length || !wrap) return;
		await reveal(i);
		const tr = wrap.querySelector<HTMLElement>(`tr[data-index="${i}"]`);
		const el = ci < 0 ? tr : tr?.querySelector<HTMLElement>(`td[data-ci="${ci}"]`);
		el?.focus();
		if (ci >= 0) unpin(el);
	}

	// ---------- scroll a row into view (an app-set `selected`, or `scrollToRow`)
	/** The `selected` the table itself set last (a click or key), so a change made by the app can be told apart. */
	let ownSel: string | undefined = untrack(() => selected);
	function select(id: string) {
		ownSel = id;
		selected = id;
	}
	$effect(() => {
		const s = selected;
		untrack(() => {
			if (s != null && s !== ownSel) void scrollToRow(s);
			ownSel = s;
		});
	});
	/** Keys of the tree ancestors of `key` (outermost first), or null when no row has that key. */
	function ancestorsOf(key: string): string[] | null {
		const walk = (list: T[], path: string[]): string[] | null => {
			for (const r of list) {
				const k = rowKey(r);
				if (k === key) return path;
				const found = walk(getChildren?.(r) ?? [], [...path, k]);
				if (found) return found;
			}
			return null;
		};
		return walk(rows, []);
	}
	/**
	 * Scroll the row with this key into view, without moving focus. It switches to the row's page when paged, scrolls a virtual list to it,
	 * and opens a collapsed group or the collapsed tree parents it is in. A row the filters hide is not shown. Reach it with `bind:this`.
	 * Resolves to whether the row was found. Setting `selected` from the app does this on its own.
	 */
	export async function scrollToRow(key: string): Promise<boolean> {
		if (!flatRows.some((f) => f.key === key)) {
			const up = getChildren ? ancestorsOf(key) : null;
			if (!up) return false;
			for (const k of up) expanded.add(k);
		}
		const gk = flatRows.find((f) => f.key === key)?.gk;
		if (grouped && gk !== undefined) collapsedGroups.delete(gk);
		let i = flat.findIndex((f) => f.kind === 'row' && f.key === key);
		if (i < 0) return false;
		if (pagination && !serverPaged) {
			setPage(Math.floor(i / pageSize) + 1);
			i -= (page - 1) * pageSize;
		}
		await tick();
		const el = wrap;
		if (!el) return false;
		let top = headH + i * rowH, h = rowH;
		if (!virtual) {
			const tr = el.querySelector<HTMLElement>(`tbody tr[data-index="${i}"]`)!;
			const r = tr.getBoundingClientRect();
			top = r.top - el.getBoundingClientRect().top - el.clientTop + el.scrollTop;
			h = r.height;
		}
		// the pager sits under the scroller (#421), so the whole viewport is free for rows
		const bottom = el.clientHeight;
		const next = top - headH < el.scrollTop ? top - headH : top + h > el.scrollTop + bottom ? top + h - bottom : el.scrollTop;
		if (next !== el.scrollTop) { el.scrollTop = next; scrollTop = el.scrollTop; }
		return true;
	}

	// ---------- inline editing
	// Cell mode: with editable columns, ArrowRight on a row moves focus into its cells (Left / Right / Up / Down move between
	// them, Left on the first cell or Escape returns to the row). Enter or F2 on an editable cell edits it; the table only reports
	// `oncommit` and never changes `rows`.
	const editing = $derived(cols.some((c) => c.editable));
	const editId = $props.id();
	const W = '> .tr-table-wrap > table';
	/** The stacked layout (#449), as a container query on the root: see `stackCss`. */
	const stackSheet = $derived(
		below === undefined
			? ''
			: stackCss({
					id: editId,
					below,
					table: W,
					cells: { title: ['[data-stack="title"]'], secondary: ['[data-stack="secondary"]'], action: ['[data-stack="action"]'], hidden: ['[data-stack="hidden"]'] },
					extra: [
						`S ${W} { width: 100% !important; min-width: 0 !important; }`,
						`S ${W} > colgroup, S ${W} > thead > tr.filters, S ${W} > thead :is(.hf, .grip) { display: none; }`,
						`S ${W} > thead { display: block; }`,
						`S ${W} > thead > tr:first-child { display: flex; align-items: center; height: auto; }`,
						// the header cells stay in the accessibility tree (the cells' \`headers\` point at them), out of sight; the select-all checkbox stays visible
						`S ${W} > thead > tr:first-child > th:not(.chk) { position: absolute; width: 1px; height: 1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; border: 0; }`,
						`S ${W} > thead > tr:first-child > th.chk { position: static; display: flex; align-items: center; flex: 1 1 auto; width: auto; height: auto; min-height: var(--tr-row-h-head, 28px); padding: 0 12px; }`,
						// a block paints its row state and its separator itself
						`S ${W} > tbody > tr { background: var(--rbg); border-bottom: 1px solid var(--tr-row-rule-color, var(--tr-outline-variant)); }`,
						`S ${W} > tbody > tr > td { background: transparent; overflow: visible; }`,
						`S ${W} > tbody > tr > td::before { content: none; }`,
						`S ${W} > tbody > tr[data-active='true'] { box-shadow: var(--tr-row-selected-edge, inset 3px 0 0 var(--tr-primary)); }`,
						// the edge is on the inline start: mirrored in a right-to-left table (a theme sets --tr-row-selected-edge-rtl beside its edge)
						`S ${W} > tbody > tr[data-active='true']:dir(rtl) { box-shadow: var(--tr-row-selected-edge-rtl, inset -3px 0 0 var(--tr-primary)); }`,
						`S > .stackprobe { width: 1px; }`,
						`S ${W} > tbody > tr > td.chk { order: -1; flex: none; width: auto; }`,
						`S ${W} > tbody > tr:is(.group, .detail, .more) > td { flex: 1 1 100%; }`,
						`S ${W} > tbody > tr.more > td { text-align: center; }`,
						`S ${W} > tbody > tr > td[data-stack] > .cell { min-width: 0; }`,
						`S ${W} > tbody > tr > td[data-stack='secondary'] > .cell { display: inline-flex; max-width: 100%; }`,
						`S ${W} > tbody > tr > td > .cell > .slbl { display: inline; }`,
						// span mode: every block shows its group value (only the first row of a group shows it in the table)
						`S ${W} > tbody > tr > td[data-gspan='rest'] > .cell > .tr-visually-hidden { position: static !important; width: auto; height: auto; overflow: hidden; clip: auto; clip-path: none; text-overflow: ellipsis; }`,
						`S > .stackbar { display: flex; }`
					].join('\n'),
					coarse: `S ${W} > tbody > tr > td .twisty { width: 44px; height: 44px; }`
				})
	);
	let edit = $state<{ id: string; ci: number; draft: unknown } | null>(null);
	let editNote = $state('');
	const isEditable = (row: T, c: Column<T>) => (typeof c.editable === 'function' ? c.editable(row) : !!c.editable);
	const choices = (c: Column<T>) => (c.options ?? c.filterOptions ?? []).map((o) => (typeof o === 'string' ? { value: o, label: o } : { value: o.value, label: o.label ?? String(o.value) }));
	const asSelect = (c: Column<T>) => !!(c.options ?? c.filterOptions);
	const setDraft = (v: unknown) => { if (edit) edit.draft = v; };

	/** `keyboard`: opened from the keyboard, so a cell under a sticking column is scrolled out (a double-click leaves the table where it is). */
	async function startEdit(i: number, ci: number, keyboard = true) {
		const f = list[i], c = cols[ci];
		if (!f || f.kind !== 'row' || !c || !isEditable(f.row, c)) return;
		const raw = f.row[c.key];
		edit = { id: rowKey(f.row), ci, draft: c.type === 'number' ? (raw == null || raw === '' ? null : Number(raw)) : asSelect(c) ? raw : raw == null ? '' : String(raw) };
		editNote = L.editing(c.header);
		await reveal(i);
		await tick();
		const ed = wrap?.querySelector<HTMLElement>('td[data-editing] input, td[data-editing] [role="combobox"], td[data-editing] select, td[data-editing] textarea, td[data-editing] button');
		ed?.focus({ preventScroll: !keyboard });
		if (keyboard) unpin(ed?.closest<HTMLElement>('td'));
		if (ed instanceof HTMLInputElement) ed.select();
	}
	/** Close the editor; `save` reports `oncommit` when the value changed. Returns the cell that was being edited. */
	function finishEdit(save: boolean, value?: unknown) {
		const e = edit;
		if (!e) return null;
		(document.activeElement as HTMLElement | null)?.blur(); // lets a NumberInput commit its pending text first
		const index = list.findIndex((f) => f.key === e.id);
		const c = cols[e.ci];
		const next = value === undefined ? edit?.draft : value;
		edit = null;
		if (save && index >= 0 && !Object.is(next, list[index].row[c.key])) { oncommit?.(list[index].row, c.key, next); editNote = L.updated(c.header); }
		else editNote = save ? '' : L.editCancelled;
		return { index, ci: e.ci };
	}
	async function leaveEdit(save: boolean, value?: unknown) {
		const at = finishEdit(save, value);
		if (!at) return;
		await tick();
		focusIndex(at.index, at.ci);
	}
	/** Tab / Shift+Tab: save and edit the next (previous) editable cell in reading order. */
	async function stepEdit(dir: 1 | -1) {
		const at = finishEdit(true);
		if (!at) return;
		const n = cols.length;
		for (let p = at.index * n + at.ci + dir; p >= 0 && p < list.length * n; p += dir) {
			const i = Math.floor(p / n), ci = p % n;
			if (list[i].kind === 'row' && isEditable(list[i].row, cols[ci])) { await startEdit(i, ci); return; }
		}
		await tick();
		focusIndex(at.index, at.ci);
	}
	function editKeydown(e: KeyboardEvent) {
		if (e.defaultPrevented) return; // an editor (e.g. an open Select) already used the key
		if (e.key === 'Enter') { e.preventDefault(); leaveEdit(true); }
		else if (e.key === 'Escape') { e.preventDefault(); leaveEdit(false); }
		else if (e.key === 'Tab') { e.preventDefault(); stepEdit(e.shiftKey ? -1 : 1); }
	}
	/** Keys on a focused cell (cell mode). Returns whether the key was handled. */
	function cellKeydown(e: KeyboardEvent, f: Flat, index: number, ci: number) {
		if (e.key === 'F2' || e.key === 'Enter') {
			e.preventDefault();
			if (isEditable(f.row, cols[ci])) startEdit(index, ci);
			else if (e.key === 'Enter') { select(rowKey(f.row)); onactivate?.(f.row); }
		}
		else if (e.key === 'Escape') { consumeEscape(e); focusIndex(index); }
		else if (e.key === 'ArrowLeft') { e.preventDefault(); focusIndex(index, ci - 1); if (ci === 0) focusIndex(index); }
		else if (e.key === 'ArrowRight') { e.preventDefault(); focusIndex(index, ci + 1); }
		else if (e.key === 'ArrowDown') { e.preventDefault(); focusIndex(index + 1, ci); }
		else if (e.key === 'ArrowUp') { e.preventDefault(); focusIndex(index - 1, ci); }
		else return false;
		return true;
	}
	function rowKeydown(e: KeyboardEvent, f: Flat, index: number) {
		const cellEl = e.target !== e.currentTarget ? (e.target as HTMLElement).closest<HTMLElement>('td[data-ci]') : null;
		if (e.target !== e.currentTarget && e.target !== cellEl) return; // ignore keys from inner controls (checkbox, twisty, editors)
		if (cellEl && cellKeydown(e, f, index, Number(cellEl.dataset.ci))) return;
		const id = rowKey(f.row);
		if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
			if (!rowMenu) return;
			const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
			if (openRowMenu(f.row, r.left + 24, r.top + r.height / 2, e.currentTarget as HTMLElement)) e.preventDefault();
		}
		else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'c') {
			if (getSelection()?.toString()) return; // let the browser copy highlighted text
			e.preventDefault();
			void copyPicked('tsv', { focus: f.row, header: false }).then((rows) => { if (rows != null) reportExport({ format: 'tsv', rows, action: 'copy', source: 'keyboard' }); });
		}
		else if (dragRows && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'x') { e.preventDefault(); cutRows(f.row); }
		else if (ondroprow && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v' && peekCut()) { e.preventDefault(); pasteOnRow(f.row); }
		else if (e.key === 'Escape' && cutIds.length) { e.preventDefault(); clearCut(); announce(L.cutCancelled); }
		else if (e.key === 'F2' && editing) { e.preventDefault(); startEdit(index, cols.findIndex((c) => isEditable(f.row, c))); }
		else if (e.key === 'Enter') { e.preventDefault(); select(id); onactivate?.(f.row); }
		else if (e.key === ' ') { e.preventDefault(); select(id); }
		else if (f.expandable && e.key === 'ArrowRight' && !expanded.has(id)) toggleExpand(id);
		else if (f.expandable && e.key === 'ArrowLeft' && expanded.has(id)) toggleExpand(id);
		else if (f.detailable && e.key === 'ArrowRight' && !openDetail.has(id)) toggleDetail(id);
		else if (f.detailable && e.key === 'ArrowLeft' && openDetail.has(id)) toggleDetail(id);
		else if (editing && e.key === 'ArrowRight') { e.preventDefault(); focusIndex(index, 0); }
		else moveKey(e, index);
	}
	/** Row-to-row movement, shared by records, group headers and detail rows. */
	function moveKey(e: KeyboardEvent, index: number) {
		const page_ = Math.max(1, Math.floor((viewH - headH) / rowH) - 1);
		const to = e.key === 'ArrowDown' ? index + 1 : e.key === 'ArrowUp' ? index - 1 : e.key === 'PageDown' ? Math.min(list.length - 1, index + page_) : e.key === 'PageUp' ? Math.max(0, index - page_) : e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : -1;
		if (to < 0) return;
		e.preventDefault();
		focusIndex(to);
	}
	/** Keys on a group header or detail row (only when the row itself has focus, not a control inside it). */
	function groupKeydown(e: KeyboardEvent, f: Flat, index: number) {
		if (e.target !== e.currentTarget) return;
		const closed = collapsedGroups.has(f.gk!);
		if (f.kind === 'group' && (e.key === 'Enter' || e.key === ' ' || (e.key === 'ArrowRight' && closed) || (e.key === 'ArrowLeft' && !closed))) { e.preventDefault(); toggleGroup(f.gk!); }
		else moveKey(e, index);
	}

	// ---------- row events: focus, double-click, context menu
	/** The row `onfocusrow` last reported, so moving between the cells of one row does not report it again. */
	let focusedRow: string | undefined;
	function rowFocusIn(e: FocusEvent, f: Flat) {
		if (e.target !== e.currentTarget && !(e.target as HTMLElement).matches('td[data-ci]')) return; // an inner control, not the row
		const id = rowKey(f.row);
		if (id === focusedRow) return;
		focusedRow = id;
		onfocusrow?.(f.row);
	}
	/** Key of the row `onrowhover` last reported. */
	let overRow: string | undefined;
	function reportOver(f: Flat | undefined) {
		const row = f && f.kind !== 'group' ? f.row : undefined;
		const id = row && rowKey(row);
		if (id === overRow) return;
		overRow = id;
		onrowhover?.(row ?? null);
	}
	/** Bubbles from every cell the pointer enters (one listener for the whole body), so it runs on element changes, not on every move. */
	function bodyOver(e: PointerEvent) {
		if (e.pointerType === 'touch') return;
		let tr = (e.target as Element).closest<HTMLElement>('tr');
		while (tr && tr.parentNode !== e.currentTarget) tr = tr.parentElement!.closest('tr'); // a table in a detail row or a cell has rows of its own
		reportOver(tr?.dataset.index ? list[Number(tr.dataset.index)] : undefined);
	}
	// the table goes away under the pointer: no leave event follows, and the app would keep its record lit
	$effect(() => () => reportOver(undefined));
	const lit = $derived(new Set(highlighted));
	const inControl = (e: Event) => !!(e.target as HTMLElement).closest('button, a, input, select, textarea, label');
	function rowDblclick(e: MouseEvent, f: Flat, index: number) {
		if (inControl(e)) return;
		const ci = Number((e.target as HTMLElement).closest<HTMLElement>('td[data-ci]')?.dataset.ci ?? -1);
		if (ci >= 0 && isEditable(f.row, cols[ci])) startEdit(index, ci, false);
		else onactivate?.(f.row);
	}
	function rowContext(e: MouseEvent, f: Flat) {
		if (!rowMenu || inControl(e)) return;
		if (openRowMenu(f.row, e.clientX, e.clientY, e.currentTarget as HTMLElement)) e.preventDefault();
	}
	// ---------- row drag and drop (see dnd.ts)
	const me = {}; // this table's identity as a drag source
	let dragging = $state<string[]>([]);
	let dropId = $state<string>();
	let stopRowDrag: (() => void) | undefined;
	function payloadForRows(id: string): { ids: string[]; payload: DragPayload | null } {
		const ids = checked.includes(id) ? flatRows.map((f) => f.key).filter((k) => checked.includes(k)) : [id];
		return { ids, payload: dragRows!(flatRows.filter((f) => ids.includes(f.key)).map((f) => f.row)) };
	}
	function rowPointerDown(e: PointerEvent, f: Flat) {
		if (!dragRows || inControl(e) || (e.target as HTMLElement).closest('td[data-editing]')) return;
		stopRowDrag?.();
		let ids: string[] = [];
		stopRowDrag = startPayloadDrag(e, {
			source: me,
			payload: () => { const r = payloadForRows(rowKey(f.row)); ids = r.ids; return r.payload; },
			onstart: () => (dragging = ids),
			onmove: (ev) => {
				if (!wrap) return; // edge auto-scroll
				const r = wrap.getBoundingClientRect();
				if (ev.clientY < r.top + 24 + headH) wrap.scrollTop -= 12;
				else if (ev.clientY > r.bottom - 24) wrap.scrollTop += 12;
			},
			onend: (_, cancelled) => { dragging = []; dropId = undefined; if (cancelled) announce(L.moveCancelled); }
		});
	}
	function rowAccepts(payload: DragPayload, row: T) {
		return !!ondroprow && canDropOnRow?.(payload, row) !== false;
	}
	$effect(() => {
		if (!wrap || !ondroprow) return;
		const el = wrap;
		const unregister = registerDropZone({
			el,
			hit(_x, _y, under, payload, source) {
				const tr = under.closest<HTMLElement>('tbody tr[data-index]');
				const hit = tr ? list[Number(tr.dataset.index)] : undefined;
				const row = hit?.kind === 'row' ? hit.row : undefined;
				if (!row || (source === me && dragging.includes(rowKey(row)))) return null;
				return rowAccepts(payload, row) ? { key: rowKey(row), position: 'inside' as const } : null;
			},
			indicate: (h) => (dropId = h?.key),
			drop(payload, h) {
				const row = flatRows.find((f) => f.key === h.key)?.row;
				if (row) dropOnRow(payload, row);
			}
		});
		return () => { unregister(); dropId = undefined; };
	});
	$effect(() => () => stopRowDrag?.());
	function dropOnRow(payload: DragPayload, row: T) {
		ondroprow?.(payload, row);
		announce(L.moved(payload.label, displayValue(row, shownCols[0], locale) || rowKey(row)));
	}
	let cutIds = $state<string[]>([]);
	function cutRows(row: T) {
		const { ids, payload } = payloadForRows(rowKey(row));
		if (!payload) return;
		cutIds = ids;
		cutPayload(payload, me, () => (cutIds = []));
		announce(L.cut(payload.label));
	}
	function pasteOnRow(row: T) {
		const c = peekCut();
		if (!c || !ondroprow) return;
		if (c.source === me && cutIds.includes(rowKey(row))) return;
		if (!rowAccepts(c.payload, row)) { announce(L.cannotMove(c.payload.label)); return; }
		clearCut();
		dropOnRow(c.payload, row);
	}

	let ctx = $state<{ row: T; x: number; y: number; items: MenuEntry[]; opener: HTMLElement } | null>(null);
	let ctxAnchor = $state<HTMLElement>();
	function openRowMenu(row: T, x: number, y: number, opener: HTMLElement) {
		const items = rowMenu?.(row) ?? [];
		if (!items.length) return false; // nothing to offer: keep the browser's own menu
		headMenu = null; filterMenu = null;
		ctx = { row, x, y, items, opener };
		return true;
	}
	function closeRowMenu(refocus: boolean) {
		const o = ctx?.opener;
		ctx = null;
		if (refocus) o?.focus();
	}

	// ---------- copy + export
	/** Rows an export covers: the checked rows, else (for `focus` / the selected row) that row, else every row in the current filter and sort. */
	function rowsFor(scope: 'auto' | 'all', focus?: T): T[] {
		if (scope === 'all') return flatRows.map((f) => f.row);
		if (checked.length) {
			const ids = new Set(checked);
			return flatRows.filter((f) => ids.has(f.key)).map((f) => f.row);
		}
		const one = focus ?? (selected != null ? flatRows.find((f) => f.key === selected)?.row : undefined);
		return one ? [one] : flatRows.map((f) => f.row);
	}
	/**
	 * Serialize rows to text without touching the clipboard. `scope: 'auto'` (default) uses the checked rows, else the
	 * selected row, else every row in the current filter and sort order; `'all'` always uses every row.
	 * Reach it with `bind:this`. Only visible columns are included; collapsed tree children are not.
	 */
	export function exportRows(format: ExportFormat | ExportSerializer<T>, opts: { scope?: 'auto' | 'all'; header?: boolean } = {}): string {
		return serializeRows(rowsFor(opts.scope ?? 'auto'), cols, format, { header: opts.header, locale, formulaGuard });
	}
	/** Copies rows and toasts the outcome; resolves how many rows were copied, or null when the clipboard refused. */
	async function copyPicked(format: ExportFormat | ExportSerializer<T>, opts: { scope?: 'auto' | 'all'; header?: boolean; focus?: T }): Promise<number | null> {
		const picked = rowsFor(opts.scope ?? 'auto', opts.focus);
		const ok = await writeClipboard(serializeRows(picked, cols, format, { header: opts.header, locale, formulaGuard }));
		const name = typeof format === 'string' ? format.toUpperCase() : L.customFormat;
		if (ok) toasts.success(L.copied(picked.length, fmt(picked.length), name));
		else toasts.danger(L.copyFailed);
		return ok ? picked.length : null;
	}
	/** Copy rows to the clipboard (TSV by default) and confirm with a toast. Returns whether it worked. */
	export async function copyRows(format: ExportFormat | ExportSerializer<T> = 'tsv', opts: { scope?: 'auto' | 'all'; header?: boolean; focus?: T } = {}): Promise<boolean> {
		return (await copyPicked(format, opts)) != null;
	}
	/** Tells `onexport`; an app callback that throws is logged, so it neither breaks the menu nor becomes an unhandled rejection. */
	function reportExport(e: DataTableExportEvent) {
		try {
			onexport?.(e);
		} catch (err) {
			console.error('DataTable: onexport failed', err);
		}
	}
	/** The menu's copy entries: copy, then tell `onexport` (only when it worked). */
	async function menuCopy(format: ExportFormat | ExportSerializer<T>, name: string) {
		const rows = await copyPicked(format, {});
		if (rows != null) reportExport({ format: name, rows, action: 'copy', source: 'menu' });
	}
	function download(format: 'csv' | 'json') {
		const picked = rowsFor('auto');
		const text = serializeRows(picked, cols, format, { locale, formulaGuard });
		const url = URL.createObjectURL(new Blob([text], { type: format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json' }));
		const a = document.createElement('a');
		a.href = url; a.download = `${caption.replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '') || 'table'}.${format}`;
		a.click();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
		reportExport({ format, rows: picked.length, action: 'download', source: 'menu' });
	}
	let copyOpen = $state(false);
	const copyItems = $derived<MenuEntry[]>([
		{ label: L.copyAs('TSV'), icon: 'copy', onselect: () => void menuCopy('tsv', 'tsv') },
		{ label: L.copyAs('CSV'), icon: 'copy', onselect: () => void menuCopy('csv', 'csv') },
		{ label: L.copyAs('JSON'), icon: 'copy', onselect: () => void menuCopy('json', 'json') },
		...(exporters?.length ? [{ divider: true } as const, ...exporters.map((x) => ({ label: L.copyAs(x.label), icon: 'copy' as const, onselect: () => void menuCopy(x.serialize, x.label) }))] : []),
		{ divider: true },
		{ label: L.download('CSV'), icon: 'download', onselect: () => download('csv') },
		{ label: L.download('JSON'), icon: 'download', onselect: () => download('json') }
	]);

	/**
	 * Where maxHeight goes. A length caps the whole table (toolbar, scroller and pager: the pager sits under the scroller since #421, and the
	 * table must stay within the cap). A percentage stays on the scroller, as before: it is taken against the table's own height, so it only
	 * bounds a table that has one (else use height="fill"), and the flex column still keeps the pager inside such a table.
	 */
	const cap = $derived(height === 'fill' || maxHeight === 'viewport' ? { root: undefined, wrap: undefined } : maxHeight.includes('%') ? { root: undefined, wrap: maxHeight } : { root: maxHeight, wrap: undefined });
	/** maxHeight="viewport" (not with height="fill"): the stylesheet caps the table at the viewport height below `--vt`, its top in the page. */
	const toViewport = $derived(maxHeight === 'viewport' && height !== 'fill');
	let viewTop = $state<number>();
	/**
	 * Measures where the table's top sits in the page: its top in the viewport plus how far every ancestor is scrolled, so scrolling changes
	 * nothing. The sum stops at an ancestor laid out against the viewport rather than the page (position: fixed, a modal dialog or a popover,
	 * which sit in the top layer): scrolling the page does not move those, so the scroll offsets above them must not count.
	 * Read again (once a frame at most) when the window resizes; when an ancestor, or an element before the table, changes size; when an
	 * element is added to or removed from an ancestor (a sibling inserted before the table moves it even when the parent keeps its height);
	 * and when an animation or transition ends on an ancestor (a Dialog's pop-in animates a transform, which no ResizeObserver sees).
	 * Only mounted with maxHeight="viewport".
	 */
	function fitViewport(el: HTMLElement) {
		let frame = 0;
		const read = () => {
			frame = 0;
			let top = el.getBoundingClientRect().top;
			for (let a = el.parentElement; a; a = a.parentElement) {
				top += a.scrollTop;
				if (a.matches('dialog:modal, [popover]') || getComputedStyle(a).position === 'fixed') break;
			}
			viewTop = Math.max(0, Math.round(top));
		};
		const queue = () => { frame ||= requestAnimationFrame(read); };
		const sizes = new ResizeObserver(queue);
		const children = new MutationObserver(() => { watch(); queue(); });
		/** Observes every ancestor and every element before the table or before an ancestor; again after an ancestor's children change. */
		const watch = () => {
			sizes.disconnect();
			for (let a: Element | null = el; a; a = a.parentElement) {
				if (a !== el) { sizes.observe(a); children.observe(a, { childList: true }); }
				for (let b = a.previousElementSibling; b; b = b.previousElementSibling) sizes.observe(b);
			}
		};
		/** An animation or transition that ended on the table or an ancestor; not one inside the table (a row's hover fade moves nothing). */
		const settled = (e: Event) => { if ((e.target as Node).contains(el)) queue(); };
		watch();
		addEventListener('resize', queue);
		document.addEventListener('animationend', settled, true);
		document.addEventListener('transitionend', settled, true);
		read();
		return () => {
			cancelAnimationFrame(frame);
			sizes.disconnect();
			children.disconnect();
			removeEventListener('resize', queue);
			document.removeEventListener('animationend', settled, true);
			document.removeEventListener('transitionend', settled, true);
			viewTop = undefined;
		};
	}
	const showBar = $derived(selectable || searchable || columnMenu || !!toolbar || !!status || activeCount > 0 || !pagination);
	const fmt = (n: number) => n.toLocaleString();
</script>

{#snippet textCtl(c: Column<T>)}
	<input
		class="fi" data-on={isActive(filters[c.key])} placeholder={L.filterPlaceholder} aria-label={L.filterOf(c.header)}
		value={drafts[c.key] ?? ''}
		oninput={(e) => { const v = e.currentTarget.value; typed(c.key, v, () => setFilter(c.key, v.trim() ? v : undefined)); }}
	/>
{/snippet}
{#snippet numCtl(c: Column<T>)}
	<span class="range" data-on={isActive(filters[c.key])}>
		<input class="fi" inputmode="decimal" placeholder={L.min} aria-label={L.minimum(c.header)} value={drafts[`${c.key}:min`] ?? ''}
			oninput={(e) => typed(`${c.key}:min`, e.currentTarget.value, () => commitNumber(c.key))} />
		<input class="fi" inputmode="decimal" placeholder={L.max} aria-label={L.maximum(c.header)} value={drafts[`${c.key}:max`] ?? ''}
			oninput={(e) => typed(`${c.key}:max`, e.currentTarget.value, () => commitNumber(c.key))} />
	</span>
{/snippet}

<svelte:window onpointerdown={(e) => edit && !(e.target as Element).closest('td[data-editing]') && finishEdit(true)} />

<SsrStyle uid={editId} rules={{ '': { '--rh': rowHeight != null ? `${rowHeight}px` : undefined, 'max-height': cap.root }, ' .tr-table-wrap': { 'max-height': cap.wrap, '--hh': `${headRowH}px` }, ' table': { width: `${tableW}px`, 'min-width': width === 'fill' ? '100%' : undefined }, ...Object.fromEntries(colWidths.map((w, i) => [` col:nth-child(${i + 1})`, { width: `${w}px` }])), ...Object.fromEntries(cols.flatMap((c, i) => (sideOf(c) ? [[` > .tr-table-wrap > table > * > tr > [data-pin]:nth-child(${i + (selectable ? 2 : 1)})`, { '--pin': `${pinOff[c.key]}px` }]] : []))) }} />
{#if stackSheet}<GeneratedStyle css={stackSheet} />{/if}
<div class={['tr-table', cls]} {...rest} data-sv={editId} data-stack-id={aria ? editId : undefined} data-fill={height === 'fill' || undefined} data-viewport={toViewport || undefined} {@attach toViewport && fitViewport} {@attach cssvars(() => ({ '--rh': rowHeight != null ? `${rowHeight}px` : undefined, 'max-height': cap.root, '--vt': viewTop == null ? undefined : `${viewTop}px` }))}>
<span class="probe" bind:this={probe} aria-hidden="true"></span>
{#if aria}<span class="stackprobe" aria-hidden="true" {@attach watchProbe}></span>{/if}
{#if showBar}
	<div class="bar">
		{#if selectable}<span class="sel" aria-live="polite">{checked.length ? L.selected(checked.length, fmt(checked.length)) : ''}</span>{/if}
		{#if searchable}
			<div class="qs">
				<SearchField
					size="sm" aria-label={L.search} placeholder={L.searchPlaceholder} clearLabel={L.clearSearch}
					bind:value={() => searchDraft, typedSearch}
					onsearch={commitSearch}
				/>
			</div>
		{/if}
		<div class="grow">{#if toolbar}{@render toolbar()}{/if}</div>
		{#if activeCount > 0}
			<Button variant="minimal" intent="neutral" size="sm" icon="cross" onclick={clearFilters}>{activeCount === 1 ? L.clearFilter : L.clearFilters(activeCount)}</Button>
		{/if}
		{#if status}
			<span class="rows" aria-live="polite">{@render status({ count: flatRows.length, hasMore, loading, total: serverPaged ? total : undefined })}</span>
		{:else if !pagination}
			<span class="rows" aria-live="polite">{L.rowCount(count, fmt(count), hasMore)}</span>
		{/if}
		<div class="tr-anchor">
			<Button variant="minimal" intent="neutral" size="sm" icon="copy" aria-haspopup="menu" aria-expanded={copyOpen} onclick={() => (copyOpen = !copyOpen)}>{L.copyExport}</Button>
			<Popover bind:open={copyOpen} align="end">
				<Menu items={copyItems} label={L.copyExportMenu} autofocus onclose={() => (copyOpen = false)} />
			</Popover>
		</div>
		{#if columnMenu}
			<div class="tr-anchor">
				<Button variant="minimal" intent="neutral" size="sm" icon="cog" aria-haspopup="true" aria-expanded={menuOpen} onclick={() => (menuOpen = !menuOpen)}>{L.columns}</Button>
				<Popover bind:open={menuOpen} align="end">
					<ul class="colmenu" aria-label={L.visibleColumns}>
						{#each arrange(columns) as c}
							<li><Checkbox checked={cols.includes(c)} disabled={cols.includes(c) && cols.length === 1} onchange={() => toggleCol(c.key)}>{c.header}</Checkbox></li>
						{/each}
					</ul>
				</Popover>
			</div>
		{/if}
	</div>
{/if}

{#if aria && sortables.length}
	<!-- above stacked rows (#449) the header is out of sight: this lists every sortable column in both directions (shown by the container query only) -->
	<div class="stackbar">
		<span class="stklbl" aria-hidden="true">{L.sortBy}</span>
		<Select size="sm" ariaLabel={L.sortBy} options={sortChoices} bind:value={() => (sort ? `${sort.key}:${sort.dir}` : ''), sortFrom} />
	</div>
{/if}
<div class="tr-table-wrap" {@attach scrollFocus(() => ({ label: caption }))} {@attach cssvars(() => ({ 'max-height': cap.wrap, '--hh': `${headRowH}px` }))} bind:this={wrap} bind:clientHeight={viewH} bind:clientWidth={avail} bind:contentRect={box} onscroll={onScroll} data-virtual={virtual} data-resizing={resizing || undefined} data-paged={pagination || undefined} data-pinned={pinned || undefined} data-under-start={underStart || undefined} data-under-end={underEnd || undefined}>
	<table {@attach cssvars(() => ({ width: `${tableW}px`, 'min-width': width === 'fill' ? '100%' : undefined }))} data-fill={width === 'fill' || undefined} role={treegrid ? 'treegrid' : 'grid'} aria-rowcount={virtual ? list.length + 1 : undefined} aria-busy={loading || stale || undefined} aria-describedby={editing ? `${editId}-hint` : undefined} data-stale={stale || undefined}>
		<caption class="tr-visually-hidden">{caption}</caption>
		<colgroup>
			{#if selectable}<col {@attach cssvars(() => ({ width: '40px' }))} />{/if}
			{#each cols as c (c.key)}<col {@attach cssvars(() => ({ width: `${ew(c)}px` }))} />{/each}
		</colgroup>
		<thead bind:clientHeight={headH} role={aria ? 'rowgroup' : undefined}>
			<tr bind:clientHeight={headRowH} role={aria ? 'row' : undefined}>
				{#if selectable}
					<th scope="col" class="chk" role={aria ? 'columnheader' : undefined} data-pin={pinStart ? 'start' : undefined}><Checkbox checked={allOn} indeterminate={!allOn && someOn} aria-label={pagination ? L.selectAllPage : L.selectAll} onchange={(e) => toggleAll((e.currentTarget as HTMLInputElement).checked)} /></th>
				{/if}
				{#each cols as c, i (c.key)}
					<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
					<th
						scope="col"
						id={aria ? `${editId}-h${i}` : undefined}
						role={aria ? 'columnheader' : undefined}
						data-stack={aria ? roleOf[c.key] : undefined}
						data-align={alignOf(c)}
						data-pin={sideOf(c)}
						data-pin-edge={edgeOf(c)}
						{@attach pinAt(c)}
						data-sortable={c.sortable}
						data-menu={hasHeadMenu(c)}
						oncontextmenu={(e) => onHeadContext(e, c)}
						onkeydown={(e) => onHeadKey(e, c)}
						aria-sort={sort?.key === c.key ? (sort.dir === 1 ? 'ascending' : 'descending') : c.sortable ? 'none' : undefined}
						aria-describedby={hlabel(c) && hicon(c) ? `${editId}-ic-${c.key}` : undefined}
					>
						<div class="hc">
							{#if c.sortable}
								<button type="button" class="head" tabindex={stacked ? -1 : undefined} onclick={() => toggleSort(c)}>
									{@render label(c)}
									{#if sort?.key === c.key}<Icon name={sort.dir === 1 ? 'sort-asc' : 'sort-desc'} />{/if}
								</button>
							{:else}<span class="head">{@render label(c)}</span>{/if}
							{#if hlabel(c) && hicon(c)}<span id="{editId}-ic-{c.key}" hidden>{hlabel(c)}</span>{/if}
							{#if (menuFilters && c.filter) || appEntries(c).length}
								{const funnel = $derived(menuFilters && !!c.filter)}
								<button
									type="button" class="hf" data-on={isActive(filters[c.key])} aria-haspopup="dialog" aria-expanded={headMenu?.key === c.key}
									aria-label={L.columnMenu(c.header)} title={funnel ? L.filterAndSort : L.columnMenu(c.header)}
									onclick={(e) => (headMenu?.key === c.key ? (headMenu = null) : openHeadMenu(c, e.currentTarget.closest('th')!, e.currentTarget))}
								><Icon name={funnel ? 'filter' : 'more'} /></button>
							{/if}
						</div>
						{#if headerExtra}<div class="hx">{@render headerExtra(c)}</div>{/if}
						{#if c.resizable !== false && i < cols.length - 1}
							<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
							<div
								class="grip"
								role="separator"
								aria-orientation="vertical"
								aria-label={L.resizeColumn(c.header)}
								aria-valuenow={Math.round(ew(c))}
								aria-valuemin={c.minWidth ?? 60}
								aria-valuemax={c.maxWidth}
								tabindex="0"
								onpointerdown={(e) => startResize(e, c)}
								onkeydown={(e) => resizeKey(e, c)}
							></div>
						{/if}
					</th>
				{/each}
			</tr>
			{#if rowFilters}
				<tr class="filters" role={aria ? 'row' : undefined}>
					{#if selectable}<th class="chk" data-pin={pinStart ? 'start' : undefined}></th>{/if}
					{#each cols as c (c.key)}
						<th data-pin={sideOf(c)} data-pin-edge={edgeOf(c)} {@attach pinAt(c)}>
							{#if c.filter === 'text'}
								{@render textCtl(c)}
							{:else if c.filter === 'number'}
								{@render numCtl(c)}
							{:else if c.filter === 'select'}
								<button
									type="button" class="fi fsel" data-on={isActive(filters[c.key])} aria-haspopup="listbox" aria-expanded={filterMenu?.key === c.key}
									aria-label={L.filterOfValue(c.header, selLabel(c.key))}
									onclick={(e) => (filterMenu = filterMenu?.key === c.key ? null : { key: c.key, el: e.currentTarget })}
								><span>{selLabel(c.key)}</span><Icon name="chevron-down" /></button>
							{/if}
						</th>
					{/each}
				</tr>
			{/if}
		</thead>
		<tbody role={aria ? 'rowgroup' : undefined} onpointerover={onrowhover && bodyOver} onpointerleave={onrowhover && (() => reportOver(undefined))}>
			{#if virtual && start > 0}
				<tr class="spacer" aria-hidden="true" {@attach cssvars(() => ({ height: `${start * rowH}px` }))}><td colspan={ncols} {@attach cssvars(() => ({ height: `${start * rowH}px` }))}></td></tr>
			{/if}
			{#each shown as f, k (f.key)}
				{const id = $derived(f.key)}
				{const index = $derived(start + k)}
				{const lvl = $derived(f.depth + 1 + (grouped ? 1 : 0))}
				{#if f.kind === 'group'}
					<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_click_events_have_key_events -->
					<tr
						class="group" tabindex="0" role={aria ? 'row' : undefined} data-index={index} data-collapsed={collapsedGroups.has(f.gk!) || undefined}
						aria-expanded={!collapsedGroups.has(f.gk!)} aria-rowindex={virtual ? index + 2 : undefined} aria-level={1}
						onclick={() => toggleGroup(f.gk!)} onkeydown={(e) => groupKeydown(e, f, index)}
					>
						<td colspan={ncols} role={aria ? 'gridcell' : undefined}>
							<div class="cell">
								<Icon name={collapsedGroups.has(f.gk!) ? 'chevron-right' : 'chevron-down'} />
								{#if group}{@render group(f.gk!, f.groupRows!)}{:else}<span class="glabel">{f.gk || L.emptyValue}</span><span class="gcount">{f.groupRows!.length}</span>{/if}
							</div>
						</td>
					</tr>
				{:else if f.kind === 'detail'}
					<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
					<tr class="detail" tabindex="0" role={aria ? 'row' : undefined} data-index={index} aria-rowindex={virtual ? index + 2 : undefined} aria-level={treegrid ? lvl + 1 : undefined} onkeydown={(e) => groupKeydown(e, f, index)}>
						<td colspan={ncols} role={aria ? 'gridcell' : undefined}><div class="cell">{@render detail!(f.row)}</div></td>
					</tr>
				{:else}
				{const highlight = $derived(lit.has(id))}
				<tr
					tabindex="0"
					role={aria ? 'row' : undefined}
					data-index={index}
					data-active={selected === id}
					data-highlighted={highlight || undefined}
					data-drop={dropId === id ? 'inside' : undefined}
					data-dragging={dragging.includes(id) || cutIds.includes(id) || undefined}
					data-checked={selectable && checked.includes(id) || undefined}
					aria-selected={selected === id || (selectable && checked.includes(id))}
					aria-rowindex={virtual ? index + 2 : undefined}
					aria-level={treegrid ? lvl : undefined}
					aria-expanded={f.expandable ? expanded.has(id) || !!kept : f.detailable ? openDetail.has(id) : undefined}
					onclick={() => select(id)}
					ondblclick={(e) => rowDblclick(e, f, index)}
					oncontextmenu={(e) => rowContext(e, f)}
					onfocusin={(e) => rowFocusIn(e, f)}
					onkeydown={(e) => rowKeydown(e, f, index)}
					onpointerdown={(e) => rowPointerDown(e, f)}
				>
					{#if selectable}
						<td class="chk" role={aria ? 'gridcell' : undefined} data-pin={pinStart ? 'start' : undefined} onclick={(e) => e.stopPropagation()}><Checkbox checked={checked.includes(id)} aria-label={L.selectRow} onchange={() => toggleRow(id)} /></td>
					{/if}
					{#each cols as c, ci (c.key)}
						{const editingHere = $derived(edit?.id === id && edit.ci === ci)}
						{const spanned = $derived(c.key === spanKey)}
						{const spanFirst = $derived(spanned && (index === 0 || list[index - 1].gk !== f.gk || k === 0))}
						<td role={aria ? 'gridcell' : undefined} headers={aria ? `${editId}-h${ci}` : undefined} data-stack={aria ? roleOf[c.key] : undefined} data-align={alignOf(c)} data-type={c.type} data-ci={ci} data-pin={sideOf(c)} data-pin-edge={edgeOf(c)} {@attach pinAt(c)} data-editing={editingHere || undefined} tabindex={editing ? -1 : undefined} data-gspan={spanned ? (spanFirst ? 'first' : 'rest') : undefined} data-gend={(spanned && list[index + 1]?.gk !== f.gk) || undefined}>
							<div class="cell" title={cell || c.cell || editingHere ? undefined : titleValue(f.row, c)} {@attach cssvars(() => ({ 'padding-inline-start': c.key === firstKey && getChildren ? `${f.depth * 20}px` : undefined }))}>
								{#if aria && c.stackLabel && roleOf[c.key] !== 'hidden'}<span class="slbl" aria-hidden="true">{c.header}</span>{/if}
								{#if c.key === firstKey && f.detailable}
									<button type="button" class="twisty" aria-label={openDetail.has(id) ? L.hideDetails : L.showDetails} onclick={(e) => { e.stopPropagation(); toggleDetail(id); }}>
										<Icon name={openDetail.has(id) ? 'chevron-down' : 'chevron-right'} />
									</button>
								{/if}
								{#if c.key === firstKey && getChildren}
									{#if f.expandable}
										<button
											type="button"
											class="twisty"
											aria-label={expanded.has(id) || kept ? L.collapse : L.expand}
											onclick={(e) => { e.stopPropagation(); toggleExpand(id); }}
										>
											<Icon name={expanded.has(id) || kept ? 'chevron-down' : 'chevron-right'} />
										</button>
									{:else}<span class="twisty"></span>{/if}
								{/if}
								{#if editingHere}
									<!-- svelte-ignore a11y_no_static_element_interactions -->
									<div class="editor" onkeydown={editKeydown}>
										{#if editCell}
											{@render editCell({ row: f.row, column: c, value: f.row[c.key], set: setDraft, commit: (v) => leaveEdit(true, v), cancel: () => leaveEdit(false) })}
										{:else if asSelect(c)}
											<Select size="sm" ariaLabel={c.header} options={choices(c)} bind:value={() => edit?.draft as string | number, (v) => { setDraft(v); leaveEdit(true, v); }} />
										{:else if c.type === 'number'}
											<NumberInput ariaLabel={c.header} step="any" {locale} bind:value={() => edit?.draft as number | null, setDraft} />
										{:else}
											<Input size="sm" aria-label={c.header} bind:value={() => edit?.draft as string, setDraft} />
										{/if}
									</div>
								{:else if spanned && !spanFirst}<span class="tr-visually-hidden">{displayValue(f.row, c, locale)}</span>
								{:else if c.cell}{@render c.cell(f.row)}{:else if cell}{@render cell(f.row, c, displayValue(f.row, c, locale))}{:else}{displayValue(f.row, c, locale)}{/if}
							</div>
						</td>
					{/each}
				</tr>
				{/if}
			{/each}
			{#if virtual && end < list.length}
				<tr class="spacer" aria-hidden="true" {@attach cssvars(() => ({ height: `${(list.length - end) * rowH}px` }))}><td colspan={ncols} {@attach cssvars(() => ({ height: `${(list.length - end) * rowH}px` }))}></td></tr>
			{/if}
			{#if loading}
				<tr class="more" aria-live="polite" role={aria ? 'row' : undefined}><td colspan={ncols} role={aria ? 'gridcell' : undefined}><span class="ld"><Spinner size={16} label={L.loadingMoreRows} /> {L.loadingMore}{#if oncancel} <Button variant="minimal" intent="neutral" size="sm" onclick={oncancel}>{L.cancel}</Button>{/if}</span></td></tr>
			{:else if list.length === 0}
				<tr class="more" role={aria ? 'row' : undefined}><td colspan={ncols} role={aria ? 'gridcell' : undefined}><span class="ld">{empty ?? L.empty}</span></td></tr>
			{/if}
		</tbody>
	</table>
</div>
<!-- the pager has its own space under the scroller, so it never covers the last visible rows (#421) -->
{#if pagination}
	<Pagination compact class="pager" labels={paginationLabels} total={serverPaged ? total : flat.length} {pageSize} pageCount={awaiting ? Math.max(pages, page) : undefined} bind:page={() => page, setPage} />
{/if}

{#if headMenu && headCol}
	<Popover open={true} fixed anchor={headMenu.el} onclose={(r) => closeHeadMenu(!!r)}>
		<div class="hmenu" role="dialog" aria-label={L.columnMenu(headCol.header)} bind:this={headMenuEl}>
			{#if menuFilters && headCol.sortable}
				<div class="hsec" role="group" aria-label={L.sort}>
					<button type="button" class="hi" data-on={sort?.key === headCol.key && sort.dir === 1} onclick={() => setSort(headCol!, 1)}><Icon name="sort-asc" />{L.sortAscending}</button>
					<button type="button" class="hi" data-on={sort?.key === headCol.key && sort.dir === -1} onclick={() => setSort(headCol!, -1)}><Icon name="sort-desc" />{L.sortDescending}</button>
					<button type="button" class="hi" disabled={sort?.key !== headCol.key} onclick={() => setSort(headCol!, null)}><Icon name="cross" />{L.clearSort}</button>
				</div>
			{/if}
			{#if menuFilters && headCol.filter}
				<div class="hsec">
					<div class="hlabel">{L.filter}</div>
					{#if headCol.filter === 'text'}{@render textCtl(headCol)}
					{:else if headCol.filter === 'number'}{@render numCtl(headCol)}
					{:else}
						<ul class="fmenu inline" aria-label={L.values(headCol.header)}>
							{#each optionsFor(headCol) as opt (opt)}
								<li><Checkbox checked={((filters[headCol.key] as string[] | undefined) ?? []).includes(opt)} onchange={() => togglePick(headCol!.key, opt)}>{opt || L.emptyValue}</Checkbox></li>
							{/each}
						</ul>
					{/if}
					<Button size="sm" variant="minimal" intent="neutral" disabled={!isActive(filters[headCol.key])} onclick={() => setFilter(headCol!.key, undefined)}>{L.clearColumnFilter}</Button>
				</div>
			{/if}
			{#if columnMenu && cols.length > 1}
				<div class="hsec"><button type="button" class="hi" onclick={() => { toggleCol(headCol!.key); headMenu = null; }}><Icon name="minus" />{L.hideColumn}</button></div>
			{/if}
			{#if headItems.length}
				<div class="hsec happ"><Menu items={headItems} label={L.columnMenu(headCol.header)} onclose={() => closeHeadMenu(true)} /></div>
			{/if}
		</div>
	</Popover>
{/if}

{#if ctx}
	<div class="ctxpt" bind:this={ctxAnchor} {@attach cssvars(() => ({ left: `${ctx?.x}px`, top: `${ctx?.y}px` }))} aria-hidden="true"></div>
	{#if ctxAnchor}
		<Popover open={true} fixed anchor={ctxAnchor} onclose={closeRowMenu}>
			<Menu items={ctx.items} label={L.rowActions} autofocus onclose={() => closeRowMenu(true)} />
		</Popover>
	{/if}
{/if}

{#if filterMenu && menuCol}
	<Popover open={true} fixed anchor={filterMenu.el} onclose={() => (filterMenu = null)}>
		<ul class="fmenu" aria-label={L.values(menuCol.header)}>
			{#each optionsFor(menuCol) as opt (opt)}
				<li><Checkbox checked={((filters[menuCol.key] as string[] | undefined) ?? []).includes(opt)} onchange={() => togglePick(menuCol!.key, opt)}>{opt || L.emptyValue}</Checkbox></li>
			{/each}
		</ul>
		<div class="fmfoot"><Button size="sm" variant="minimal" intent="neutral" disabled={!isActive(filters[menuCol.key])} onclick={() => setFilter(menuCol!.key, undefined)}>{L.clear}</Button></div>
	</Popover>
{/if}
{#if editing}
	<span id="{editId}-hint" class="tr-visually-hidden">{L.editHint}</span>
	<span class="tr-visually-hidden" role="status" aria-live="polite">{editNote}</span>
{/if}
</div>

{#snippet label(c: Column<T>)}
	{#if hicon(c)}<span class="hico" title={hlabel(c)} data-kind={!c.icon && c.dataType ? c.dataType : undefined} aria-hidden="true"><Icon name={hicon(c)!} /></span>{/if}
	{#if header}{@render header(c)}{:else}{c.header}{/if}
{/snippet}

<style>
	.bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; min-height: 32px; margin-bottom: 6px; } /* a narrow host or a theme with a larger type scale wraps the buttons instead of pushing the page sideways (#293) */
	.grow { flex: 1; }
	.qs { flex: 0 1 240px; min-width: 140px; }
	.qs :global(.tr-field) { margin: 0; }
	.sel { font-size: var(--tr-text-sm); font-weight: 600; color: var(--tr-primary-text, var(--tr-primary)); min-width: 80px; }
	.rows { font-size: var(--tr-text-sm); color: var(--tr-on-surface-variant); font-variant-numeric: tabular-nums; }
	/* stacked rows (#449): the sort control and the cell labels, shown by the container query in stackSheet */
	.stackbar { display: none; align-items: center; gap: 8px; margin-bottom: 6px; }
	.stklbl { font-size: var(--tr-text-sm); color: var(--tr-on-surface-variant); white-space: nowrap; }
	.stackbar :global(.tr-field) { margin: 0; min-width: 0; flex: 0 1 240px; }
	.stackprobe { position: absolute; top: 0; left: 0; width: 0; height: 0; overflow: hidden; visibility: hidden; pointer-events: none; }
	.slbl { display: none; margin-inline-end: 4px; font-weight: 600; color: var(--tr-on-surface-variant); }
	.colmenu { list-style: none; margin: 0; padding: 8px 12px; display: grid; gap: 4px; white-space: nowrap; }
	thead th.chk, tbody td.chk { width: 40px; padding: 0 0 0 10px; }
	.tr-table-wrap:focus-visible { outline: 2px solid var(--tr-primary); outline-offset: -2px; }
	.tr-table-wrap { position: relative; overflow: auto; padding: 0 var(--tr-table-inset, 0px) var(--tr-table-inset, 0px); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); background: var(--tr-surface); }
	table { table-layout: fixed; border-collapse: separate; border-spacing: 0; font-size: var(--tr-text-md); }
	/* Frozen header */
	.tr-table { --rh: var(--tr-row-h, 32px); position: relative; }
	/* height="fill": take the parent's height; the scroller gets whatever the bar leaves */
	.tr-table[data-fill] { display: flex; flex-direction: column; flex: 1 1 auto; height: 100%; min-height: 0; }
	.tr-table[data-fill] .tr-table-wrap { flex: 1 1 0; min-height: 0; }
	.tr-table[data-fill] .bar { flex: none; }
	/*
	 * height="auto": the whole table (toolbar, scroller and pager) is capped at maxHeight, set on the root (a percentage is set on the scroller, see `cap`). The scroller gives up the room the
	 * toolbar and the pager take (#421: the pager is under the scroller, so it must not push the table past the cap).
	 */
	.tr-table:not([data-fill]) { display: flex; flex-direction: column; }
	.tr-table:not([data-fill]) .tr-table-wrap { flex: 1 1 auto; min-height: 0; }
	.tr-table:not([data-fill]) .bar { flex: none; }
	/* maxHeight="viewport": down to 16px above the bottom of the viewport from the table's top in the page (--vt, measured), at least 240px.
	   Until it is measured (the server's first paint) the top is taken to sit 17rem down, below a page header and a toolbar: the table paints
	   short and grows on hydration rather than painting past the fold and shrinking. */
	.tr-table[data-viewport] { max-height: max(240px, calc(100vh - var(--vt, 17rem) - 16px)); max-height: max(240px, calc(100dvh - var(--vt, 17rem) - 16px)); }
	.probe { position: absolute; width: 0; height: var(--rh); visibility: hidden; pointer-events: none; }
	.ctxpt { position: fixed; width: 0; height: 0; pointer-events: none; }
	thead th {
		position: sticky; top: 0; z-index: 2; height: var(--tr-row-h-head, 28px); padding: 0 8px; text-align: start;
		background: var(--tr-surface-container); border-bottom: 1px solid var(--tr-outline-variant);
		font-family: var(--tr-table-head-font, var(--tr-label-font, inherit)); font-size: var(--tr-table-head-size, var(--tr-label-size, var(--tr-text-sm))); font-weight: var(--tr-table-head-weight, var(--tr-label-weight, 700)); letter-spacing: var(--tr-table-head-tracking, var(--tr-label-tracking, 0.02em)); text-transform: var(--tr-table-head-transform, var(--tr-label-transform, inherit)); color: var(--tr-on-surface-variant);
		white-space: nowrap; overflow: hidden;
	}
	th[data-align='end'], td[data-align='end'] { text-align: end; }
	th[data-align='end'] .hc { justify-content: flex-end; }
	td[data-type='number'], td[data-type='date'], td[data-type='datetime'] { font-variant-numeric: tabular-nums; }
	td[data-type='json'] { font-family: var(--tr-font-mono); font-size: var(--tr-text-sm); }
	.hx { font-weight: 400; letter-spacing: 0; min-width: 0; padding-bottom: 4px; }
	th[data-align='end'] .hx { display: flex; justify-content: flex-end; }
	.hico { display: inline-flex; flex: none; color: var(--tr-on-surface-variant); }
	.hico[data-kind='string'] { color: var(--tr-type-string); } .hico[data-kind='number'] { color: var(--tr-type-number); } .hico[data-kind='boolean'] { color: var(--tr-type-boolean); } .hico[data-kind='datetime'] { color: var(--tr-type-datetime); } .hico[data-kind='geo'] { color: var(--tr-type-geo); } .hico[data-kind='json'] { color: var(--tr-type-json); } .hico[data-kind='ref'] { color: var(--tr-type-ref); } .hico[data-kind='vector'] { color: var(--tr-type-vector); } .hico[data-kind='sensitive'] { color: var(--tr-type-sensitive); }
	.head { display: inline-flex; align-items: center; gap: 4px; padding: 0; border: 0; background: none; color: inherit; font: inherit; letter-spacing: inherit; text-transform: inherit; }
	button.head { cursor: pointer; }
	button.head:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); border-radius: 2px; }
	th[data-sortable='true']:hover { background: var(--tr-surface-container-high); }
	.tr-table-wrap[data-resizing] { user-select: none; -webkit-user-select: none; cursor: col-resize; }
	.grip { --gx: 3px; position: absolute; top: 0; right: 0; bottom: 0; width: 8px; cursor: col-resize; touch-action: none; user-select: none; -webkit-user-select: none; }
	.grip::after { content: ''; position: absolute; top: 6px; bottom: 6px; right: var(--gx); width: 1px; background: var(--tr-outline-variant); }
	.grip:hover::after, .grip:focus-visible::after { width: 2px; background: var(--tr-primary); }
	.grip:focus-visible { outline: 2px solid var(--tr-primary); outline-offset: -2px; border-radius: 2px; }
	/* a finger needs a wider target than a mouse */
	/* ...and its own room: the wider grip must not cover the header label, so a tap on a short label still reaches the sort button */
	@media (pointer: coarse) { .grip { --gx: 11px; width: 24px; } thead th:has(> .grip) { padding-inline-end: 24px; } }

	/* Heading cell: label + (optional) funnel that opens the column menu */
	.hc { display: flex; align-items: center; gap: 2px; min-height: var(--tr-row-h-head, 28px); min-width: 0; }
	.hf { display: inline-grid; place-items: center; flex: none; width: 20px; height: 20px; padding: 0; border: 0; border-radius: var(--tr-radius-sm); background: none; color: var(--tr-on-surface-variant); cursor: pointer; opacity: 0; transition: opacity var(--tr-dur-fast) var(--tr-ease), background-color var(--tr-dur-fast) var(--tr-ease); }
	th:hover .hf, .hf:focus-visible, .hf[data-on='true'], .hf[aria-expanded='true'] { opacity: 1; }
	.hf:hover { background: var(--tr-surface-container-highest); }
	.hf:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	.hf[data-on='true'] { color: var(--tr-primary-text, var(--tr-primary)); background: color-mix(in srgb, var(--tr-primary-container) 70%, transparent); }
	.hmenu { display: grid; min-width: 248px; padding: 2px 0; }
	.hsec { display: grid; gap: 6px; padding: 6px 8px; }
	.hsec + .hsec { border-top: 1px solid var(--tr-outline-variant); }
	.hlabel { font-size: var(--tr-text-xs); font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--tr-on-surface-variant); }
	.hi { display: flex; align-items: center; gap: 8px; width: 100%; height: var(--tr-control-h); padding: 0 8px; border: 0; border-radius: var(--tr-radius-sm); background: none; color: var(--tr-on-surface); font: inherit; text-align: left; cursor: pointer; }
	.hi:hover:not(:disabled), .hi:focus-visible { outline: none; background: var(--tr-surface-container-highest); }
	.hi:disabled { opacity: 0.45; cursor: not-allowed; }
	.hi[data-on='true'] { color: var(--tr-primary-text, var(--tr-primary)); font-weight: 700; }
	.fmenu.inline { padding: 0; max-height: 160px; }
	.hsec.happ { padding: 2px 0; }

	/* Filter row sits under the header, also frozen */
	thead tr.filters th { top: var(--hh, 28px); z-index: 2; height: 34px; padding: 4px 6px; font-weight: 400; background: var(--tr-surface-container-low); overflow: visible; }
	.fi { width: 100%; min-width: 0; height: 24px; padding: 0 6px; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-sm); background: var(--tr-surface); color: var(--tr-on-surface); font: var(--tr-text-sm) var(--tr-font-sans); box-sizing: border-box; }
	.fi::placeholder { color: var(--tr-placeholder); }
	.fi:hover { border-color: var(--tr-outline); }
	.fi:focus-visible { outline: none; border-color: var(--tr-primary); box-shadow: inset 0 -2px 0 var(--tr-primary), var(--tr-focus-ring); }
	.fi[data-on='true'], .range[data-on='true'] .fi { border-color: var(--tr-primary); background: color-mix(in srgb, var(--tr-primary-container) 45%, var(--tr-surface)); }
	.range { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; }
	.fsel { display: flex; align-items: center; justify-content: space-between; gap: 4px; text-align: left; cursor: pointer; }
	.fsel span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.fmenu { list-style: none; margin: 0; padding: 8px 12px; display: grid; gap: 4px; max-height: 240px; overflow: auto; white-space: nowrap; }
	.fmfoot { display: flex; justify-content: flex-end; padding: 4px 8px; border-top: 1px solid var(--tr-outline-variant); }

	/* Every row is exactly --rh tall so the virtual window math is exact */
	tbody tr { height: var(--rh); }
	tbody td { height: var(--rh); box-sizing: border-box; padding: 0 8px; border-bottom: 1px solid var(--tr-row-rule-color, var(--tr-outline-variant)); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	tbody tr.spacer, tbody tr.spacer td { padding: 0; border: 0; pointer-events: none; }
	tbody tr.more td { text-align: center; color: var(--tr-on-surface-variant); border-bottom: 0; }
	tbody tr.more:hover { --rbg: transparent; }
	tbody { transition: opacity var(--tr-dur-fast) var(--tr-ease); }
	table[data-stale] tbody tr:not(.more) { opacity: 0.55; }
	.ld { display: inline-flex; align-items: center; gap: 8px; font-size: var(--tr-text-sm); }
	.cell { display: flex; align-items: center; gap: 4px; min-width: 0; }
	td[data-align='end'] .cell { justify-content: flex-end; }
	/* inline editing: the cell's focus ring, and the editor sized to fit inside the fixed row height */
	tbody td:focus-visible { outline: none; box-shadow: inset 0 0 0 2px var(--tr-primary); }
	tbody td[data-editing] { overflow: visible; padding: 0 2px; }
	.editor { flex: 1; min-width: 0; --tr-control-h: calc(var(--rh) - 4px); --tr-control-h-sm: calc(var(--rh) - 4px); }
	.editor :global(.tr-field) { margin: 0; }
	.twisty { display: inline-grid; place-items: center; flex: none; width: 20px; height: 20px; padding: 0; border: 0; border-radius: var(--tr-radius-sm); background: none; color: var(--tr-on-surface-variant); cursor: pointer; }
	button.twisty:hover { background: var(--tr-surface-container-highest); }

	/* grouping: the header is a full-width row; detail rows grow with their content unless virtual (then exactly one row) */
	tbody tr.group { cursor: pointer; --rbg: var(--tr-surface-container); font-weight: 600; }
	tbody tr.group:hover { --rbg: var(--tr-surface-container-high); }
	tbody tr.group td, tbody tr.detail td { padding-inline: 8px; }
	.gcount { font-weight: 400; font-size: var(--tr-text-sm); color: var(--tr-on-surface-variant); font-variant-numeric: tabular-nums; }
	tbody tr.detail td { height: auto; min-height: var(--rh); white-space: normal; color: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); }
	tbody tr.detail .cell { display: block; }
	.tr-table-wrap[data-virtual='true'] tbody tr.detail td { height: var(--rh); white-space: nowrap; }
	tbody tr.detail:hover { --rbg: transparent; }
	/* span mode: only the group's last row keeps the separator under the spanned cell */
	tbody td[data-gspan]:not([data-gend]) { border-bottom-color: transparent; }

	/* Material tonal hover; active row = left accent bar + soft tonal highlight.
	   A row state sets --rbg and the row's cells paint it (not the row), so a theme can round the band's ends (--tr-row-radius).
	   The row's keyboard ring is an outline: it draws above the painted cells. */
	tbody tr { --rbg: transparent; cursor: default; }
	tbody td { background: var(--rbg); transition: background-color var(--tr-dur-fast) var(--tr-ease); }
	tbody tr:is(:hover, [data-highlighted]) { --rbg: var(--tr-row-hover-bg, var(--tr-surface-container-low)); }
	tbody tr:focus-visible { outline: 2px solid var(--tr-primary); outline-offset: -2px; }
	tbody tr[data-dragging] { opacity: 0.5; }
	tbody tr[data-drop='inside'] { outline: 2px solid var(--tr-primary); outline-offset: -2px; --rbg: color-mix(in srgb, var(--tr-primary-container) 40%, transparent); }
	/* checked rows (selectable): a stronger tint than hover, no accent bar (that marks the single selected row); combines with hover, focus and the selected row */
	tbody tr[data-checked] { --rbg: var(--tr-row-checked-bg, color-mix(in srgb, var(--tr-primary-container) 70%, transparent)); }
	tbody tr[data-checked]:is(:hover, [data-highlighted]) { --rbg: color-mix(in srgb, var(--tr-primary-container) 85%, transparent); }
	tbody tr[data-checked][data-active='true'] { --rbg: color-mix(in srgb, var(--tr-primary-container) 80%, transparent); }
	tbody tr[data-active='true'] { --rbg: var(--tr-row-selected-bg, color-mix(in srgb, var(--tr-primary-container) 55%, transparent)); }
	tbody tr:not(.group, .detail, .more, .spacer):is(:hover, [data-highlighted], [data-active='true'], [data-checked], [data-drop='inside']) > td:first-child { border-start-start-radius: var(--tr-row-radius, 0); border-end-start-radius: var(--tr-row-radius, 0); }
	tbody tr:not(.group, .detail, .more, .spacer):is(:hover, [data-highlighted], [data-active='true'], [data-checked], [data-drop='inside']) > td:last-child { border-start-end-radius: var(--tr-row-radius, 0); border-end-end-radius: var(--tr-row-radius, 0); }
	tbody tr[data-active='true'] td:first-child { box-shadow: var(--tr-row-selected-edge, inset 3px 0 0 var(--tr-primary)); }

	/*
	 * Pinned columns (#436): sticky cells at --pin from their edge (set per cell through the CSSOM, or by the server's first-paint rule). Body
	 * cells sit above the scrolling cells, header cells above both (the header row itself is z-index 2). A body cell paints its row state over
	 * the surface, so it stays opaque in every state. The shadow on a group's inner edge shows only while rows are scrolled under the group.
	 * A sticky cell paints over its row's outline (the keyboard ring, the drop target), so a pinned cell paints its part of the ring itself, as
	 * background layers above its row state. Its box-shadow joins the cell's own focus ring and the edge shadow. The selected row's edge
	 * (--tr-row-selected-edge, which a theme may set to none, so it never goes into that list) is drawn by the first cell's ::before instead.
	 * Pinned cells are never rounded (--tr-row-radius): a rounded corner would cut the opaque background and show the rows scrolled under it.
	 * The scroller isolates its stacking, so these z-indexes stay inside the table. A sticky cell clips (overflow: hidden, as every body cell
	 * does): content a custom cell positions outside its box is cut off.
	 */
	.tr-table-wrap [data-pin] { position: sticky; z-index: 1; }
	.tr-table-wrap thead th[data-pin] { z-index: 3; box-shadow: var(--pin-edge, 0 0 #0000); }
	/* sticky offsets count from the scroller's padding edge: a theme's --tr-table-inset is taken off, so no scrolled cell shows in the gutter beside a group */
	[data-pin='start'] { inset-inline-start: calc(var(--pin, 0px) - var(--tr-table-inset, 0px)); }
	[data-pin='end'] { inset-inline-end: calc(var(--pin, 0px) - var(--tr-table-inset, 0px)); }
	.tr-table-wrap tbody tr > td[data-pin] { background: var(--pin-ring, linear-gradient(#0000, #0000)), linear-gradient(var(--rbg), var(--rbg)), var(--tr-surface); }
	.tr-table-wrap tbody tr > td[data-pin] { box-shadow: var(--pin-cell, 0 0 #0000), var(--pin-edge, 0 0 #0000); }
	.tr-table-wrap[data-pinned] tbody tr > td[data-pin] { border-radius: 0; }
	.tr-table-wrap tbody tr[data-active='true'] > td[data-pin]:first-child::before { content: ''; position: absolute; inset: 0; pointer-events: none; box-shadow: var(--tr-row-selected-edge, inset 3px 0 0 var(--tr-primary)); }
	.tr-table-wrap[data-pinned] { isolation: isolate; --pin-x: 5px; --pin-s: left; --pin-e: right; --pin-shade: rgb(var(--tr-shadow-color) / 0.28); }
	.tr-table-wrap[data-pinned]:dir(rtl) { --pin-x: -5px; --pin-s: right; --pin-e: left; }
	.tr-table-wrap[data-under-start] [data-pin-edge='start'] { --pin-edge: var(--pin-x) 0 6px -5px var(--pin-shade); }
	.tr-table-wrap[data-under-end] [data-pin-edge='end'] { --pin-edge: calc(-1 * var(--pin-x)) 0 6px -5px var(--pin-shade); }
	tbody td[data-pin]:focus-visible { --pin-cell: inset 0 0 0 2px var(--tr-primary); }
	tbody tr:is(:focus-visible, [data-drop='inside']) > td[data-pin] { --pin-ring: linear-gradient(var(--tr-primary), var(--tr-primary)) top / 100% 2px no-repeat, linear-gradient(var(--tr-primary), var(--tr-primary)) bottom / 100% 2px no-repeat; }
	tbody tr:is(:focus-visible, [data-drop='inside']) > td[data-pin]:first-child { --pin-ring: linear-gradient(var(--tr-primary), var(--tr-primary)) top / 100% 2px no-repeat, linear-gradient(var(--tr-primary), var(--tr-primary)) bottom / 100% 2px no-repeat, linear-gradient(var(--tr-primary), var(--tr-primary)) var(--pin-s) / 2px 100% no-repeat; }
	tbody tr:is(:focus-visible, [data-drop='inside']) > td[data-pin]:last-child { --pin-ring: linear-gradient(var(--tr-primary), var(--tr-primary)) top / 100% 2px no-repeat, linear-gradient(var(--tr-primary), var(--tr-primary)) bottom / 100% 2px no-repeat, linear-gradient(var(--tr-primary), var(--tr-primary)) var(--pin-e) / 2px 100% no-repeat; }
	/* a group header spans every column: its label stays in view at the start edge as the rows scroll sideways */
	.tr-table-wrap[data-pinned] tbody tr.group > td { overflow: visible; }
	.tr-table-wrap[data-pinned] tbody tr.group .cell { position: sticky; inset-inline-start: 8px; width: max-content; }
	@media print { .tr-table-wrap [data-pin], .tr-table-wrap[data-pinned] tbody tr.group .cell { position: static; } .tr-table-wrap[data-pinned] { --pin-shade: transparent; } }

	/*
	 * The pager is the table's footer (#421: it used to float over the scroller and cover the last visible rows): joined to the scroller's
	 * bottom edge, in the same outline, on the header's surface, with the page buttons at its end.
	 */
	.tr-table-wrap[data-paged] { border-end-start-radius: 0; border-end-end-radius: 0; }
	.tr-table > :global(.pager) {
		flex: none; justify-content: flex-end; flex-wrap: wrap; min-height: 36px; padding: 2px 6px;
		border: 1px solid var(--tr-outline-variant); border-top: 0; border-radius: 0 0 var(--tr-radius-md) var(--tr-radius-md);
		background: var(--tr-surface-container);
	}
</style>
