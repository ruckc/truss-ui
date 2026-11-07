import type { Snippet } from 'svelte';
import type { IconName, IconDef } from './icons/paths.js';

export type Intent = 'primary' | 'secondary' | 'neutral' | 'success' | 'warning' | 'danger';

/** A built-in glyph name, a custom `{ path, viewBox? }` definition, or a snippet rendering your own icon. */
export type IconSource = IconName | IconDef | Snippet;

export type MenuItem = {
	label: string;
	icon?: IconName;
	disabled?: boolean;
	/** Tint as a destructive action. */
	danger?: boolean;
	/** Right-aligned hint, e.g. "⌘K". Display only. */
	shortcut?: string;
	/** When set, renders as a checkbox menu item. */
	checked?: boolean;
	/** Nested submenu. */
	items?: MenuEntry[];
	/** Renders the item as a real link, so client routers and middle-click / open-in-new-tab work. If `onselect` is also set, a plain click runs it instead of following the link. */
	href?: string;
	onselect?: () => void;
};
export type MenuEntry = MenuItem | { divider: true } | { heading: string };

export type Column<R> = {
	key: keyof R & string;
	header: string;
	width?: number;
	minWidth?: number;
	align?: 'start' | 'end';
	sortable?: boolean;
	/** Defaults to true (except the last column). */
	resizable?: boolean;
	/** Adds a filter control to this column when the table is `filterable`. */
	filter?: 'text' | 'select' | 'number';
	/** Choices for `filter: 'select'` (defaults to the distinct values in the data). */
	filterOptions?: string[];
};

export type ColumnFilters = Record<string, string | string[] | { min?: number; max?: number } | undefined>;
export type SortState = { key: string; dir: 1 | -1 } | null;

export type Option<V extends string | number = string> = {
	value: V;
	label: string;
	icon?: IconName;
	description?: string;
	disabled?: boolean;
};

export type DateRange = { start?: string; end?: string };

export type TreeNode = {
	id: string;
	label: string;
	icon?: IconName;
	disabled?: boolean;
	children?: TreeNode[];
	/** With `loadChildren`: marks a node whose children are fetched on first expand. */
	hasChildren?: boolean;
};

export type UploadItem = {
	id: string;
	file: File;
	status: 'ready' | 'uploading' | 'done' | 'error';
	progress: number;
	error?: string;
};
