<script module lang="ts">
	export type ReorderListLabels = {
		/** Accessible name of the list (when `label` is not given). */
		items: string;
		/** Accessible name of a row's "move up" button. */
		moveUp: (name: string) => string;
		/** Accessible name of a row's "move down" button. */
		moveDown: (name: string) => string;
		/** Screen-reader announcement after a row moved; positions are 1-based. */
		moved: (name: string, position: number, total: number) => string;
	};
	const DEFAULTS: ReorderListLabels = {
		items: 'Items',
		moveUp: (name) => `Move ${name} up`,
		moveDown: (name) => `Move ${name} down`,
		moved: (name, position, total) => `${name}, moved to position ${position} of ${total}`
	};
</script>

<script lang="ts" generics="T">
	import { tick, type Snippet } from 'svelte';
	import { startDrag } from '../drag.js';
	import type { HTMLAttributes } from 'svelte/elements';
	import Icon from '../icons/Icon.svelte';
	import { useLabels } from '../labels.js';

	/**
	 * A list of rows that can be picked and reordered: a pick button per row (the selected row has `aria-current="true"`), optional
	 * move up / move down buttons, a drag handle, and Alt+Up / Alt+Down on the focused row. Every move is announced in a live region.
	 *
	 * It is controlled: it never changes `items`. Apply the move in `onreorder(from, to)` (indexes into `items`; `to` is the row's new index).
	 * Rows are keyed by `getKey` (default `item.id`, else the item itself). The arrow keys move focus between rows.
	 *
	 * With `reorderable={false}` it is a plain selectable list (a conversation list, a file list): no grip, move buttons, Alt+Arrow keys or live region.
	 * Without an `item` snippet each row shows `getLabel`, then `getDescription` under it and `getMeta` at the end, all truncating with an ellipsis.
	 * `actions` adds trailing buttons per row (delete, rename). They sit beside the pick button, never inside it, so they are separate Tab stops
	 * and a click on one never selects the row. Give each an accessible name that includes the row, e.g. `aria-label={`Delete ${getLabel(it)}`}`.
	 * `actionsOn="hover"` shows them only while the row is hovered or focused on a mouse; touch screens and keyboard focus always see them.
	 */
	let {
		items,
		selected = $bindable(),
		getKey = (item: T) => String((item as { id?: unknown } | null)?.id ?? item),
		getLabel = (item: T) => String((item as { label?: unknown; name?: unknown } | null)?.label ?? (item as { name?: unknown } | null)?.name ?? getKey(item)),
		item: row,
		actions,
		getDescription,
		getMeta,
		reorderable = true,
		actionsOn = 'always',
		onreorder,
		onselect,
		buttons = true,
		handles = true,
		label,
		labels,
		class: klass = '',
		...rest
	}: {
		/** The rows, in order. */
		items: T[];
		/** The key of the selected row (`aria-current="true"`). Bindable. */
		selected?: string;
		/** A stable key per item. Default: `item.id`, else `String(item)`. */
		getKey?: (item: T) => string;
		/** The row's name in announcements and button labels. Default: `item.label`, else `item.name`, else the key. */
		getLabel?: (item: T) => string;
		/** Row content, inside the pick button. Do not put buttons or links in it: it is inside a button. Default: the label, description and meta. */
		item?: Snippet<[item: T, index: number]>;
		/** Trailing buttons per row, outside the pick button (so a click never selects). Name each one after the row. */
		actions?: Snippet<[item: T, index: number]>;
		/** Secondary text under the label (default rows only). Truncates. */
		getDescription?: (item: T) => string | undefined;
		/** Short text at the end of the row, before the actions (default rows only), e.g. the last activity. */
		getMeta?: (item: T) => string | undefined;
		/** Allow reordering: grip, move buttons, Alt+Arrow keys and `onreorder`. `false` makes a plain selectable list. */
		reorderable?: boolean;
		/** `hover`: on a mouse the actions show only while the row is hovered or focused (touch and keyboard focus always show them). */
		actionsOn?: 'always' | 'hover';
		/** The user moved a row (Alt+Up / Alt+Down, a move button, or a drag). Apply it to your array. */
		onreorder?: (from: number, to: number) => void;
		/** The user picked a row (click, Enter / Space). Not called for programmatic changes to `selected`. */
		onselect?: (key: string, item: T) => void;
		/** Show move up / move down buttons on each row. */
		buttons?: boolean;
		/** Show a drag handle on each row. */
		handles?: boolean;
		/** The list's accessible name. */
		label?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<ReorderListLabels>;
		class?: string;
	} & Omit<HTMLAttributes<HTMLUListElement>, 'children' | 'class' | 'onselect'> = $props();

	const L = useLabels('ReorderList', DEFAULTS, () => labels);
	let list = $state<HTMLUListElement>();
	let announcement = $state('');
	let drag = $state<{ from: number; ins: number } | null>(null);

	const pickEl = (key: string) => list?.querySelector<HTMLElement>(`[data-pick="${CSS.escape(key)}"]`);

	function pick(it: T) {
		const key = getKey(it);
		selected = key;
		onselect?.(key, it);
	}

	function move(from: number, to: number, refocus: string | null) {
		to = Math.max(0, Math.min(items.length - 1, to));
		if (from === to) return;
		const it = items[from];
		announcement = L.moved(getLabel(it), to + 1, items.length);
		onreorder?.(from, to);
		if (refocus) tick().then(() => pickEl(refocus)?.focus());
	}

	function onKey(e: KeyboardEvent) {
		const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-pick]');
		if (!btn) return;
		const i = items.findIndex((it) => getKey(it) === btn.dataset.pick);
		if (reorderable && e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
			e.preventDefault();
			move(i, i + (e.key === 'ArrowUp' ? -1 : 1), btn.dataset.pick!);
		} else if (!e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
			e.preventDefault();
			const to = items[i + (e.key === 'ArrowUp' ? -1 : 1)];
			if (to) pickEl(getKey(to))?.focus();
		}
	}

	let stop: (() => void) | undefined;
	$effect(() => () => stop?.());
	function onHandleDown(e: PointerEvent, from: number) {
		stop = startDrag(e, { threshold: 4, cursor: 'grabbing', move: (ev) => onPointerMove(ev, from), end: endPointer });
	}
	function onPointerMove(e: PointerEvent, from: number) {
		const mids = [...list!.querySelectorAll<HTMLElement>(':scope > li')].map((n) => { const r = n.getBoundingClientRect(); return r.top + r.height / 2; });
		drag = { from, ins: mids.filter((m) => m < e.clientY).length };
	}
	function endPointer(_: PointerEvent, cancelled: boolean) {
		stop = undefined;
		if (!cancelled && drag) {
			const to = drag.from < drag.ins ? drag.ins - 1 : drag.ins;
			move(drag.from, to, null);
		}
		drag = null;
	}
</script>

<ul {...rest} class="reorder {klass}" aria-label={label ?? L.items} bind:this={list} onkeydown={onKey}>
	{#each items as it, i (getKey(it))}
		{const key = $derived(getKey(it))}
		<li data-selected={key === selected} data-actions={actions ? actionsOn : undefined} data-dragging={drag?.from === i} data-drop={drag && drag.ins === i ? 'before' : drag && drag.ins === items.length && i === items.length - 1 ? 'after' : undefined}>
			{#if reorderable && handles}<span class="grip" aria-hidden="true" onpointerdown={(e) => onHandleDown(e, i)}><Icon name="grip" /></span>{/if}
			<button type="button" class="pick" data-pick={key} aria-current={key === selected ? 'true' : undefined} aria-keyshortcuts={reorderable ? 'Alt+ArrowUp Alt+ArrowDown' : undefined} onclick={() => pick(it)}>
				{#if row}{@render row(it, i)}{:else}
					{const desc = $derived(getDescription?.(it))}
					{const meta = $derived(getMeta?.(it))}
					<span class="text"><span class="lbl">{getLabel(it)}</span>{#if desc}<span class="desc">{desc}</span>{/if}</span>
					{#if meta}<span class="meta">{meta}</span>{/if}
				{/if}
			</button>
			{#if actions}<span class="acts">{@render actions(it, i)}</span>{/if}
			{#if reorderable && buttons}
				<button type="button" class="mv" aria-label={L.moveUp(getLabel(it))} disabled={i === 0} onclick={() => move(i, i - 1, null)}><Icon name="chevron-up" /></button>
				<button type="button" class="mv" aria-label={L.moveDown(getLabel(it))} disabled={i === items.length - 1} onclick={() => move(i, i + 1, null)}><Icon name="chevron-down" /></button>
			{/if}
		</li>
	{/each}
</ul>
{#if reorderable}<div class="tr-visually-hidden" role="status" aria-live="polite">{announcement}</div>{/if}

<style>
	.reorder { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; user-select: none; }
	li { position: relative; display: flex; align-items: center; gap: 2px; border-radius: var(--tr-radius-sm); }
	li[data-selected='true'] { background: var(--tr-primary-container); color: var(--tr-on-primary-container); }
	li[data-dragging='true'] { opacity: 0.55; }
	li[data-drop='before'] { box-shadow: inset 0 2px 0 var(--tr-primary); }
	li[data-drop='after'] { box-shadow: inset 0 -2px 0 var(--tr-primary); }
	.pick {
		flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px; min-height: var(--tr-row-h, 32px); padding: 0 8px; border: 0; border-radius: var(--tr-radius-sm); background: none;
		color: inherit; font: var(--tr-text-md) var(--tr-font-sans); text-align: start; cursor: pointer;
	}
	li:not([data-selected='true']) .pick:hover { background: var(--tr-surface-container-high); }
	.text { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; }
	.lbl, .desc { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.desc { font-size: var(--tr-text-xs); color: var(--tr-on-surface-variant); }
	.meta { flex: none; font-size: var(--tr-text-xs); color: var(--tr-on-surface-variant); white-space: nowrap; }
	li[data-selected='true'] .desc, li[data-selected='true'] .meta { color: inherit; opacity: 0.85; }
	.acts { flex: none; display: inline-flex; align-items: center; gap: 2px; padding-inline-end: 4px; }
	@media (hover: hover) and (pointer: fine) {
		li[data-actions='hover'] .acts { opacity: 0; }
		li[data-actions='hover']:hover .acts, li[data-actions='hover']:focus-within .acts { opacity: 1; }
	}
	.pick:focus-visible, .mv:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	.grip { display: inline-flex; align-items: center; justify-content: center; width: 20px; align-self: stretch; color: var(--tr-on-surface-variant); cursor: grab; touch-action: none; }
	.mv {
		display: inline-flex; align-items: center; justify-content: center; flex: none; width: 24px; height: 24px; padding: 0; border: 0; border-radius: var(--tr-radius-sm);
		background: none; color: var(--tr-on-surface-variant); cursor: pointer;
	}
	.mv:hover:not(:disabled) { background: var(--tr-surface-container-highest); color: var(--tr-on-surface); }
	.mv:disabled { opacity: 0.35; cursor: default; }
</style>
