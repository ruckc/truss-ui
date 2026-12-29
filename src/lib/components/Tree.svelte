<script module lang="ts">
	export type TreeLabels = {
		/** Accessible name of the tree (when no `label` is given). */
		tree: string;
		/** Accessible name of a node's checkbox (`checkable`). */
		select: (node: string) => string;
		/** Accessible name of the context menu of a node (`nodeMenu`). */
		nodeActions: string;
		/** Names several nodes in an announcement or a drag payload. */
		items: (n: number) => string;
		/** Names one node in an announcement (adds quotes by default). */
		named: (node: string) => string;
		/** Announcement after a move; `what` names what moved (`named` or `items`), `where` is `before`, `after` or `inside` the target. */
		moved: (what: string, where: 'before' | 'after' | 'inside', target: string) => string;
		/** Announcement when a move is not allowed. */
		cannotMove: (what: string) => string;
		/** Announcement when a drag was cancelled. */
		moveCancelled: string;
		/** Announcement after Ctrl+X on nodes. */
		cut: (what: string) => string;
		/** Announcement when Escape cancelled a cut. */
		cutCancelled: string;
	};
	const DEFAULTS: TreeLabels = {
		tree: 'Tree',
		select: (node) => `Select ${node}`,
		nodeActions: 'Node actions',
		items: (n) => `${n} items`,
		named: (node) => `"${node}"`,
		moved: (what, where, target) => `Moved ${what} ${where === 'inside' ? 'into' : where} "${target}"`,
		cannotMove: (what) => `Cannot move ${what} here`,
		moveCancelled: 'Move cancelled',
		cut: (what) => `${what} cut. Move to a node and press Control V to move inside it.`,
		cutCancelled: 'Cut cancelled'
	};
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import { cssvars } from '../cssvars.js';
	import SsrStyle from './SsrStyle.svelte';
	import { tick, untrack, type Snippet } from 'svelte';
	import { startPayloadDrag, registerDropZone, cutPayload, peekCut, clearCut, type DragPayload, type DropHit, type DropPosition } from '../dnd.js';
	import { SvelteMap, MediaQuery } from 'svelte/reactivity';
	import type { HTMLAttributes } from 'svelte/elements';
	import Icon from '../icons/Icon.svelte';
	import Checkbox from './Checkbox.svelte';
	import Spinner from './Spinner.svelte';
	import Badge from './Badge.svelte';
	import Menu from './Menu.svelte';
	import Popover from './Popover.svelte';
	import TooltipTip from './TooltipTip.svelte';
	import { touchGuard, longPress, LONG_PRESS_MS } from '../tip.js';
	import { registerTip } from '../tipguard.js';
	import { FOCUSABLE } from '../roving.js';
	import type { TreeNode, MenuEntry } from '../types.js';

	/** Any other attribute (`data-*`, `aria-*`, `id`, `class`, ...) is forwarded to the `<ul role="tree">` element, the one that receives focus and keyboard input. */
	let {
		nodes,
		expanded = $bindable([]),
		selected = $bindable(),
		multiple = false,
		selectedIds = $bindable([]),
		checkable = false,
		checked = $bindable([]),
		loadChildren,
		label,
		onselect,
		onactivate,
		nodeMenu,
		nodeActions,
		actionsVisibility = 'hover',
		nodeStatus,
		clickAction = 'select',
		virtual = false,
		height,
		rowHeight,
		overscan = 8,
		draggable = false,
		canDrop,
		ondrop,
		dragPayload,
		canDropExternal,
		ondropexternal,
		labels,
		class: cls,
		...rest
	}: {
		nodes: TreeNode[];
		expanded?: string[];
		/** The single selected id, or with `multiple` the most recently picked ("lead") node. */
		selected?: string;
		/** Multi-select: click, Ctrl/Cmd+click toggles, Shift+click or Shift+Arrow selects a range, Ctrl+A selects all visible nodes. */
		multiple?: boolean;
		/** With `multiple`: the selected ids. */
		selectedIds?: string[];
		/** Tri-state checkboxes (the row's `aria-checked`). `checked` holds leaf ids. A parent's box leaves its disabled descendants alone and does not count them. */
		checkable?: boolean;
		checked?: string[];
		/** Lazy children for nodes with `hasChildren`. */
		loadChildren?: (node: TreeNode) => Promise<TreeNode[]>;
		/** Accessible name of the tree (default “Tree”). Wins over `labels.tree`. */
		label?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<TreeLabels>;
		onselect?: (node: TreeNode) => void;
		/** Enter or double-click on an enabled node ("open"). A double-click still toggles an expandable node as well. */
		onactivate?: (node: TreeNode) => void;
		/** Context menu for a node: right-click, the Menu key or Shift+F10. Return an empty list to keep the browser's menu. */
		nodeMenu?: (node: TreeNode) => MenuEntry[];
		/** Trailing actions, revealed on hover and when the row is focused (Tab moves from the row into them). See `actionsVisibility`. */
		nodeActions?: Snippet<[node: TreeNode]>;
		/**
		 * When `nodeActions` show: `'hover'` (default) while the row is hovered or has focus, and always on a device without hover or with a touch screen
		 * (`(hover: none)`, `(any-pointer: coarse)`; this includes a laptop with a touch screen, even while it is used with a mouse); `'always'` on every row.
		 * Hidden actions take no clicks. Either way only the focused row's actions (and `nodeStatus` controls) are in the Tab order, so the tree stays one tab stop.
		 */
		actionsVisibility?: 'hover' | 'always';
		/** Always-visible status after the label and badge, before `nodeActions` (an "unsaved" dot, a warning icon), also on disabled rows (it is information; unlike the actions it is not removed there). Part of the row's accessible name.
		 * Not focusable unless you put a control there; a click on it does not reach the row. */
		nodeStatus?: Snippet<[node: TreeNode]>;
		/**
		 * What a click on a row (outside its toggle, checkbox, status and actions) does: `'select'` (default) selects it; `'check'` toggles its checkbox like a
		 * click on the box (with `checkable`; a parent toggles all its leaves); `'none'` nothing. With `'check'` or `'none'` user input never changes the
		 * selection (no click, Shift+Arrow, Ctrl+A or context menu selects), but a `selected` you set is still shown and exposed as `aria-selected`.
		 * Keys: Space toggles the checkbox when `checkable` (otherwise it selects with `'select'` and does nothing else); Enter selects and calls
		 * `onactivate` with `'select'`, and otherwise calls `onactivate` when given, or else does what a click does.
		 */
		clickAction?: 'select' | 'check' | 'none';
		/** Render only the rows in view (needs `height`; scrolls inside the tree). */
		virtual?: boolean;
		/** Height of the scrolling area (CSS length or px number). Also enables scrolling without `virtual`. */
		height?: string | number;
		/** Row height in px (default: the `--tr-tree-row-h` density token). */
		rowHeight?: number;
		/** Extra rows rendered above and below the visible window. */
		overscan?: number;
		/** Move nodes by pointer drag, or by keyboard: Ctrl+X to cut, then Ctrl+V (inside), Ctrl+Shift+V (after) or Ctrl+Alt+V (before) on the target. */
		draggable?: boolean;
		/** Veto a drop. A node is never offered as a target of itself or its descendants. */
		canDrop?: (sources: TreeNode[], target: TreeNode, position: DropPosition) => boolean;
		/** The tree does not rearrange `nodes`: update your data here. */
		ondrop?: (sources: TreeNode[], target: TreeNode, position: DropPosition) => void;
		/** What a drag (or Ctrl+X) of these nodes carries for other components, e.g. a DataTable. Default: `{ type: 'truss/tree-nodes', items: nodes, label }`. Return null to veto the drag. Needs `draggable`. */
		dragPayload?: (nodes: TreeNode[]) => DragPayload | null;
		/** Veto a payload dragged (or pasted) in from another component (a DataTable row, say). It is never asked about this tree's own nodes. */
		canDropExternal?: (payload: DragPayload, target: TreeNode, position: DropPosition) => boolean;
		/** A payload from another component was dropped on `target` (or pasted with Ctrl+V). Setting this makes the tree a drop target; update your data here. */
		ondropexternal?: (payload: DragPayload, target: TreeNode, position: DropPosition) => void;
	} & Omit<HTMLAttributes<HTMLUListElement>, 'children' | 'role' | 'ondrop' | 'draggable' | 'onselect'> = $props();

	const uid = $props.id();
	/** Id of a node's description element, referenced by `aria-describedby` (encoded so ids with spaces stay one token). */
	const descId = (n: TreeNode) => (n.description ? `${uid}-d-${encodeURIComponent(n.id)}` : undefined);
	/** Ids of a node's label, badge and status, which name the row (`aria-labelledby`): the checkbox and the action names stay out of it. */
	const lblId = (n: TreeNode) => `${uid}-l-${encodeURIComponent(n.id)}`;
	const statId = (n: TreeNode) => `${uid}-s-${encodeURIComponent(n.id)}`;
	const badgeId = (n: TreeNode) => `${uid}-b-${encodeURIComponent(n.id)}`;
	/** The row's name: its label, badge and status, the text it shows (not the checkbox or the action names). */
	const nameIds = (n: TreeNode) => [lblId(n), n.badge != null ? badgeId(n) : '', nodeStatus ? statId(n) : ''].filter(Boolean).join(' ');
	const ARIA_CHECKED = { all: 'true', some: 'mixed', none: 'false' } as const;

	const loaded = new SvelteMap<string, TreeNode[]>();
	let loading = $state<string[]>([]);
	let focusId = $state<string>();
	let root: HTMLUListElement;
	let scroller = $state<HTMLDivElement>();

	const kids = (n: TreeNode) => n.children ?? loaded.get(n.id);
	const expandable = (n: TreeNode) => !!kids(n)?.length || (!!n.hasChildren && !kids(n));
	const openSet = $derived(new Set(expanded));

	type Row = { node: TreeNode; depth: number; parent?: TreeNode; pos: number; size: number };
	const rows = $derived.by(() => {
		const out: Row[] = [];
		const walk = (list: TreeNode[], depth: number, parent?: TreeNode) =>
			list.forEach((node, i) => {
				out.push({ node, depth, parent, pos: i + 1, size: list.length });
				if (openSet.has(node.id) && kids(node)) walk(kids(node)!, depth + 1, node);
			});
		walk(nodes, 0);
		return out;
	});
	const indexOf = $derived(new Map(rows.map((r, i) => [r.node.id, i])));

	// ---------- windowing
	let probe = $state<HTMLElement>();
	let probeH = $state(28);
	$effect(() => {
		if (!probe) return;
		const read = () => { const h = probe!.getBoundingClientRect().height; if (h > 0) probeH = h; };
		read();
		const ro = new ResizeObserver(read);
		ro.observe(probe);
		return () => ro.disconnect();
	});
	const rowH = $derived(rowHeight ?? probeH);
	let viewH = $state(0);
	let scrollTop = $state(0);
	const start = $derived(virtual ? Math.max(0, Math.min(rows.length, Math.floor(scrollTop / rowH) - overscan)) : 0);
	const end = $derived(virtual ? Math.min(rows.length, Math.ceil((scrollTop + (viewH || 320)) / rowH) + overscan) : rows.length);
	const shown = $derived(rows.slice(start, end));
	const tabbable = $derived.by(() => {
		const i = focusId == null ? undefined : indexOf.get(focusId);
		if (i !== undefined && i >= start && i < end) return focusId;
		return rows[Math.min(start, rows.length - 1)]?.node.id;
	});
	const heightCss = $derived(height == null ? (virtual ? '20rem' : undefined) : typeof height === 'number' ? `${height}px` : height);

	function reveal(i: number) {
		if (!virtual || !scroller) return;
		const top = i * rowH, bottom = top + rowH;
		let next = scrollTop;
		if (top < scrollTop) next = top;
		else if (bottom > scrollTop + scroller.clientHeight) next = bottom - scroller.clientHeight;
		if (next !== scrollTop) scroller.scrollTop = scrollTop = next;
	}

	async function expand(n: TreeNode) {
		if (!openSet.has(n.id)) expanded = [...expanded, n.id];
		if (loadChildren && n.hasChildren && !kids(n) && !loading.includes(n.id)) {
			loading = [...loading, n.id];
			try { loaded.set(n.id, await loadChildren(n)); }
			catch { expanded = expanded.filter((x) => x !== n.id); }
			finally { loading = loading.filter((x) => x !== n.id); }
		}
	}
	const collapse = (n: TreeNode) => (expanded = expanded.filter((x) => x !== n.id));
	const toggle = (n: TreeNode) => (openSet.has(n.id) ? collapse(n) : expand(n));

	/** The leaf ids a node's box stands for. Below the node itself, disabled nodes (and what is under them) are left out: checking a parent does not check them, and they do not count towards its state. */
	function leaves(n: TreeNode, own = true): string[] {
		if (!own && n.disabled) return [];
		const k = kids(n);
		return k?.length ? k.flatMap((c) => leaves(c, false)) : [n.id];
	}
	function checkState(n: TreeNode): 'all' | 'some' | 'none' {
		const l = leaves(n);
		const c = l.filter((id) => checked.includes(id)).length;
		return c === 0 ? 'none' : c === l.length ? 'all' : 'some';
	}
	function toggleCheck(n: TreeNode) {
		if (n.disabled) return;
		const l = leaves(n);
		checked = checkState(n) === 'all' ? checked.filter((id) => !l.includes(id)) : [...new Set([...checked, ...l])];
	}

	async function focusRow(id: string) {
		focusId = id;
		const i = indexOf.get(id);
		if (i !== undefined) reveal(i);
		await tick();
		root.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`)?.focus();
	}

	// ---------- selection
	/** Whether user input changes the selection (`clickAction`). */
	const selects = $derived(clickAction === 'select');
	const selSet = $derived(new Set(multiple ? (selectedIds.length || !selected ? selectedIds : [selected]) : selected ? [selected] : []));
	let anchor: string | undefined;
	type Mods = { shift?: boolean; mod?: boolean };
	function rangeIds(a: string, b: string) {
		const i = indexOf.get(a) ?? indexOf.get(b)!, j = indexOf.get(b)!;
		return rows.slice(Math.min(i, j), Math.max(i, j) + 1).filter((r) => !r.node.disabled).map((r) => r.node.id);
	}
	function pick(n: TreeNode, m: Mods = {}) {
		if (n.disabled) return;
		if (multiple) {
			if (m.shift) selectedIds = rangeIds(anchor ?? selected ?? n.id, n.id);
			else if (m.mod) {
				const cur = [...selSet];
				selectedIds = cur.includes(n.id) ? cur.filter((x) => x !== n.id) : [...cur, n.id];
				anchor = n.id;
			} else { selectedIds = [n.id]; anchor = n.id; }
			selected = selectedIds.includes(n.id) ? n.id : selectedIds.at(-1);
		} else selected = n.id;
		onselect?.(n);
	}
	function selectAll() {
		selectedIds = rows.filter((r) => !r.node.disabled).map((r) => r.node.id);
	}

	// ---------- activation
	function activate(n: TreeNode) {
		if (n.disabled) return;
		// Enter on a node inside a multi-selection acts on that selection instead of collapsing it
		if (selects && !(multiple && selSet.has(n.id))) pick(n);
		onactivate?.(n);
	}
	/** A click on the row itself, by `clickAction`. */
	function rowClick(n: TreeNode, m: Mods) {
		if (selects) pick(n, m);
		else if (clickAction === 'check' && checkable) toggleCheck(n);
	}

	// ---------- a cut label's full text as a tooltip: one per tree, delegated from the list (no listener per row)
	/**
	 * Shown on hover over a label the ellipsis cuts (measured when it would open), when a row with a cut label gets keyboard focus, and on a touch long-press.
	 * Its text repeats the row's accessible name, so it is not referenced by `aria-describedby`.
	 */
	let tip = $state<{ el: HTMLElement; text: string }>();
	let tipTimer: ReturnType<typeof setTimeout> | undefined;
	let press: ReturnType<typeof longPress> | undefined;
	const isCut = (l: HTMLElement) => l.scrollWidth > l.clientWidth + 1;
	const labelAt = (t: EventTarget | null) => (t instanceof Element ? t.closest<HTMLElement>('.lbl') : null);
	function hideTip() {
		clearTimeout(tipTimer);
		press?.reset();
		if (tip) tip = undefined; // a focused row removed by a re-render fires focusout inside it: no state write then unless a tip is open
	}
	function showTip(l: HTMLElement | null, now: boolean) {
		if (l && tip?.el === l) return;
		hideTip();
		if (!l || !isCut(l)) return;
		tipTimer = setTimeout(() => {
			const n = rowOf(l.closest<HTMLElement>('li')!.dataset.id!)?.node;
			if (n && l.isConnected) tip = { el: l, text: n.description ? `${n.label} \u2014 ${n.description}` : n.label };
		}, now ? 0 : 350);
	}
	$effect(() => {
		const touch = touchGuard(hideTip);
		let down: EventTarget | null = null;
		const over = (e: PointerEvent) => { if (!touch.ignores(e)) showTip(labelAt(e.target), false); };
		const leave = (e: PointerEvent) => { if (e.pointerType !== 'touch') hideTip(); };
		const pdown = (e: PointerEvent) => { touch.down(e); down = e.target; hideTip(); };
		const fin = (e: FocusEvent) => {
			const t = e.target as HTMLElement;
			if (t.matches('li[role="treeitem"]:focus-visible') && !touch.ignoresFocus(t)) showTip(t.querySelector<HTMLElement>('.lbl'), true);
		};
		// focusout also fires while Svelte removes a focused row (a virtual window moving, a popover closing): hide after that update
		// (and before the focusin of the next row, whose own tip must not be cancelled): close only an open tip whose row lost focus
		const hideLater = () => queueMicrotask(() => { if (tip && !tip.el.closest('li')?.matches(':focus-within')) hideTip(); });
		const key = (e: KeyboardEvent) => { touch.key(); if (e.key === 'Escape') hideTip(); };
		root.addEventListener('pointerdown', pdown); // before the long-press listener, so `down` is set when it asks
		press = longPress(root, (e) => showTip(labelAt(e.target), true), hideTip, LONG_PRESS_MS, () => { const l = labelAt(down); return !!l && isCut(l); });
		root.addEventListener('pointerover', over);
		root.addEventListener('pointerleave', leave);
		root.addEventListener('focusin', fin);
		root.addEventListener('focusout', hideLater);
		addEventListener('keydown', key);
		const unregister = registerTip(hideTip);
		return () => {
			hideTip();
			unregister();
			press?.dispose();
			press = undefined;
			touch.dispose();
			root.removeEventListener('pointerdown', pdown);
			root.removeEventListener('pointerover', over);
			root.removeEventListener('pointerleave', leave);
			root.removeEventListener('focusin', fin);
			root.removeEventListener('focusout', hideLater);
			removeEventListener('keydown', key);
		};
	});

	// ---------- one tab stop even with row controls visible on every row
	/**
	 * Controls in `nodeStatus` and `nodeActions` are visible on rows other than the tab stop when the actions always show (`actionsVisibility`, a device
	 * without hover) or there is a status: only the tab stop row's stay in the Tab order, the others get `tabindex="-1"`. Their own value is kept in
	 * `data-tr-tab` (refreshed when the app writes another, e.g. a Toolbar's own roving) and restored when their row becomes the tab stop.
	 * Incremental: a tab stop change touches the old and the new row only; added nodes are placed as they come.
	 */
	const noHover = new MediaQuery('(hover: none), (any-pointer: coarse)', false);
	const roving = $derived(!!nodeStatus || (!!nodeActions && (actionsVisibility === 'always' || noHover.current)));
	const CONTROL = `:is(.acts, .stat) :is(${FOCUSABLE})`;
	/** How many of this tree's own tabindex writes on a control the observer has yet to see, to tell them from the app's. */
	let pending = new WeakMap<Element, number>();
	let roved: string | undefined;
	function setTab(el: HTMLElement, v: string | null) {
		if (v === null && !el.hasAttribute('tabindex')) return; // no change, no mutation record
		pending.set(el, (pending.get(el) ?? 0) + 1);
		if (v === null) el.removeAttribute('tabindex'); else el.setAttribute('tabindex', v);
	}
	function demote(el: HTMLElement) {
		if (el.hasAttribute('data-tr-tab')) return;
		el.setAttribute('data-tr-tab', el.getAttribute('tabindex') ?? '');
		setTab(el, '-1');
	}
	function restore(el: HTMLElement) {
		const kept = el.getAttribute('data-tr-tab');
		if (kept === null) return;
		el.removeAttribute('data-tr-tab');
		if (el.getAttribute('tabindex') === '-1') setTab(el, kept || null); // anything else was written since: leave it
	}
	const controls = (scope: Element) => [...(scope.matches(CONTROL) ? [scope as HTMLElement] : []), ...scope.querySelectorAll<HTMLElement>(CONTROL)];
	const liOf = (id: string | undefined) => (id === undefined ? null : root.querySelector(`li[data-id="${CSS.escape(id)}"]`));
	const place = (el: HTMLElement) => (el.closest<HTMLElement>('li[role="treeitem"]')!.dataset.id === roved ? restore(el) : demote(el));
	$effect(() => {
		if (!roving) return;
		pending = new WeakMap();
		roved = untrack(() => tabbable);
		const mo = new MutationObserver((records) => {
			for (const r of records) {
				if (r.type === 'childList') {
					for (const n of r.addedNodes) if (n instanceof HTMLElement) for (const el of controls(n)) place(el);
					continue;
				}
				const el = r.target as HTMLElement, mine = pending.get(el) ?? 0;
				if (mine) { pending.set(el, mine - 1); continue; } // our own write
				if (!el.hasAttribute('data-tr-tab')) continue; // the tab stop row's, or a row itself: the app's to keep
				const v = el.getAttribute('tabindex');
				el.setAttribute('data-tr-tab', v ?? ''); // the app changed it: this is what to restore
				if (v !== '-1') setTab(el, '-1');
			}
		});
		mo.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['tabindex'] });
		for (const el of controls(root)) place(el); // after observe: the records of these writes are counted off as ours
		return () => {
			mo.disconnect();
			for (const el of root.querySelectorAll<HTMLElement>('[data-tr-tab]')) restore(el);
			roved = undefined;
		};
	});
	$effect(() => {
		const id = tabbable;
		if (!roving || id === roved) return;
		const old = liOf(roved);
		roved = id;
		if (old) for (const el of controls(old)) demote(el);
		const now = liOf(id);
		if (now) for (const el of controls(now)) restore(el);
	});

	// ---------- node menu
	let ctx = $state<{ x: number; y: number; items: MenuEntry[]; opener: HTMLElement } | null>(null);
	let ctxAnchor = $state<HTMLElement>();
	function openMenu(n: TreeNode, x: number, y: number, opener: HTMLElement) {
		const items = nodeMenu?.(n) ?? [];
		if (!items.length) return false; // nothing to offer: keep the browser's own menu
		if (selects && !selSet.has(n.id)) pick(n);
		ctx = { x, y, items, opener };
		return true;
	}
	function closeMenu(refocus: boolean) {
		const o = ctx?.opener;
		ctx = null;
		if (refocus) o?.focus();
	}
	function onContext(e: MouseEvent, n: TreeNode) {
		if (!nodeMenu || (e.target as Element).closest('.acts, .stat')) return;
		if (openMenu(n, e.clientX, e.clientY, e.currentTarget as HTMLElement)) e.preventDefault();
	}

	// ---------- move: pointer drag + keyboard cut / paste
	const L = useLabels('Tree', DEFAULTS, () => labels);
	let live = $state('');
	let flip = false;
	function announce(msg: string) { live = msg + ((flip = !flip) ? '' : ' '); }
	const nameOf = (list: TreeNode[]) => (list.length === 1 ? L.named(list[0].label) : L.items(list.length));
	const rowOf = (id: string) => rows[indexOf.get(id)!];
	function inside(id: string, ancestor: string) {
		for (let r: Row | undefined = rowOf(id); r; r = r.parent ? rowOf(r.parent.id) : undefined) if (r.node.id === ancestor) return true;
		return false;
	}
	/** Dragging a selection moves the whole selection; dragging an unselected node moves just it. */
	function sourcesFor(id: string) {
		const ids = multiple && selSet.has(id) ? rows.filter((r) => selSet.has(r.node.id) && !r.node.disabled).map((r) => r.node.id) : [id];
		return ids.filter((x) => !ids.some((o) => o !== x && inside(x, o))); // a child travels with its dragged parent
	}
	function allowed(ids: string[], targetId: string, pos: DropPosition) {
		if (!ids.length || !rowOf(targetId) || ids.some((s) => inside(targetId, s))) return false;
		const t = rowOf(targetId).node;
		if (t.disabled) return false;
		return canDrop ? canDrop(ids.map((s) => rowOf(s).node), t, pos) !== false : true;
	}
	function drop(ids: string[], targetId: string, pos: DropPosition) {
		const src = ids.map((s) => rowOf(s).node), t = rowOf(targetId).node;
		ondrop?.(src, t, pos);
		announce(L.moved(nameOf(src), pos, t.label));
	}

	const me = {}; // this tree's identity as a drag source
	let cut = $state<string[]>([]);
	let drag = $state<{ ids: string[] } | null>(null);
	let over = $state<{ id: string; pos: DropPosition } | null>(null);
	let stop: (() => void) | undefined;

	const payloadFor = (ids: string[]): DragPayload | null => {
		const nodes = ids.map((s) => rowOf(s).node);
		return dragPayload ? dragPayload(nodes) : { type: 'truss/tree-nodes', items: nodes, label: nodes.length === 1 ? nodes[0].label : L.items(nodes.length) };
	};
	function pointerDown(e: PointerEvent, n: TreeNode) {
		if (!draggable || n.disabled || (e.target as Element).closest('.acts, .stat, .tw, .ck')) return;
		endDrag();
		let ids: string[] = [];
		stop = startPayloadDrag(e, {
			source: me,
			payload: () => payloadFor((ids = sourcesFor(n.id))),
			onstart: () => (drag = { ids }),
			onmove: (ev) => {
				if (!scroller) return; // edge auto-scroll
				const r = scroller.getBoundingClientRect();
				if (ev.clientY < r.top + 24) scroller.scrollTop -= 12;
				else if (ev.clientY > r.bottom - 24) scroller.scrollTop += 12;
			},
			onend: (_, cancelled) => { endDrag(); if (cancelled) announce(L.moveCancelled); }
		});
	}
	function endDrag() {
		stop?.();
		stop = undefined;
		drag = null;
		over = null;
	}
	$effect(() => endDrag);

	/** Is `payload` (ours, or foreign) welcome at `pos` on `id`? */
	function accepts(payload: DragPayload, source: unknown, id: string, pos: DropPosition) {
		if (source === me) return !!drag && allowed(drag.ids, id, pos);
		const t = rowOf(id)?.node;
		return !!ondropexternal && !!t && !t.disabled && canDropExternal?.(payload, t, pos) !== false;
	}
	$effect(() => {
		if (!root || !(draggable || ondropexternal)) return;
		return registerDropZone({
			el: root,
			hit(_x, y, under, payload, source): (DropHit & { position: DropPosition }) | null {
				const li = under.closest<HTMLElement>('li[role="treeitem"]');
				if (!li || !root.contains(li) || !li.dataset.id) return null;
				const r = li.getBoundingClientRect(), f = (y - r.top) / r.height;
				const pos: DropPosition = f < 0.25 ? 'before' : f > 0.75 ? 'after' : 'inside';
				for (const p of [pos, f < 0.5 ? 'before' : 'after'] as DropPosition[]) // fall back to the nearest edge
					if (accepts(payload, source, li.dataset.id, p)) return { key: li.dataset.id, position: p };
				return null;
			},
			indicate: (h) => (over = h ? { id: h.key, pos: h.position as DropPosition } : null),
			drop(payload, h, source) {
				if (source === me) { if (drag) drop(drag.ids, h.key, h.position as DropPosition); return; }
				const t = rowOf(h.key).node;
				ondropexternal?.(payload, t, h.position as DropPosition);
				announce(L.moved(payload.label, h.position as DropPosition, t.label));
			}
		});
	});

	function pasteOn(n: TreeNode, pos: DropPosition) {
		const ids = cut.filter((s) => rowOf(s));
		if (!allowed(ids, n.id, pos)) { announce(L.cannotMove(nameOf(ids.map((s) => rowOf(s).node)))); return; }
		clearCut();
		cut = [];
		drop(ids, n.id, pos);
	}

	/** Ctrl+V of a payload cut in another component. */
	function pasteExternal(n: TreeNode, pos: DropPosition) {
		const c = peekCut();
		if (!c || c.source === me || !ondropexternal) return;
		if (!accepts(c.payload, c.source, n.id, pos)) { announce(L.cannotMove(c.payload.label)); return; }
		clearCut();
		ondropexternal(c.payload, n, pos);
		announce(L.moved(c.payload.label, pos, n.label));
	}

	function onKey(e: KeyboardEvent, i: number) {
		const r = rows[i], n = r.node;
		if (e.target !== e.currentTarget) return;
		const mod = e.ctrlKey || e.metaKey;
		const go = (j: number) => {
			const t = rows[Math.max(0, Math.min(rows.length - 1, j))];
			focusRow(t.node.id);
			if (multiple && selects && e.shiftKey && !t.node.disabled) {
				anchor ??= n.id;
				selectedIds = rangeIds(anchor, t.node.id);
				selected = t.node.id;
				onselect?.(t.node);
			}
		};
		const page = Math.max(1, Math.floor((viewH || 280) / rowH) - 1);
		if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
			if (!nodeMenu) return;
			const b = (e.currentTarget as HTMLElement).getBoundingClientRect();
			if (!openMenu(n, b.left + 24, b.top + b.height / 2, e.currentTarget as HTMLElement)) return;
		}
		else if (draggable && mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'x') {
			if (n.disabled) return;
			cut = sourcesFor(n.id);
			const p = payloadFor(cut);
			if (p) cutPayload(p, me, () => (cut = []));
			announce(L.cut(nameOf(cut.map((s) => rowOf(s).node))));
		}
		else if (mod && e.key.toLowerCase() === 'v' && ((draggable && cut.length) || (ondropexternal && peekCut() && peekCut()?.source !== me))) {
			const pos = e.altKey ? 'before' : e.shiftKey ? 'after' : 'inside';
			if (cut.length) pasteOn(n, pos); else pasteExternal(n, pos);
		}
		else if (draggable && e.key === 'Escape' && cut.length) { clearCut(); cut = []; announce(L.cutCancelled); }
		else if (multiple && selects && mod && !e.shiftKey && e.key.toLowerCase() === 'a') selectAll();
		else if (e.key === 'ArrowDown') go(i + 1);
		else if (e.key === 'ArrowUp') go(i - 1);
		else if (e.key === 'PageDown') go(i + page);
		else if (e.key === 'PageUp') go(i - page);
		else if (e.key === 'Home') go(0);
		else if (e.key === 'End') go(rows.length - 1);
		else if (e.key === 'ArrowRight') {
			if (expandable(n) && !openSet.has(n.id)) expand(n);
			else if (openSet.has(n.id) && rows[i + 1]?.parent === n) focusRow(rows[i + 1].node.id);
		} else if (e.key === 'ArrowLeft') {
			if (openSet.has(n.id)) collapse(n);
			else if (r.parent) focusRow(r.parent.id);
		} else if (e.key === 'Enter') {
			if (selects || onactivate) activate(n);
			else rowClick(n, {});
		} else if (e.key === ' ') {
			if (checkable) toggleCheck(n);
			else if (selects) pick(n, multiple ? { mod: true } : {});
		}
		else return;
		e.preventDefault();
	}
</script>

<SsrStyle
	{uid}
	rules={{
		'': { '--tr-tree-row-h': rowHeight != null ? `${rowHeight}px` : undefined },
		' .scroll': { height: heightCss },
		' .tree': { 'padding-block-start': virtual ? `${start * rowH}px` : undefined, 'padding-block-end': virtual ? `${(rows.length - end) * rowH}px` : undefined },
		...Object.fromEntries(shown.map((r, k) => [` .tree > li:nth-child(${k + 1})`, { 'padding-inline-start': `${r.depth * 18 + 4}px` }]))
	}}
/>
<div class="wrap" data-sv={uid} data-actions={actionsVisibility === 'always' ? 'always' : undefined} {@attach cssvars(() => ({ '--tr-tree-row-h': rowHeight != null ? `${rowHeight}px` : undefined }))}>
	<span class="probe" bind:this={probe} aria-hidden="true"></span>
	<div
		class="scroll" data-scroll={heightCss ? '' : undefined} {@attach cssvars(() => ({ 'height': heightCss }))} bind:this={scroller} bind:clientHeight={viewH}
		onscroll={(e) => { if (virtual) scrollTop = e.currentTarget.scrollTop; }}
	>
		<ul
			class={['tree', cls]} aria-label={label ?? L.tree} {...rest} role="tree" aria-multiselectable={multiple || checkable || undefined} bind:this={root}
			data-virtual={virtual || undefined} data-dragging={drag ? '' : undefined}
		 {@attach cssvars(() => ({ 'padding-block-start': virtual ? `${start * rowH}px` : undefined }))}
		 {@attach cssvars(() => ({ 'padding-block-end': virtual ? `${(rows.length - end) * rowH}px` : undefined }))}
		>
			{#each shown as r, k (r.node.id)}
				{const n = $derived(r.node)}
				{const i = $derived(start + k)}
				{const sel = $derived(selSet.has(n.id))}
				<!-- per row, so a tab stop move re-renders the two rows it changes, not every row -->
				{const tab = $derived(n.id === tabbable ? 0 : -1)}
				<!-- svelte-ignore a11y_click_events_have_key_events -->
				<li
					role="treeitem" data-id={n.id} aria-level={r.depth + 1} aria-setsize={r.size} aria-posinset={r.pos}
					aria-expanded={expandable(n) ? openSet.has(n.id) : undefined} aria-selected={selects ? sel : sel || undefined}
					aria-checked={checkable ? ARIA_CHECKED[checkState(n)] : undefined} aria-labelledby={nameIds(n)}
					aria-disabled={n.disabled} aria-describedby={descId(n)} tabindex={tab} data-selected={sel}
					data-cut={cut.includes(n.id) || (drag?.ids.includes(n.id) ?? false) || undefined}
					data-drop={over?.id === n.id ? over.pos : undefined}
				 {@attach cssvars(() => ({ 'padding-inline-start': `${r.depth * 18 + 4}px` }))}
					onkeydown={(e) => onKey(e, i)} onfocusin={() => (focusId = n.id)}
					onclick={(e) => { focusId = n.id; if (e.detail > 1 && clickAction === 'check') return; rowClick(n, { shift: e.shiftKey, mod: e.ctrlKey || e.metaKey }); }}
					ondblclick={() => { if (expandable(n)) toggle(n); activate(n); }}
					oncontextmenu={(e) => onContext(e, n)}
					onpointerdown={(e) => pointerDown(e, n)}
				>
					{#if expandable(n)}
						<button type="button" class="tw" tabindex="-1" aria-hidden="true" onclick={(e) => { e.stopPropagation(); toggle(n); }}>
							{#if loading.includes(n.id)}<Spinner size={14} />{:else}<Icon name={openSet.has(n.id) ? 'chevron-down' : 'chevron-right'} />{/if}
						</button>
					{:else}<span class="tw"></span>{/if}
					{#if checkable}
						<span class="ck" onclick={(e) => e.stopPropagation()} role="presentation">
							<Checkbox tabindex={-1} aria-label={L.select(n.label)} disabled={n.disabled} checked={checkState(n) === 'all'} indeterminate={checkState(n) === 'some'} onchange={() => toggleCheck(n)} />
						</span>
					{/if}
					{#if n.icon}<Icon name={n.icon} />{:else if expandable(n) || kids(n)}<Icon name="folder" />{:else}<Icon name="file" />{/if}
					<!-- the description shows as generated content (not text), so the row's visible text is its name (`aria-labelledby`); its text is the hidden `.desc`, the row's accessible description -->
					<span class="lbl" id={lblId(n)}>{n.label}{#if n.description}<span class="dv" data-desc={n.description} aria-hidden="true"></span>{/if}</span>
					{#if n.description}<span class="desc" id={descId(n)} hidden>{n.description}</span>{/if}
					{#if n.badge != null}<span class="bdg" id={badgeId(n)}><Badge dot={false}>{n.badge}</Badge></span>{/if}
					{#if nodeStatus}
						<!-- svelte-ignore a11y_no_static_element_interactions -->
						<span class="stat" id={statId(n)} onclick={(e) => e.stopPropagation()} ondblclick={(e) => e.stopPropagation()} onpointerdown={(e) => e.stopPropagation()}>{@render nodeStatus(n)}</span>
					{/if}
					{#if nodeActions && !n.disabled}
						<!-- svelte-ignore a11y_no_static_element_interactions -->
						<span class="acts" onclick={(e) => e.stopPropagation()} ondblclick={(e) => e.stopPropagation()} onpointerdown={(e) => e.stopPropagation()}>{@render nodeActions(n)}</span>
					{/if}
				</li>
			{/each}
		</ul>
	</div>
	<div class="sr" role="status" aria-live="polite">{live}</div>
	{#if tip}<TooltipTip anchor={tip.el} id="{uid}-tip" text={tip.text} textHidden />{/if}
</div>

{#if ctx}
	<div class="ctxpt" bind:this={ctxAnchor} {@attach cssvars(() => ({ 'left': `${ctx?.x}px` }))} {@attach cssvars(() => ({ 'top': `${ctx?.y}px` }))} aria-hidden="true"></div>
	{#if ctxAnchor}
		<Popover open={true} fixed anchor={ctxAnchor} onclose={closeMenu}>
			<Menu items={ctx.items} label={L.nodeActions} autofocus onclose={() => closeMenu(true)} />
		</Popover>
	{/if}
{/if}

<style>
	.wrap { position: relative; }
	.probe { position: absolute; width: 0; height: var(--tr-tree-row-h); visibility: hidden; pointer-events: none; }
	.scroll[data-scroll] { overflow: auto; }
	.tree { margin: 0; padding: 4px; list-style: none; }
	.tree[data-virtual] { padding-block: 0; }
	li { position: relative; display: flex; align-items: center; gap: 6px; height: var(--tr-tree-row-h); box-sizing: border-box; padding-inline-end: 8px; border-radius: var(--tr-radius-item, var(--tr-radius-sm)); color: var(--tr-on-surface); cursor: default; outline: none; user-select: none; }
	li:hover { background: var(--tr-surface-container-high); }
	li[data-selected='true'] { background: var(--tr-tree-selected-bg, var(--tr-row-selected-bg, color-mix(in srgb, var(--tr-primary-container) 60%, transparent))); box-shadow: var(--tr-tree-selected-edge, var(--tr-row-selected-edge, inset 3px 0 0 var(--tr-primary))); }
	li:focus-visible { box-shadow: inset 0 0 0 2px var(--tr-focus-color, var(--tr-primary)); }
	li[aria-disabled='true'] { opacity: 0.45; }
	li[data-cut] { opacity: 0.5; }
	li[data-drop='inside'] { outline: 2px solid var(--tr-primary); outline-offset: -2px; background: color-mix(in srgb, var(--tr-primary-container) 40%, transparent); }
	li[data-drop='before']::after, li[data-drop='after']::after { content: ''; position: absolute; inset-inline: 0; height: 2px; background: var(--tr-primary); pointer-events: none; }
	li[data-drop='before']::after { top: -1px; }
	li[data-drop='after']::after { bottom: -1px; }
	.tw { display: inline-grid; place-items: center; flex: none; width: 20px; height: 20px; padding: 0; border: 0; border-radius: var(--tr-radius-sm); background: none; color: var(--tr-on-surface-variant); cursor: pointer; }
	button.tw:hover { background: var(--tr-surface-container-highest); }
	.ck { display: inline-flex; }
	li > :global(svg) { color: var(--tr-on-surface-variant); }
	.lbl { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
	/* hidden actions are also unfocusable, so Tab only enters the actions of the focused / hovered row */
	.dv { margin-inline-start: 8px; color: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); }
	.dv::after { content: attr(data-desc); }
	.bdg { display: inline-flex; flex: none; }
	/* hidden actions take no clicks (a visibility: hidden box is not hit); visibility alone, so an app that shows them its own way (DiffFiles did) can still use them */
	.acts, .stat { display: inline-flex; flex: none; align-items: center; gap: 2px; }
	.acts { visibility: hidden; }
	li:hover .acts, li:focus-within .acts, [data-actions='always'] .acts { visibility: visible; }
	/* no hover to reveal them (a phone, a tablet, a touch screen, a laptop with a touch screen): always shown */
	@media (hover: none), (any-pointer: coarse) { .acts { visibility: visible; } }
	.sr { position: absolute; top: 0; left: 0; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
	.ctxpt { position: fixed; width: 0; height: 0; pointer-events: none; }
</style>
