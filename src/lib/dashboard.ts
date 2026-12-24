/**
 * Pure helpers behind Dashboard: the serialisable layout type, slot shapes, responsive grid sizing, first-free placement,
 * phone reordering and layout parsing. Nothing here touches the DOM and no function mutates its input.
 */
import { collides, nearestSize, type GridItem, type Size } from './grid-layout.js';
import type { Snippet } from 'svelte';
import type { IconSource } from './types.js';

/** A custom action in a Widget header (an overflow menu item when the widget is narrow). */
export type WidgetAction = { id: string; label: string; icon?: IconSource; disabled?: boolean; onselect: () => void };

/** One widget on the dashboard. Everything here is JSON, so a layout can be saved and restored as is. */
export type DashboardItem = {
	id: string;
	/** The `type` of the registry entry that renders this widget. */
	type: string;
	/** Column of the left edge, in units (unit grid) or slots (preset slots). */
	x: number;
	/** Row of the top edge. */
	y: number;
	/** Width in units or slots. In preset-slots mode it follows `shape`. */
	w: number;
	/** Height in units or slots (the expanded height when `collapsed`). In preset-slots mode it follows `shape`. */
	h: number;
	/** Preset-slots mode: one of the allowed shapes, as `"<w>x<h>"` (`"2x1"` is two slots wide and one tall). */
	shape?: string;
	collapsed?: boolean;
	/** Whatever the widget's own settings editor stores; it must be JSON-serialisable. */
	settings?: unknown;
};

/** What a widget renderer receives: its layout item, and a way to store new (JSON) settings on it. */
export type WidgetContext = { item: DashboardItem; update: (settings: unknown) => void };

/** One entry of a Dashboard's widget registry. */
export type WidgetDef = {
	/** The key layout items refer to. */
	type: string;
	title: string;
	icon?: IconSource;
	/** Shown under the title of the entry in the add menu. */
	description?: string;
	/** The widget body. */
	render: Snippet<[WidgetContext]>;
	/** Unit grid: the size a new widget gets, in units. Defaults to about 320 by 224px. */
	defaultSize?: Size;
	/** Unit grid: the smallest size, in units. */
	minSize?: Size;
	/** Preset slots: the shape a new widget gets, e.g. `"2x1"`. Defaults to the first allowed shape. */
	defaultShape?: string;
	/** Settings a new widget starts with. */
	defaultSettings?: unknown;
	/** A settings editor; its presence adds the settings action. */
	settings?: Snippet<[WidgetContext]>;
	/** Where the settings editor opens. */
	settingsIn?: 'popover' | 'drawer';
	/** Help text or a snippet; its presence adds the help action. */
	help?: string | Snippet;
	subtitle?: string | ((item: DashboardItem) => string | undefined);
	/** Custom header actions. */
	actions?: WidgetAction[] | ((item: DashboardItem) => WidgetAction[]);
	/** Body state: loading, an error message, or empty. Read while rendering, so it can depend on reactive data. */
	status?: (item: DashboardItem) => { loading?: boolean; error?: string | boolean; empty?: boolean | string } | undefined;
	/** Called by the error state's Retry button. */
	onretry?: (item: DashboardItem) => void;
	/** Show the collapse action. Default true. */
	collapsible?: boolean;
	/** Show the fullscreen action. Default false. */
	expandable?: boolean;
	/** Allow removing in edit mode. Default true. */
	removable?: boolean;
};

/** The shapes preset-slots mode allows by default: 1×1, one wide by two tall, and two wide by one tall. */
export const DEFAULT_SHAPES = ['1x1', '1x2', '2x1'];

/** Slot grid per container width: `{ 0: { cols: 2 }, 900: { cols: 4, size: 200 } }`. `size` is the slot height in px. */
export type SlotConfig = Record<number, { cols: number; size?: number }>;

/** Two slot columns, then three, then four, with 180 to 220px tall slots. */
export const DEFAULT_SLOTS: SlotConfig = { 0: { cols: 2, size: 180 }, 720: { cols: 3, size: 200 }, 1000: { cols: 4, size: 220 } };

/** `"2x1"` as a size, or `undefined` when it is not a shape. */
export function parseShape(shape: string | undefined): Size | undefined {
	const m = /^(\d{1,2})x(\d{1,2})$/.exec(shape ?? '');
	return m && +m[1] > 0 && +m[2] > 0 ? { w: +m[1], h: +m[2] } : undefined;
}

/** A size as a shape string. */
export const shapeKey = (s: Size) => `${s.w}x${s.h}`;

/** The valid shapes of a list as sizes, in order and without repeats; `1x1` when none is valid. */
export function shapeSizes(shapes: string[]): Size[] {
	const out: Size[] = [];
	for (const s of shapes) {
		const p = parseShape(s);
		if (p && !out.some((o) => o.w === p.w && o.h === p.h)) out.push(p);
	}
	return out.length ? out : [{ w: 1, h: 1 }];
}

/** Columns of a unit grid: the container width divided by the unit, at least one. An unmeasured (0) width uses `fallback` px. */
export function unitCols(width: number, unit: number, fallback = 960): number {
	return Math.max(1, Math.floor((width > 0 ? width : fallback) / Math.max(1, unit)));
}

/** The slot columns and slot height for a container width: the largest key not above `width` wins (the smallest key below them all). */
export function slotFor(width: number, slots: SlotConfig, fallbackSize = 180): { cols: number; size: number } {
	const keys = Object.keys(slots).map(Number).filter(Number.isFinite).sort((a, b) => a - b);
	const key = [...keys].reverse().find((k) => k <= width) ?? keys[0];
	const s = key === undefined ? undefined : slots[key];
	return { cols: Math.max(1, Math.round(s?.cols ?? 1) || 1), size: Math.max(1, s?.size ?? fallbackSize) };
}

type ToGrid = {
	/** Allowed sizes (preset slots): the item's shape, or its size when it has none, snaps to the nearest one. */
	sizes?: Size[];
	/** Rows a collapsed item occupies (unit grid). */
	collapsedRows?: number;
	/** Smallest size, per item (unit grid). */
	min?: (item: DashboardItem) => Size | undefined;
};

/** The cell rectangle GridLayout lays out for an item. */
export function toGridItem(item: DashboardItem, o: ToGrid = {}): GridItem {
	let { w, h } = item;
	if (o.sizes) {
		const want = parseShape(item.shape) ?? { w, h };
		({ w, h } = nearestSize(o.sizes, want.w, want.h));
	}
	const shrunk = !!(item.collapsed && o.collapsedRows);
	if (shrunk) h = o.collapsedRows!;
	const min = o.sizes ? undefined : o.min?.(item);
	return { id: item.id, x: item.x, y: item.y, w, h, ...(min ? { minW: min.w, minH: shrunk ? 1 : min.h } : {}) };
}

/**
 * Write a settled GridLayout result back into the dashboard items; `before` is what GridLayout was given. A width that was only narrowed to fit fewer columns, and the
 * expanded height of a collapsed item, are kept, so a narrow viewport never shrinks what a wide one would show.
 */
export function fromGrid(items: DashboardItem[], grid: GridItem[], before: GridItem[], cols: number, o: { slots?: boolean; collapsedRows?: number } = {}): DashboardItem[] {
	return items.map((it) => {
		const g = grid.find((i) => i.id === it.id);
		const b = before.find((i) => i.id === it.id);
		if (!g || !b) return it;
		const w = g.w === Math.min(b.w, cols) ? b.w : g.w;
		const h = it.collapsed && o.collapsedRows ? it.h : g.h;
		const out: DashboardItem = { ...it, x: g.x, y: g.y, w, h };
		if (o.slots) out.shape = shapeKey({ w, h });
		return out;
	});
}

/** The first free place of w by h cells, scanning rows top to bottom and columns left to right. */
export function firstFree(items: GridItem[], w: number, h: number, cols: number): { x: number; y: number } {
	const W = Math.max(1, Math.min(w, cols));
	for (let y = 0; ; y++) {
		for (let x = 0; x + W <= cols; x++) {
			const probe: GridItem = { id: '', x, y, w: W, h };
			if (!items.some((i) => collides(probe, i))) return { x, y };
		}
	}
}

/** The smallest unused `type-n` id. */
export function nextId(items: { id: string }[], type: string): string {
	const used = new Set(items.map((i) => i.id));
	let n = 1;
	while (used.has(`${type}-${n}`)) n++;
	return `${type}-${n}`;
}

/** Remove an item. */
export const removeItem = (items: DashboardItem[], id: string) => items.filter((i) => i.id !== id);

/**
 * Move an item one place earlier (`-1`) or later (`1`) in the reading order a single column uses (top to bottom, ties in array order):
 * the two swap rows and array positions. This is the phone reorder, so it never touches columns or sizes.
 */
export function moveBy(items: DashboardItem[], id: string, dir: 1 | -1): DashboardItem[] {
	const order = items.map((it, i) => ({ it, i })).sort((a, b) => a.it.y - b.it.y || a.i - b.i);
	const k = order.findIndex((o) => o.it.id === id);
	const j = k + dir;
	if (k < 0 || j < 0 || j >= order.length) return items;
	const a = order[k], b = order[j];
	const out = items.map((it) => ({ ...it }));
	[out[a.i].y, out[b.i].y] = [b.it.y, a.it.y];
	[out[a.i], out[b.i]] = [out[b.i], out[a.i]];
	return out;
}

const int = (v: unknown, min: number, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.round(v)) : fallback);

/** A layout from untrusted JSON: items with a string `id` and `type` are kept (repeated ids dropped) and their numbers cleaned; anything else is ignored. `undefined` when it is not an array. */
export function parseLayout(raw: unknown): DashboardItem[] | undefined {
	if (!Array.isArray(raw)) return undefined;
	const seen = new Set<string>();
	const out: DashboardItem[] = [];
	for (const r of raw) {
		if (!r || typeof r !== 'object') continue;
		const o = r as Record<string, unknown>;
		if (typeof o.id !== 'string' || typeof o.type !== 'string' || !o.id || seen.has(o.id)) continue;
		seen.add(o.id);
		const item: DashboardItem = { id: o.id, type: o.type, x: int(o.x, 0, 0), y: int(o.y, 0, 0), w: int(o.w, 1, 1), h: int(o.h, 1, 1) };
		if (typeof o.shape === 'string' && parseShape(o.shape)) item.shape = o.shape;
		if (o.collapsed === true) item.collapsed = true;
		if (o.settings !== undefined) item.settings = o.settings;
		out.push(item);
	}
	return out;
}
