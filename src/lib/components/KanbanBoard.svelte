<script module lang="ts">
	export type KanbanBoardLabels = {
		/** Accessible name of the board (when `label` is not given). */
		board: string;
		/** Keyboard help, read with every card. */
		hint: string;
		/** Accessible name of a column's fold button when the column is open. */
		collapse: (title: string) => string;
		/** Accessible name of a column's fold button when the column is folded. */
		expand: (title: string) => string;
		/** Screen-reader text of a column's card count, with its limit (work in progress) when it has one. */
		count: (n: number, limit?: number) => string;
		/** Text of an empty column. */
		noCards: string;
		/** Announcement after a card moved; position and total are 1-based. */
		moved: (name: string, column: string, position: number, total: number) => string;
		/** Announcement when a move is refused; `limit` is set when the column is at its limit. */
		cannotMove: (name: string, column: string, limit?: number) => string;
		/** Announcement after a card was cut (Ctrl+X). */
		cut: (name: string) => string;
		/** Announcement after a paste that changed nothing. */
		stays: (name: string) => string;
		/** Announcement after Escape cleared the cut card. */
		cutCancelled: string;
		/** Announcement after a pointer drag was cancelled. */
		moveCancelled: string;
	};
	const DEFAULTS: KanbanBoardLabels = {
		board: 'Board',
		hint: 'Control X cuts a card, Control V pastes it before the focused card. Alt with the arrow keys moves it.',
		collapse: (title) => `Collapse ${title}`,
		expand: (title) => `Expand ${title}`,
		count: (n, limit) => `${n} ${n === 1 ? 'card' : 'cards'}${limit != null ? `, limit ${limit}${n > limit ? ', over the limit' : n === limit ? ', at the limit' : ''}` : ''}`,
		noCards: 'No cards',
		moved: (name, column, position, total) => `Moved ${name} to ${column}, position ${position} of ${total}`,
		cannotMove: (name, column, limit) => `Cannot move ${name} to ${column}${limit !== undefined ? `, it is at its limit of ${limit}` : ''}`,
		cut: (name) => `${name} cut. Move to a card or a column button and press Control V to move it there.`,
		stays: (name) => `${name} stays where it is`,
		cutCancelled: 'Cut cancelled',
		moveCancelled: 'Move cancelled'
	};
</script>

<script lang="ts" generics="T">
	import { tick, type Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import Icon from '../icons/Icon.svelte';
	import { useLabels } from '../labels.js';
	import { consumeEscape } from '../popover.js';
	import { announce, cutPayload, clearCut, peekCut, registerDropZone, startPayloadDrag, type DragPayload, type DropHit } from '../dnd.js';
	import { blockedByLimit, findCard, moveCard, slotAt, wipState, type KanbanColumn, type KanbanMove } from '../kanban.js';

	/**
	 * A board of columns of cards. Drag a card (mouse, pen, or the grip on a touch screen) to another column or to another place in its own column;
	 * on the keyboard, Ctrl+X cuts the focused card and Ctrl+V pastes it before the focused card (Shift+Ctrl+V after it) or, from a column's collapse button, at the end of that column,
	 * and Alt+Arrow moves it one step (Up / Down within the column, Left / Right to the neighbouring column). Plain arrows move focus between cards.
	 * Every move is announced.
	 *
	 * The data is bindable: a move writes a new `columns` array (the cards themselves are not copied) and calls `onmove`.
	 * A column's `limit` is a work-in-progress limit: the header shows `count/limit` and turns warning at the limit and danger above it. It is advisory unless `strictLimits` refuses
	 * moves into a full column. `canMove` vetoes a single move. Columns collapse to a narrow rail (`collapsed` holds their ids; bindable); a collapsed column still accepts drops, at its end.
	 * The board scrolls horizontally when its columns do not fit; give it a height (`style` or `class`) to make the columns scroll inside it.
	 */
	let {
		columns = $bindable(),
		collapsed = $bindable([]),
		getKey = (item: T) => String((item as { id?: unknown } | null)?.id ?? item),
		getLabel = (item: T) => String((item as { label?: unknown; title?: unknown; name?: unknown } | null)?.label ?? (item as { title?: unknown } | null)?.title ?? (item as { name?: unknown } | null)?.name ?? getKey(item)),
		card,
		column,
		empty,
		draggable = true,
		collapsible = true,
		strictLimits = false,
		canMove,
		onmove,
		label,
		labels,
		class: klass = '',
		...rest
	}: {
		/** The columns and their cards, left to right. Bindable: a move replaces the array. */
		columns: KanbanColumn<T>[];
		/** Ids of the collapsed columns. Bindable. */
		collapsed?: string[];
		/** A stable key per card. Default: `item.id`, else `String(item)`. */
		getKey?: (item: T) => string;
		/** The card's name in announcements and the default card. Default: `item.label`, else `item.title`, else `item.name`, else the key. */
		getLabel?: (item: T) => string;
		/** The card's content. Buttons and links inside it stay clickable (pressing them never starts a drag). */
		card?: Snippet<[item: T, column: KanbanColumn<T>]>;
		/** The column's title area (replaces the title text; the count and collapse button stay). */
		column?: Snippet<[column: KanbanColumn<T>]>;
		/** What an empty column shows. */
		empty?: Snippet<[column: KanbanColumn<T>]>;
		/** Allow moving cards (drag, Ctrl+X / Ctrl+V and Alt+Arrow). */
		draggable?: boolean;
		/** Show a collapse button on each column. */
		collapsible?: boolean;
		/** Refuse a move into a column that is already at its `limit` (reordering inside it is always fine). */
		strictLimits?: boolean;
		/** Return `false` to refuse a move. Called for every drop target the pointer passes over, so keep it cheap and free of side effects. */
		canMove?: (move: KanbanMove<T>) => boolean;
		/** A card was moved: `{ item, key, from, to, fromIndex, toIndex }`. `columns` already holds the result. */
		onmove?: (move: KanbanMove<T>) => void;
		/** The board's accessible name. */
		label?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<KanbanBoardLabels>;
		class?: string;
	} & Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'class' | 'onkeydown' | 'onpointerdown' | 'role'> = $props();

	const L = useLabels('KanbanBoard', DEFAULTS, () => labels);
	const uid = $props.id();
	const me = {}; // this board's identity as a drag source
	let root = $state<HTMLDivElement>();
	let dragKey = $state<string | null>(null);
	let cutKey = $state<string | null>(null);
	let over = $state<{ col: string; slot: number } | null>(null);
	let focusKey = $state<string | null>(null);
	let stop: (() => void) | undefined;

	const folded = $derived(new Set(collapsible ? collapsed : []));
	const rovingKey = $derived.by(() => {
		const keys = columns.flatMap((c) => (folded.has(c.id) ? [] : c.items.map(getKey)));
		return focusKey != null && keys.includes(focusKey) ? focusKey : keys[0];
	});
	const colOf = (id: string) => columns.find((c) => c.id === id)!;
	const labelOf = (key: string) => { const at = findCard(columns, key, getKey)!; return getLabel(columns[at.col].items[at.index]); };
	const cardEl = (key: string) => root?.querySelector<HTMLElement>(`li[data-key="${CSS.escape(key)}"]`);

	function toggle(id: string) {
		collapsed = folded.has(id) ? collapsed.filter((c) => c !== id) : [...collapsed, id];
	}

	/** The result of moving `key` to `slot` of column `to`: the move to apply, a refusal, or null when nothing would change. */
	function plan(key: string, to: string, slot: number) {
		const r = moveCard(columns, key, to, slot, getKey);
		if (!r) return null;
		if (strictLimits && blockedByLimit(columns, key, to, getKey)) return 'limit' as const;
		if (canMove?.(r.move) === false) return 'veto' as const;
		return r;
	}
	function commit(key: string, to: string, slot: number, refocus = false) {
		const r = plan(key, to, slot);
		if (!r) return;
		const target = colOf(to);
		if (r === 'limit' || r === 'veto') { announce(L.cannotMove(labelOf(key), target.title, r === 'limit' ? target.limit : undefined)); return; }
		const name = getLabel(r.move.item);
		columns = r.columns;
		onmove?.(r.move);
		announce(L.moved(name, target.title, r.move.toIndex + 1, target.items.length + (r.move.from === to ? 0 : 1)));
		if (refocus) { focusKey = key; tick().then(() => cardEl(key)?.focus()); }
	}

	// ---------- pointer drag
	function onDown(e: PointerEvent) {
		const t = e.target as Element;
		const li = t.closest<HTMLElement>('li[data-key]');
		if (!draggable || !li || t.closest('a, button, input, select, textarea, summary, [data-no-drag]')) return;
		if (e.pointerType === 'touch' && !t.closest('.grip')) return; // a touch on the card pans the board; the grip drags
		const key = li.dataset.key!;
		stop?.();
		stop = startPayloadDrag(e, {
			source: me,
			target: li,
			payload: () => {
				const at = findCard(columns, key, getKey);
				return at ? { type: 'truss/kanban-card', items: [columns[at.col].items[at.index]], label: getLabel(columns[at.col].items[at.index]) } : null;
			},
			onstart: () => (dragKey = key),
			onmove: (ev) => {
				const r = root!.getBoundingClientRect(); // edge auto-scroll
				if (ev.clientX < r.left + 32) root!.scrollLeft -= 14;
				else if (ev.clientX > r.right - 32) root!.scrollLeft += 14;
			},
			onend: (_, cancelled) => {
				stop = undefined;
				dragKey = null;
				over = null;
				if (cancelled) announce(L.moveCancelled);
			}
		});
	}
	$effect(() => () => stop?.());

	$effect(() => {
		const el = root;
		if (!el || !draggable) return;
		return registerDropZone({
			el,
			hit(_x, y, under, _payload, source): (DropHit & { col: string; slot: number }) | null {
				const sec = under.closest<HTMLElement>('[data-col]');
				if (source !== me || !dragKey || !sec || !el.contains(sec)) return null;
				const col = sec.dataset.col!;
				const mids = [...sec.querySelectorAll<HTMLElement>('li[data-key]')].map((li) => { const r = li.getBoundingClientRect(); return r.top + r.height / 2; });
				const slot = folded.has(col) ? colOf(col).items.length : slotAt(mids, y);
				const r = plan(dragKey, col, slot);
				return r && typeof r === 'object' ? { key: `${col}:${slot}`, position: 'before', col, slot } : null;
			},
			indicate: (h) => (over = h ? { col: h.col, slot: h.slot } : null),
			drop: (_p, h) => commit(dragKey!, h.col, h.slot)
		});
	});

	// ---------- keyboard
	function cut(key: string) {
		const at = findCard(columns, key, getKey)!;
		const item = columns[at.col].items[at.index];
		cutKey = key;
		cutPayload({ type: 'truss/kanban-card', items: [item], label: getLabel(item) }, me, () => (cutKey = null));
		announce(L.cut(getLabel(item)));
	}
	function paste(to: string, slot: number) {
		const c = peekCut();
		if (c?.source !== me || !cutKey || !findCard(columns, cutKey, getKey)) return;
		const key = cutKey;
		clearCut();
		if (plan(key, to, slot)) commit(key, to, slot, true);
		else announce(L.stays(labelOf(key)));
	}
	/** Focus a card by its place on the board. */
	function focusAt(col: number, index: number) {
		const c = columns[col];
		if (c && !folded.has(c.id) && c.items.length) { const k = getKey(c.items[Math.max(0, Math.min(c.items.length - 1, index))]); focusKey = k; cardEl(k)?.focus(); return true; }
		return false;
	}
	function onKey(e: KeyboardEvent) {
		const t = e.target as HTMLElement;
		const sec = t.closest<HTMLElement>('[data-col]');
		if (!sec) return;
		const mod = e.ctrlKey || e.metaKey;
		const k = e.key.toLowerCase();
		if (e.key === 'Escape' && cutKey) { consumeEscape(e); clearCut(); announce(L.cutCancelled); return; }
		if (!t.matches('li[data-key]')) {
			// a column's own button: paste at the end of the column
			if (draggable && mod && k === 'v' && t.closest('header')) { e.preventDefault(); paste(sec.dataset.col!, colOf(sec.dataset.col!).items.length); }
			return;
		}
		const key = t.dataset.key!;
		const { col, index } = findCard(columns, key, getKey)!;
		const len = columns[col].items.length;
		if (draggable && mod && !e.shiftKey && !e.altKey && k === 'x') { e.preventDefault(); cut(key); }
		else if (draggable && mod && !e.altKey && k === 'v') { e.preventDefault(); paste(columns[col].id, index + (e.shiftKey ? 1 : 0)); }
		else if (draggable && e.altKey && !mod && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); commit(key, columns[col].id, e.key === 'ArrowUp' ? index - 1 : index + 2, true); }
		else if (draggable && e.altKey && !mod && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
			e.preventDefault();
			const to = columns[col + (e.key === 'ArrowLeft' ? -1 : 1)];
			if (to) commit(key, to.id, folded.has(to.id) ? to.items.length : Math.min(index, to.items.length), true);
		}
		else if (e.altKey || mod || e.shiftKey) return;
		else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); focusAt(col, index + (e.key === 'ArrowUp' ? -1 : 1)); }
		else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); focusAt(col, e.key === 'Home' ? 0 : len - 1); }
		else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
			e.preventDefault();
			const step = e.key === 'ArrowLeft' ? -1 : 1;
			for (let c = col + step; c >= 0 && c < columns.length; c += step) if (focusAt(c, index)) break; // skips empty and collapsed columns
		}
	}
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div {...rest} class="kb {klass}" role="group" aria-label={label ?? L.board} bind:this={root} onkeydown={onKey} onpointerdown={onDown} data-dragging={dragKey != null}>
	{#if draggable}<p id="{uid}-help" class="tr-visually-hidden">{L.hint}</p>{/if}
	{#each columns as col, ci (col.id)}
		{const closed = $derived(folded.has(col.id))}
		{const n = $derived(col.items.length)}
		<section class="col" data-col={col.id} data-collapsed={closed} data-wip={wipState(n, col.limit)} data-drop={over?.col === col.id} aria-labelledby="{uid}-h{ci}">
			<header>
				<h3 id="{uid}-h{ci}">{#if column}{@render column(col)}{:else}{col.title}{/if}</h3>
				<span class="count">
					<span aria-hidden="true">{col.limit != null ? `${n}/${col.limit}` : n}</span>
					<span class="tr-visually-hidden">{L.count(n, col.limit)}</span>
				</span>
				{#if collapsible}
					<button type="button" class="fold" aria-expanded={!closed} aria-label={(closed ? L.expand : L.collapse)(col.title)} onclick={() => toggle(col.id)}><Icon name={closed ? 'chevron-right' : 'chevron-down'} /></button>
				{/if}
			</header>
			{#if !closed}
				{#if n}
					<ul>
						{#each col.items as it, i (getKey(it))}
							{const key = $derived(getKey(it))}
							<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
							<li
								data-key={key} tabindex={key === rovingKey ? 0 : -1} data-dragging={key === dragKey} data-cut={key === cutKey}
								data-drop={over?.col === col.id && over.slot === i ? 'before' : over?.col === col.id && over.slot === n && i === n - 1 ? 'after' : undefined}
								aria-describedby={draggable ? `${uid}-help` : undefined} onfocus={() => (focusKey = key)}
							>
								{#if card}{@render card(it, col)}{:else}<span class="body">{getLabel(it)}</span>{/if}
								{#if draggable}<span class="grip" aria-hidden="true"><Icon name="grip" /></span>{/if}
							</li>
						{/each}
					</ul>
				{:else}
					<div class="empty">{#if empty}{@render empty(col)}{:else}{L.noCards}{/if}</div>
				{/if}
			{/if}
		</section>
	{/each}
</div>

<style>
	.kb { display: flex; align-items: flex-start; gap: var(--tr-space-3); overflow-x: auto; padding-block-end: var(--tr-space-2); scroll-snap-type: x proximity; font: var(--tr-text-md) var(--tr-font-sans); color: var(--tr-on-surface); }
	.col { flex: 1 0 min(240px, 85%); max-width: 380px; min-width: 0; max-height: 100%; display: flex; flex-direction: column; scroll-snap-align: start; background: var(--tr-surface-container); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); padding: var(--tr-space-2); }
	.col[data-drop='true'] { border-color: var(--tr-primary); }
	header { display: flex; align-items: center; gap: var(--tr-space-2); padding: 2px 4px var(--tr-space-2); }
	h3 { flex: 1; min-width: 0; margin: 0; font-size: var(--tr-text-sm); font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.count { flex: none; padding: 0 8px; border-radius: var(--tr-radius-pill); background: var(--tr-surface-container-highest); color: var(--tr-on-surface-variant); font-size: var(--tr-text-xs); font-variant-numeric: tabular-nums; }
	.col[data-wip='full'] .count { background: var(--tr-warning-container); color: var(--tr-on-warning-container); }
	.col[data-wip='over'] .count { background: var(--tr-danger-container); color: var(--tr-on-danger-container); }
	.fold { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 24px; height: 24px; padding: 0; border: 0; border-radius: var(--tr-radius-sm); background: none; color: var(--tr-on-surface-variant); cursor: pointer; }
	.fold:hover { background: var(--tr-surface-container-highest); color: var(--tr-on-surface); }
	.fold:focus-visible, li:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	ul { list-style: none; margin: 0; padding: 2px; display: flex; flex-direction: column; gap: var(--tr-space-2); overflow-y: auto; min-height: 0; }
	li { position: relative; padding: var(--tr-space-2) var(--tr-space-3); padding-inline-end: 22px; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-sm); background: var(--tr-surface); box-shadow: var(--tr-elevation-1); user-select: none; cursor: grab; }
	li[data-dragging='true'] { opacity: 0.45; }
	li[data-cut='true'] { opacity: 0.6; border-style: dashed; }
	li[data-drop='before'] { box-shadow: 0 -3px 0 -1px var(--tr-primary), var(--tr-elevation-1); }
	li[data-drop='after'] { box-shadow: 0 3px 0 -1px var(--tr-primary), var(--tr-elevation-1); }
	.kb[data-dragging='true'] { scroll-snap-type: none; }
	.kb[data-dragging='true'] li { cursor: grabbing; }
	.grip { position: absolute; inset-block-start: 6px; inset-inline-end: 4px; display: none; color: var(--tr-on-surface-variant); touch-action: none; }
	@media (pointer: coarse) { .grip { display: inline-flex; width: 18px; height: 28px; align-items: center; } }
	.empty { padding: var(--tr-space-3); border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-sm); color: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); text-align: center; }
	.col[data-collapsed='true'] { flex: 0 0 auto; width: 44px; align-items: center; }
	.col[data-collapsed='true'] header { flex-direction: column; padding-inline: 0; }
	.col[data-collapsed='true'] h3 { flex: none; writing-mode: vertical-rl; max-height: 160px; }
</style>
