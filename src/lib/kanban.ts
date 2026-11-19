// Pure helpers behind KanbanBoard: moving a card between columns, WIP limits and the keyboard's target slots.

export interface KanbanColumn<T = unknown> {
	/** Stable id of the column. */
	id: string;
	title: string;
	/** The cards, top to bottom. */
	items: T[];
	/** Work-in-progress limit: the most cards the column should hold. */
	limit?: number;
}

/** A card move, as `onmove` and `canMove` receive it. `toIndex` is the card's index in the target column after the move. */
export interface KanbanMove<T = unknown> {
	item: T;
	key: string;
	from: string;
	to: string;
	fromIndex: number;
	toIndex: number;
}

export type WipState = 'none' | 'ok' | 'full' | 'over';

/** `none` without a limit, `ok` below it, `full` at it, `over` above it. */
export function wipState(count: number, limit?: number): WipState {
	if (limit == null) return 'none';
	return count > limit ? 'over' : count === limit ? 'full' : 'ok';
}

/** Where a card is: its column's index and its index in that column; null when it is not on the board. */
export function findCard<T>(columns: KanbanColumn<T>[], key: string, getKey: (item: T) => string): { col: number; index: number } | null {
	for (let c = 0; c < columns.length; c++) {
		const index = columns[c].items.findIndex((it) => getKey(it) === key);
		if (index >= 0) return { col: c, index };
	}
	return null;
}

/**
 * Move a card to the slot `slot` of column `to` (a slot is the gap before card `slot`, counted in the column as it is now: 0 is the top, `items.length` the bottom).
 * Returns the new columns (the input is not changed) and the move, or null when the card or column is unknown or the card would stay where it is.
 */
export function moveCard<T>(columns: KanbanColumn<T>[], key: string, to: string, slot: number, getKey: (item: T) => string): { columns: KanbanColumn<T>[]; move: KanbanMove<T> } | null {
	const at = findCard(columns, key, getKey);
	const target = columns.findIndex((c) => c.id === to);
	if (!at || target < 0) return null;
	const src = columns[at.col];
	const item = src.items[at.index];
	let toIndex = Math.max(0, Math.min(columns[target].items.length, slot));
	if (target === at.col && toIndex > at.index) toIndex--; // removing the card shifts the slots below it up
	if (target === at.col && toIndex === at.index) return null;
	const next = columns.map((c) => ({ ...c, items: c.items.slice() }));
	next[at.col].items.splice(at.index, 1);
	next[target].items.splice(toIndex, 0, item);
	return { columns: next, move: { item, key, from: src.id, to, fromIndex: at.index, toIndex } };
}

/** Would `moveCard` put one more card in a column that is already at its limit? (Reordering inside a column never does.) */
export function blockedByLimit<T>(columns: KanbanColumn<T>[], key: string, to: string, getKey: (item: T) => string): boolean {
	const at = findCard(columns, key, getKey);
	const target = columns.find((c) => c.id === to);
	return !!at && !!target && target.limit != null && columns[at.col].id !== to && target.items.length >= target.limit;
}

/** The insertion slot for a pointer at `y` among cards whose vertical middles are `mids` (top to bottom). */
export function slotAt(mids: number[], y: number): number {
	let n = 0;
	while (n < mids.length && mids[n] < y) n++;
	return n;
}
