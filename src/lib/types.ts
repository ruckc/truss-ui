import type { Snippet } from 'svelte';
import type { IconName, IconDef, IconText } from './icons/paths.js';
import type { DataKind } from './datatypes.js';
import type { TimeValue } from './relativetime.js';
import type { StackRole } from './table-stack.js';

export type Intent = 'primary' | 'secondary' | 'accent' | 'neutral' | 'success' | 'warning' | 'danger';

/**
 * A built-in glyph name, a name registered with `registerIcons` (any string), a custom `{ path, viewBox? }` definition, a text glyph such as an emoji
 * (`{ text: '📜' }`, drawn at icon size, see `IconText`), or a snippet rendering your own icon.
 *
 * Since 1.85.0 the union includes `IconText` (`{ text }`). Code that narrows an `IconSource` by hand (`typeof icon === 'object' ? icon.path : ...`)
 * should check for `'text' in icon` first.
 */
export type IconSource = IconName | (string & {}) | IconDef | IconText | Snippet;

/**
 * A secondary action on a menu row (Archive, Remove): a small icon button at the trailing edge, after `meta` and `shortcut`. It is revealed on row hover and focus (and
 * for the active row) on fine pointers and always visible on coarse pointers (touch). Keyboard: ArrowRight on the item focuses it, ArrowLeft returns, Enter or Space runs it;
 * Delete or Backspace on the item runs it too. It is a separate menu item (a sibling of the row, never nested in it) named `label, item label`, and running it never selects the item.
 */
export type MenuItemAction = {
	icon: IconSource;
	/** The action's name ("Archive"); the accessible name is `Archive, <item label>`. */
	label: string;
	onselect: () => void;
	/** Tint as a destructive action. */
	danger?: boolean;
	/** Keep the menu open after the action runs (default `true`, so several rows can be handled in one visit; focus moves to the next row when this one leaves `items`). `false` closes the menu. */
	keepOpen?: boolean;
};

export type MenuItem = {
	label: string;
	icon?: IconSource;
	disabled?: boolean;
	/**
	 * Short text shown in a tooltip on hover and focus, e.g. why the item is disabled. It is also the item's accessible description.
	 * A disabled item with a `tooltip` stays focusable (`aria-disabled` instead of `disabled`, so arrow keys reach it and the tooltip can show) but does nothing when chosen.
	 */
	tooltip?: string;
	/** Tint as a destructive action. */
	danger?: boolean;
	/** Right-aligned keyboard shortcut, e.g. "mod+k", rendered as keys (a space becomes "then"). For any other trailing text use `meta`. */
	shortcut?: string;
	/** Right-aligned, muted plain text such as a time ("3h ago"), a count or a status. Never rendered as keys; shown before `shortcut` when both are set. Part of the item's accessible name, after the label and description. */
	meta?: string;
	/** When the item last happened (a `Date`, epoch ms or ISO string), shown as a live, right-aligned, narrow relative time ("now", "5m", "3h"), like `ChatSession.time`, and kept current without rebuilding `items`. Order along the row: `meta`, `time`, `shortcut`, then the `action`. The visible text is hidden from assistive tech; the description announces the long relative time ("5 minutes ago") instead, and the title is the absolute time. Server-rendered it shows the absolute UTC time until mounted (see `RelativeTime`). */
	time?: TimeValue;
	/** A muted second line under the label. Part of the item's accessible name, after the label. Long labels and descriptions truncate with an ellipsis so `meta` and `shortcut` stay visible. */
	description?: string;
	/** When set, renders as a checkbox menu item (`role="menuitemcheckbox"`). Choosing it closes the menu unless `keepOpen` is set. */
	checked?: boolean;
	/**
	 * Keep the menu open after this item is chosen, so several checkbox items can be toggled in one visit (a layers menu). `onselect` still runs and focus stays on the item.
	 * Only for items with `onselect`; a link (`href`) or a submenu (`items`) always behaves as before.
	 */
	keepOpen?: boolean;
	/** A secondary action button on the row (see `MenuItemAction`). Not rendered on a disabled item or one with a submenu (`items`). */
	action?: MenuItemAction;
	/** Nested submenu. */
	items?: MenuEntry[];
	/** Renders the item as a real link, so client routers and middle-click / open-in-new-tab work. If `onselect` is also set, a plain click runs it instead of following the link. */
	href?: string;
	/** With `href`: the link's `target`, e.g. `"_blank"` for a new tab (an "Open in Google Maps" item), or a name such as `"docs"` to reuse one tab across clicks. Reuse only works when the destination keeps its window name: sites that sever the opener or reset `window.name` (Cross-Origin-Opener-Policy, as Google Maps does) open a new tab on every click, so use `"_blank"` for those. Any target but `_self` / `_parent` / `_top` opens a new tab and gets an external-link icon and "(opens in new tab)" in its accessible name (`labels.newTab`). */
	target?: string;
	/** With `href`: the link's `rel`. Defaults to `"noopener noreferrer"` when `target` is `"_blank"` only: a named target keeps no default `rel`, because with `noopener` / `noreferrer` Chromium opens a fresh tab on every click instead of reusing the named one. */
	rel?: string;
	onselect?: () => void;
};
/**
 * A person's avatar as data, rendered with Avatar: `name` gives the initials (shown when there is no `src` or it fails to load) and the accessible name.
 * `referrerpolicy` and `crossorigin` go to the `<img>` as they are: `referrerpolicy: 'no-referrer'` for hosts that refuse a picture depending on the
 * `Referer`, such as Google sign-in pictures (`lh3.googleusercontent.com`), which can answer 403.
 */
export type AvatarSource = { name: string; src?: string; referrerpolicy?: ReferrerPolicy; crossorigin?: 'anonymous' | 'use-credentials' };
/**
 * A non-interactive row at the top of a menu (an account menu's avatar, name and email). It is not focusable and arrow-key
 * navigation skips it. `avatar` is an `AvatarSource` (`{ src?, name, referrerpolicy?, crossorigin? }`) rendered with Avatar (initials when there is no
 * `src`) or a snippet for anything else.
 */
export type MenuHeader = { type: 'header'; label: string; description?: string; avatar?: AvatarSource | Snippet };
export type MenuEntry = MenuItem | MenuHeader | { divider: true } | { heading: string };

export type ColumnType = 'text' | 'number' | 'date' | 'datetime' | 'boolean' | 'json';

export type Column<R> = {
	key: keyof R & string;
	header: string;
	/** A glyph rendered inline before the label (a data-type icon, say), on the same line, so the header stays one line tall. Decorative (`aria-hidden`) unless `iconLabel` is set. */
	icon?: IconSource;
	/** Tooltip for `icon`, also exposed as the header's accessible description. It never changes the header's accessible name. */
	iconLabel?: string;
	/** A data kind (`number`, `datetime`, `json`...): shows its glyph, in the type colour, in the header through the `icon` slot (with the kind as `iconLabel`), unless `icon` is set. A `number` or `datetime` kind also end-aligns the column when `type` and `align` are unset. */
	dataType?: DataKind;
	/** Data type: sets default alignment (numbers and dates end-align with tabular figures) and default cell and export formatting. */
	type?: ColumnType;
	/** Overrides the default cell text, and is used for CSV / TSV export. Return plain text. */
	format?: (value: R[keyof R & string], row: R) => string;
	/** Renders this column's cells (badges, links, buttons) and only this column's: every other column keeps its default text, with no fallback branch needed. Wins over the table-level `cell` (which replaces rendering for every column and gets the default `text` to fall back on). Display only: sorting, filtering and export keep using the raw value and `format`. */
	cell?: Snippet<[row: R]>;
	width?: number;
	/** With `DataTable width="fill"`: this column takes a share of the leftover space, in proportion to `flex` (`flex: 2` gets twice the share of `flex: 1`). Without any `flex` column, every column shares the leftover in proportion to its width. Ignored with `width="auto"` and for a column the user resized. A `pinned` column takes a share only when it has `flex`. */
	flex?: number;
	/**
	 * DataTable: keeps the column in view while the table scrolls sideways (#436). `'start'` columns stick to the start edge (the left, or the
	 * right in a right-to-left page) side by side in declaration order, after the `selectable` checkbox column, which then sticks too; `'end'`
	 * columns stick to the end edge, also in declaration order. A subtle shadow marks the inner edge of each group while rows are scrolled under it.
	 * Display order: a pinned column is shown in its group wherever it sits in `columns` (the start group, then the other columns, then the end
	 * group), and the Columns menu, keyboard navigation, copy and export all follow that display order. The tree twisties and indentation, a
	 * function `groupBy` in span mode and row announcements stay on the first visible column in declaration order.
	 * On a narrow table the groups stop sticking rather than cover the other columns: the end group sticks only while both groups (with the
	 * checkbox column) take at most 60% of the table's width, the start group only while it alone does; the order stays the same.
	 * With `width="fill"` a pinned column keeps its width and takes no leftover space unless it has `flex`. A pinned cell clips what a custom
	 * `cell` positions outside it, as every cell does. DataTable has no drag-reordering of columns: a column moves into or out of a group only
	 * when the app changes `pinned` (a Pin entry in `headerMenu`, say).
	 */
	pinned?: 'start' | 'end';
	/** Smallest width in px a resize can reach (default 60). */
	minWidth?: number;
	/** Largest width in px a resize can reach (default unbounded). Exposed as `aria-valuemax` on the resize handle. */
	maxWidth?: number;
	/** Defaults to `end` for number, date and datetime columns. */
	align?: 'start' | 'end';
	/** DataTable: the column starts hidden (the initial `hiddenColumns` when the app does not pass one). The Columns menu (`columnMenu`) can show it. */
	hidden?: boolean;
	sortable?: boolean;
	/** Defaults to true (except the last column). */
	resizable?: boolean;
	/** Adds a filter control to this column when the table is `filterable`. */
	filter?: 'text' | 'select' | 'number';
	/** Choices for `filter: 'select'` (defaults to the distinct values in the data). */
	filterOptions?: string[];
	/**
	 * Makes the column's cells editable in place. Move into a row's cells with the Right Arrow, then press Enter or F2 (or
	 * double-click) to edit; Enter saves, Escape cancels, Tab / Shift+Tab save and move to the next / previous editable cell,
	 * clicking elsewhere saves. A function decides per row. The table reports `oncommit(row, key, value)` and never changes `rows`.
	 * The default editor is an Input, a NumberInput for `type: 'number'` (value `number | null`), or a Select when `options`
	 * (or `filterOptions`) is given. A table-level `editCell` snippet replaces the editor.
	 */
	editable?: boolean | ((row: R) => boolean);
	/** Choices for the Select editor of an editable column: plain strings, or `{ value, label }` pairs. */
	options?: (string | { value: string | number; label?: string })[];
	/**
	 * With `DataTable stackBelow` (and `Table stackBelow`, #449): the column's place in a row's stacked block. `'title'` leads the block,
	 * `'action'` sits at the end of the title line (the row's buttons: one main icon button and a ⋯ `MenuButton`), `'secondary'` (the default)
	 * flows under them, `'hidden'` is not shown while stacked: `display: none`, so it is hidden from screen readers too (the Columns menu
	 * can still show it in the normal table). When no column is the `'title'`, the first visible column that is neither an action nor hidden is.
	 */
	stack?: StackRole;
	/** With `stackBelow`: show the column's header as a small label before the cell's content in the stacked block (it is `aria-hidden`: a screen reader already hears the column header). */
	stackLabel?: boolean;
};

export type ColumnFilters = Record<string, string | string[] | { min?: number; max?: number } | undefined>;
export type SortState = { key: string; dir: 1 | -1 } | null;
/**
 * What a `remote` DataTable asks its data source for (`onquery`, #414): the committed filters, sort and quick search, and the page to show.
 * `page` is 1-based; with `pagination={false}` (a continuous or virtual list) `page` and `pageSize` can be ignored.
 */
export type DataTableQuery = { filters: ColumnFilters; sort: SortState; search: string; page: number; pageSize: number };

export type Option<V extends string | number = string> = {
	value: V;
	label: string;
	icon?: IconSource;
	description?: string;
	disabled?: boolean;
};

/**
 * A labelled set of options (Select, Combobox, MultiSelect). Name the group with `group` (or `label`, the same thing); mix groups and plain
 * options freely in one list. The heading is not selectable and keyboard navigation skips it.
 */
export type OptionGroup<V extends string | number = string> = {
	options: Option<V>[];
	/** Disables every option in the group. */
	disabled?: boolean;
} & ({ group: string; label?: undefined } | { label: string; group?: undefined });

export type DateRange = { start?: string; end?: string };

export type TreeNode = {
	id: string;
	label: string;
	icon?: IconSource;
	disabled?: boolean;
	/** A small badge after the label (a count, a status word). `0` is shown. */
	badge?: string | number;
	/** Muted secondary text after the label. It does not change the row height, and is exposed as the row's accessible description. */
	description?: string;
	/** Opaque payload for your own use. The tree never reads it: callbacks (`onselect`, `onactivate`, `ondrop`, `nodeMenu`, ...) receive the same node object, so `node.data` comes back unchanged. */
	data?: unknown;
	children?: TreeNode[];
	/** With `loadChildren`: marks a node whose children are fetched on first expand. */
	hasChildren?: boolean;
};

/** What an `upload` function may resolve with: nothing (done) or `{ error }` to mark the file failed without throwing. */
export type UploadResult = void | { error: string };

export type UploadItem = {
	id: string;
	file: File;
	status: 'ready' | 'uploading' | 'done' | 'error';
	progress: number;
	error?: string;
};
