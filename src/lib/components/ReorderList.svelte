<script lang="ts" generics="T">
	import { tick, type Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import Icon from '../icons/Icon.svelte';

	/**
	 * A list of rows that can be picked and reordered: a pick button per row (the selected row has `aria-current="true"`), optional
	 * move up / move down buttons, a drag handle, and Alt+Up / Alt+Down on the focused row. Every move is announced in a live region.
	 *
	 * It is controlled: it never changes `items`. Apply the move in `onreorder(from, to)` (indexes into `items`; `to` is the row's new index).
	 * Rows are keyed by `getKey` (default `item.id`, else the item itself). The arrow keys move focus between rows.
	 */
	let {
		items,
		selected = $bindable(),
		getKey = (item: T) => String((item as { id?: unknown } | null)?.id ?? item),
		getLabel = (item: T) => String((item as { label?: unknown; name?: unknown } | null)?.label ?? (item as { name?: unknown } | null)?.name ?? getKey(item)),
		item: row,
		onreorder,
		onselect,
		buttons = true,
		handles = true,
		label = 'Items',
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
		/** Row content, inside the pick button. Do not put buttons or links in it: it is inside a button. */
		item: Snippet<[item: T, index: number]>;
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
		class?: string;
	} & Omit<HTMLAttributes<HTMLUListElement>, 'children' | 'class' | 'onselect'> = $props();

	let list = $state<HTMLUListElement>();
	let announcement = $state('');
	let drag = $state<{ from: number; ins: number } | null>(null);
	let press: { from: number; y: number; started: boolean } | null = null;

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
		announcement = `${getLabel(it)}, moved to position ${to + 1} of ${items.length}`;
		onreorder?.(from, to);
		if (refocus) tick().then(() => pickEl(refocus)?.focus());
	}

	function onKey(e: KeyboardEvent) {
		const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-pick]');
		if (!btn) return;
		const i = items.findIndex((it) => getKey(it) === btn.dataset.pick);
		if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
			e.preventDefault();
			move(i, i + (e.key === 'ArrowUp' ? -1 : 1), btn.dataset.pick!);
		} else if (!e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
			e.preventDefault();
			const to = items[i + (e.key === 'ArrowUp' ? -1 : 1)];
			if (to) pickEl(getKey(to))?.focus();
		}
	}

	function onHandleDown(e: PointerEvent, from: number) {
		if (e.button !== 0) return;
		press = { from, y: e.clientY, started: false };
	}
	function onPointerMove(e: PointerEvent) {
		if (!press || !list) return;
		if (!press.started) {
			if (Math.abs(e.clientY - press.y) < 4) return;
			press.started = true;
			list.setPointerCapture(e.pointerId);
		}
		const mids = [...list.querySelectorAll<HTMLElement>(':scope > li')].map((n) => { const r = n.getBoundingClientRect(); return r.top + r.height / 2; });
		drag = { from: press.from, ins: mids.filter((m) => m < e.clientY).length };
	}
	function endPointer() {
		if (press?.started && drag) {
			const to = drag.from < drag.ins ? drag.ins - 1 : drag.ins;
			move(drag.from, to, null);
		}
		press = null;
		drag = null;
	}
</script>

<ul {...rest} class="reorder {klass}" aria-label={label} bind:this={list} onkeydown={onKey} onpointermove={onPointerMove} onpointerup={endPointer} onpointercancel={endPointer}>
	{#each items as it, i (getKey(it))}
		{@const key = getKey(it)}
		<li data-selected={key === selected} data-dragging={drag?.from === i} data-drop={drag && drag.ins === i ? 'before' : drag && drag.ins === items.length && i === items.length - 1 ? 'after' : undefined}>
			{#if handles}<span class="grip" aria-hidden="true" onpointerdown={(e) => onHandleDown(e, i)}><Icon name="grip" /></span>{/if}
			<button type="button" class="pick" data-pick={key} aria-current={key === selected ? 'true' : undefined} aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown" onclick={() => pick(it)}>{@render row(it, i)}</button>
			{#if buttons}
				<button type="button" class="mv" aria-label={`Move ${getLabel(it)} up`} disabled={i === 0} onclick={() => move(i, i - 1, null)}><Icon name="chevron-up" /></button>
				<button type="button" class="mv" aria-label={`Move ${getLabel(it)} down`} disabled={i === items.length - 1} onclick={() => move(i, i + 1, null)}><Icon name="chevron-down" /></button>
			{/if}
		</li>
	{/each}
</ul>
<div class="tr-visually-hidden" role="status" aria-live="polite">{announcement}</div>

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
	.pick:focus-visible, .mv:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	.grip { display: inline-flex; align-items: center; justify-content: center; width: 20px; align-self: stretch; color: var(--tr-on-surface-variant); cursor: grab; touch-action: none; }
	.mv {
		display: inline-flex; align-items: center; justify-content: center; flex: none; width: 24px; height: 24px; padding: 0; border: 0; border-radius: var(--tr-radius-sm);
		background: none; color: var(--tr-on-surface-variant); cursor: pointer;
	}
	.mv:hover:not(:disabled) { background: var(--tr-surface-container-highest); color: var(--tr-on-surface); }
	.mv:disabled { opacity: 0.35; cursor: default; }
</style>
