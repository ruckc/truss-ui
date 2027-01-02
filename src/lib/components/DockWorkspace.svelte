<script module lang="ts">
	import type { IconSource, MenuEntry } from '../types.js';
	import type { DockSide } from '../dock.js';

	export type DockWorkspaceLabels = {
		/** Accessible name of a group's tab list; `n` is the group's place in the layout, from 1. */
		group: (n: number) => string;
		/** Accessible name of a divider, naming the two sides by their current tabs. */
		resize: (before: string, after: string) => string;
		/** Accessible name of a tab's close button. */
		closeTab: (tab: string) => string;
		/** Accessible name of a tab's ⋯ menu button and of its menu. */
		actions: (tab: string) => string;
		/** Screen-reader text after the title of a tab with unsaved changes. */
		unsavedChanges: string;
		/** Screen-reader text after the title of a busy tab. */
		busy: string;
		/** Shown in a workspace with no open tab. */
		empty: string;
		/** Menu item: move the tab into a new pane on the left. */
		splitLeft: string;
		/** Menu item: move the tab into a new pane on the right. */
		splitRight: string;
		/** Menu item: move the tab into a new pane above. */
		splitUp: string;
		/** Menu item: move the tab into a new pane below. */
		splitDown: string;
		/** Menu item: move the tab to the next group. */
		nextGroup: string;
		/** Menu item: move the tab to the previous group. */
		previousGroup: string;
		/** Menu item: show the tab's group alone. */
		maximize: string;
		/** Menu item: bring back the whole layout. */
		restore: string;
		/** Menu item: close the tab. */
		close: string;
		/** Menu item: close the group's other tabs. */
		closeOthers: string;
		/** Menu item: close the tabs to the right of this one in its group. */
		closeRight: string;
		/** Accessible name of the button, shown when a group's tabs do not fit its strip, that lists them all. */
		allTabs: string;
		/** In that list: a tab with unsaved changes. */
		unsavedShort: string;
		/** In that list: a busy tab. */
		busyShort: string;
		/** Announced (politely) after a tab moved within its group: its new position among the group's `count` tabs. */
		announceMove: (tab: string, position: number, count: number) => string;
		/** Announced after a tab moved into another group (stacked), `group` being that group's place in the layout, from 1. */
		announceStack: (tab: string, group: number) => string;
		/** Announced after a tab moved into a new pane on `side` of its target group. */
		announceSplit: (tab: string, side: DockSide) => string;
		/** Announced after a tab's group was maximized. */
		announceMaximize: (tab: string) => string;
		/** Announced after the whole layout came back from a maximize. */
		announceRestore: string;
		/** Announced after tabs closed (one or several at once). */
		announceClose: (tabs: string[]) => string;
	};
	const SIDE_WORDS: Record<DockSide, string> = { left: 'on the left', right: 'on the right', top: 'above', bottom: 'below' };
	const DEFAULTS: DockWorkspaceLabels = {
		group: (n) => `Tab group ${n}`,
		resize: (before, after) => `Resize ${before} and ${after}`,
		closeTab: (tab) => `Close ${tab}`,
		actions: (tab) => `${tab} actions`,
		unsavedChanges: ', unsaved changes',
		busy: ', busy',
		empty: 'No open tabs',
		splitLeft: 'Move to new pane on the left',
		splitRight: 'Move to new pane on the right',
		splitUp: 'Move to new pane above',
		splitDown: 'Move to new pane below',
		nextGroup: 'Move to next group',
		previousGroup: 'Move to previous group',
		maximize: 'Maximize',
		restore: 'Restore',
		close: 'Close',
		closeOthers: 'Close others',
		closeRight: 'Close to the right',
		allTabs: 'All tabs',
		unsavedShort: 'Unsaved',
		busyShort: 'Busy',
		announceMove: (tab, position, count) => `${tab} moved to position ${position} of ${count}`,
		announceStack: (tab, group) => `${tab} moved to tab group ${group}`,
		announceSplit: (tab, side) => `${tab} moved to a new pane ${SIDE_WORDS[side]}`,
		announceMaximize: (tab) => `Tab group of ${tab} maximized`,
		announceRestore: 'All tab groups restored',
		announceClose: (tabs) => (tabs.length === 1 ? `${tabs[0]} closed` : `${tabs.length} tabs closed`)
	};

	/** How DockWorkspace shows a tab. A tab id in the layout without a descriptor is left out of view (and kept in the layout). */
	export type DockTab = {
		title: string;
		icon?: IconSource;
		/** Unsaved changes: a dot, and "unsaved changes" in the tab's accessible name. */
		dirty?: boolean;
		/** Working: a spinner, and "busy" in the tab's accessible name. */
		busy?: boolean;
		/** Whether the user can close the tab (default `true`). */
		closable?: boolean;
		/**
		 * Keep the content mounted while the tab is hidden (default `true`), so its state survives. `false` unmounts it whenever it is not on
		 * screen. Reactive: turning it off for a hidden tab unmounts it at once; turning it on keeps the tab mounted from then on.
		 */
		keepMounted?: boolean;
		/** The app's own entries, at the top of the tab's ⋯ menu (and its context menu). */
		menu?: MenuEntry[];
	};

	/** What the `content` snippet gets with a tab id. */
	export type DockContentState = {
		/** The focused tab: the current tab of the focused group. */
		active: boolean;
		/** On screen: its group's current tab, and the group is shown (not hidden by a maximized group). Stop drawing when this is false. */
		visible: boolean;
		/** The content area's size in CSS pixels (0 before it is measured); the last size while hidden. */
		size: { width: number; height: number };
	};
</script>

<script lang="ts">
	import { setContext, tick, untrack, type Snippet } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import type { HTMLAttributes } from 'svelte/elements';
	import { useLabels } from '../labels.js';
	import { cssvars } from '../cssvars.js';
	import { startDrag } from '../drag.js';
	import { announce } from '../dnd.js';
	import { narrowBreakpoint } from '../breakpoints.js';
	import Icon from '../icons/Icon.svelte';
	import MenuButton from './MenuButton.svelte';
	import ContextMenu from './ContextMenu.svelte';
	import {
		closeTabs, findGroup, findNode, focusTab, groups, maximize, migrate as migrateLayout, moveTab, neighbourGroup, prune,
		resize, restore, splitWith, tabsOf, visibleTabs,
		type DockChange, type DockGroup, type DockLayout, type DockMigrate, type DockNode, type DockSplit, type DockTarget
	} from '../dock.js';

	let {
		layout = $bindable(),
		value,
		onchange,
		tabs,
		content,
		migrate,
		minSize = 120,
		collapseBelow = narrowBreakpoint(),
		collapsed = $bindable(false),
		oncollapse,
		onclose,
		empty,
		groupActions,
		ondropitem,
		acceptDrop,
		labels,
		class: klass = '',
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'class' | 'onchange' | 'onclose'> & {
		/**
		 * The layout (see `@ruckc/truss-ui/dock`), bound: every change the user makes is written back. Plain JSON, ready to save. A saved
		 * layout of another version goes through `migrate`; tab ids without a descriptor in `tabs` stay in it but are not shown.
		 */
		layout?: DockLayout;
		/** The layout, controlled: the workspace shows it and reports changes through `onchange` without writing anything back. Wins over `layout`. */
		value?: DockLayout;
		/**
		 * Called once per user action with the new layout and what changed (`{ type: 'move', tab, group, index }`, `'split'`, `'close'`, `'resize'`,
		 * ...): Close others and Close to the right are one `{ type: 'closeMany', tabs }`, and Maximize on a tab that was not focused is one
		 * `{ type: 'maximize', group, tab }` that also focuses it. An action that changes nothing calls nothing.
		 */
		onchange?: (layout: DockLayout, change: DockChange) => void;
		/** How each tab looks, by tab id. */
		tabs: Record<string, DockTab>;
		/** A tab's content, rendered once per tab and kept mounted while it moves between groups, splits or is maximized. */
		content: Snippet<[id: string, state: DockContentState]>;
		/** Turns a saved layout that is not version 1 into one (see `migrate` in `@ruckc/truss-ui/dock`). Anything still invalid shows an empty workspace. */
		migrate?: DockMigrate;
		/** Smallest width and height of a group, in pixels, when a divider is moved. */
		minSize?: number;
		/**
		 * Below this width of the workspace itself (its border box, not the window), in px, it shows one page: the focused tab in its group,
		 * with an All tabs menu and the arrow keys to switch between every shown tab. It always shows the layout's `active` tab; switching
		 * there is one `focus` change that writes `active` and that group's current tab, and nothing else (`maximized` stays). Expanding
		 * changes nothing.
		 * It expands again at `collapseBelow + 8`. Moves that need panes (split, next group, maximize) and dragging are off meanwhile.
		 * Default: the app's narrow breakpoint (`narrowBreakpoint()`, 640 unless configured); `0` never collapses.
		 */
		collapseBelow?: number;
		/**
		 * Bound, read-only: whether the workspace is collapsed (a value the app writes is put back). Its initial value is the guess for the
		 * server render and the first paint, until the workspace is measured: pass `true` on phones so they do not flash the wide layout.
		 */
		collapsed?: boolean;
		/** Called when the workspace collapses (`true`) or expands again (`false`), from the first measurement on. */
		oncollapse?: (collapsed: boolean) => void;
		/**
		 * Tabs are about to close, once per user action with every tab it closes: one for the close button, Delete, a middle click or
		 * Close, all of them for Close others and Close to the right. Return `false` (or a promise of `false`) to keep them open, e.g. to
		 * ask about unsaved changes first; a promise that rejects keeps them open too. While a promise is pending, closing those tabs again
		 * is ignored.
		 */
		onclose?: (ids: string[]) => boolean | void | Promise<boolean | void>;
		/** Shown in place of the "No open tabs" text when no tab is shown. */
		empty?: Snippet;
		/** Rendered at the end of each group's tab strip, after the tabs (a "+" that opens a tab there, say); it stays in view when the tabs overflow. */
		groupActions?: Snippet<[groupId: string]>;
		/**
		 * Something dragged in from outside the workspace (native drag and drop, a list row say) was dropped: on a group's content area
		 * (`{ group }`, stack), near its edge (`{ group, side }`, split) or on its strip (`{ group, index }`, the index in the layout's group).
		 * The workspace changes nothing itself: open the tab with `openTab` from `@ruckc/truss-ui/dock`. Never taken: tabs dragged inside the
		 * workspace (they move), native drags that start inside it (in a panel's content) unless `acceptDrop` takes them, drags the content already handled
		 * (`preventDefault`), and drags over an input, a textarea or an editable element, so text drops into them still work.
		 */
		ondropitem?: (data: DataTransfer, target: DockTarget) => void;
		/**
		 * Which native drags (by their `DataTransfer.types`) the workspace takes and previews. `inside` is true for a drag that started in
		 * a panel's content (a list row dragged onto another pane, say): those are taken only when this returns `true`. Default (no
		 * `acceptDrop`): every drag from outside once `ondropitem` is set, none from inside. The workspace's own tab drags never come here.
		 */
		acceptDrop?: (types: readonly string[], from: { inside: boolean }) => boolean;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<DockWorkspaceLabels>;
		/** Added to the root element's classes. */
		class?: string;
	} = $props();

	const L = useLabels('DockWorkspace', DEFAULTS, () => labels);
	const uid = $props.id();
	// a Page inside a panel takes its narrow padding from the panel's width, not the window's
	setContext('tr-contained', true);

	const full = $derived(migrateLayout(value ?? layout, migrate));
	// own keys only: a tab id such as "constructor" or "__proto__" is not known through the prototype
	const known = (id: string) => Object.hasOwn(tabs, id);
	const view = $derived(prune(full, known));
	/** The operations pick only tabs with a descriptor to take a moved or closed tab's place. */
	const pick = { keep: known };
	// the workspace's own width (border box): below `collapseBelow` it shows one group (`disp`) and leaves the layout alone
	let width = $state(0);
	/** Expanding again needs this much more than `collapseBelow`, so a width at the edge does not flip back and forth. */
	const HYSTERESIS = 8;
	// before the first measurement (server render, first paint) the `collapsed` the app passed is the guess
	let narrow = $state(untrack(() => collapsed));
	let reported = untrack(() => collapsed);
	$effect(() => {
		const w = width, below = collapseBelow;
		if (!w) return;
		untrack(() => {
			narrow = below > 0 && w < below + (narrow ? HYSTERESIS : 0);
		});
	});
	$effect(() => {
		const c = narrow;
		void collapsed;
		untrack(() => {
			// the binding is ours: a value the app writes is put back
			if (collapsed !== reported) collapsed = reported;
			if (!width || c === reported) return;
			reported = c;
			collapsed = c;
			oncollapse?.(c);
		});
	});
	/** Every shown tab, in layout order (what the collapsed workspace switches between). */
	const allShown = $derived(tabsOf(view));
	/** The tab the collapsed workspace shows: always the layout's focused tab (so an app that sets `active`, on Back say, shows it at once). */
	const current = $derived(view.active ?? allShown[0]);
	/**
	 * What is on screen: the view, or collapsed, the focused tab's group holding that tab alone (one page; the All tabs button lists the
	 * rest).
	 */
	const disp = $derived.by((): DockLayout => {
		const t = allShown;
		if (!narrow || !t.length) return view;
		const a = current!;
		return { version: 1, root: { type: 'group', id: findGroup(view, a)!.id, tabs: [a], active: a }, active: a };
	});
	const shown = $derived(disp.maximized ? findNode(disp, disp.maximized)! : disp.root);
	const groupList = $derived(disp.maximized ? groups(disp).filter((g) => g.id === disp.maximized) : groups(disp));
	const visible = $derived(new Set(visibleTabs(disp)));
	const focusedGroup = $derived(disp.active === undefined ? undefined : findGroup(disp, disp.active)?.id);
	// the view holds only tabs with a descriptor
	const desc = (id: string): DockTab => tabs[id];

	// DOM ids: tab ids are the app's strings, so each gets a number
	const domKeys = new Map<string, number>();
	const key = (id: string) => {
		let k = domKeys.get(id);
		if (k === undefined) domKeys.set(id, (k = domKeys.size));
		return k;
	};
	const tabDom = (id: string) => `${uid}-tab-${key(id)}`;
	const panelDom = (id: string) => `${uid}-panel-${key(id)}`;

	// ───────────── changes
	const same = (a: DockLayout, b: DockLayout) => JSON.stringify(a) === JSON.stringify(b);
	/** Applies one user action: reports it once when it changed something, and writes the result back (unless controlled by `value`). */
	function apply(f: (l: DockLayout) => DockLayout, change: DockChange, say?: (next: DockLayout) => string) {
		const next = f(full);
		if (same(next, full)) return;
		onchange?.(next, change);
		if (value === undefined) layout = next;
		// announced once the layout shows the change (a controlled parent may refuse it)
		if (say) tick().then(() => { if (same(full, next)) announce(say(next)); });
	}
	const titleOf = (id: string) => desc(id).title;
	/** Where tab `id` is in a layout's view: its group's place (from 1), its position (from 1) and the group's tab count. */
	function placeOf(l: DockLayout, id: string) {
		const gs = groups(prune(l, known));
		const g = gs.find((x) => x.tabs.includes(id))!;
		return { group: gs.indexOf(g) + 1, position: g.tabs.indexOf(id) + 1, count: g.tabs.length };
	}
	const tabEl = (id: string) => root?.querySelector<HTMLElement>(`#${CSS.escape(tabDom(id))}`);
	/** Scrolls a group's strip (only the strip) so the tab is in view. */
	function reveal(el: HTMLElement) {
		const list = el.closest<HTMLElement>('.list'), t = el.closest<HTMLElement>('.tab')!;
		if (!list) return;
		const lr = list.getBoundingClientRect(), tr = t.getBoundingClientRect();
		if (tr.left < lr.left) list.scrollLeft -= lr.left - tr.left;
		else if (tr.right > lr.right) list.scrollLeft += tr.right - lr.right;
	}
	/** Focuses the tab once the change has rendered, scrolling its strip to it. */
	const refocus = (id: string) =>
		tick().then(() => {
			const el = tabEl(id);
			if (!el) return;
			el.focus({ preventScroll: true });
			reveal(el);
		});

	function select(id: string) {
		// collapsed, a maximized group is out of sight, not over: it stays for when the workspace is wide again
		apply((l) => focusTab(l, id, { keepMaximized: narrow }), { type: 'focus', tab: id });
	}
	/**
	 * The index in the full group (which may hold tabs without a descriptor) for position `at` among the group's shown tabs, `id` left
	 * out: before the shown tab now at `at`, or just after the last shown one when it goes at the end.
	 */
	function fullIndex(group: string, id: string | undefined, at: number) {
		const all = (findNode(full, group) as DockGroup).tabs.filter((t) => t !== id);
		const shown = (findNode(view, group) as DockGroup).tabs.filter((t) => t !== id);
		return at < shown.length ? all.indexOf(shown[at]) : shown.length ? all.indexOf(shown[shown.length - 1]) + 1 : all.length;
	}
	/** Moves `id` into `group` at position `at` among its shown tabs. */
	function move(id: string, group: string, at: number) {
		if (narrow) return;
		const index = fullIndex(group, id, at);
		const within = findGroup(view, id)!.id === group;
		apply((l) => moveTab(l, id, { group, index }, pick), { type: 'move', tab: id, group, index }, (next) => {
			const p = placeOf(next, id);
			return within ? L.announceMove(titleOf(id), p.position, p.count) : L.announceStack(titleOf(id), p.group);
		});
		refocus(id);
	}
	function split(id: string, group: string, side: DockSide) {
		if (narrow) return;
		apply((l) => splitWith(l, id, group, side, pick), { type: 'split', tab: id, group, side }, () => L.announceSplit(titleOf(id), side));
		refocus(id);
	}
	function toGroup(id: string, step: 1 | -1) {
		if (narrow) return;
		const from = findGroup(view, id);
		const to = from && neighbourGroup(view, from.id, step);
		if (to) move(id, to, (findNode(view, to) as DockGroup).tabs.length);
	}
	function toggleMax(id: string) {
		if (narrow) return;
		const g = findGroup(view, id)!;
		if (view.maximized) apply((l) => restore(l), { type: 'restore' }, () => L.announceRestore);
		else apply((l) => maximize(l, { tab: id }), { type: 'maximize', group: g.id, tab: id }, () => L.announceMaximize(titleOf(id)));
		refocus(id);
	}
	const closable = (id: string) => known(id) && desc(id).closable !== false;
	/**
	 * Closes these tabs as one change (asking `onclose` about each). A focused tab that closed hands focus to the tab the layout now
	 * focuses; if the layout did not change (a controlled parent that ignored it), focus stays where it is.
	 */
	/** Tabs waiting for an asynchronous `onclose`, each with a token; a tab that leaves the layout loses its token, so a later answer skips it. */
	const pending = new Map<string, object>();
	$effect(() => {
		const open = new Set(tabsOf(full));
		untrack(() => { for (const id of [...pending.keys()]) if (!open.has(id)) pending.delete(id); });
	});
	let alive = true;
	$effect(() => () => { alive = false; });
	async function close(ids: string[]) {
		let ok = ids.filter((id) => closable(id) && !pending.has(id));
		if (!ok.length) return;
		const had = root!.contains(document.activeElement);
		const asked = onclose?.(ok);
		if (typeof (asked as PromiseLike<unknown> | undefined)?.then === 'function') {
			const mine = ok.map((id) => { const t = {}; pending.set(id, t); return [id, t] as const; });
			let answer: boolean | void = false;
			try { answer = await asked; } catch { /* a rejected confirmation keeps the tabs */ }
			ok = mine.filter(([id, t]) => pending.get(id) === t).map(([id]) => id);
			for (const [id, t] of mine) if (pending.get(id) === t) pending.delete(id);
			if (!alive || answer === false) return;
		} else if (asked === false) return;
		shut(ok.filter((id) => closable(id) && !!findGroup(full, id)), had);
	}
	function shut(ok: string[], had: boolean) {
		if (!ok.length) return;
		const titles = ok.map(titleOf);
		apply((l) => closeTabs(l, ok, pick), ok.length === 1 ? { type: 'close', tab: ok[0] } : { type: 'closeMany', tabs: ok }, () => L.announceClose(titles));
		if (had) tick().then(() => { if (!root!.contains(document.activeElement) && full.active !== undefined) refocus(full.active); });
	}

	// ───────────── which contents are mounted: each stays in one keyed layer, in the order it first mounted, so a move never re-inserts it
	let order: string[] = [];
	const mounted = $derived.by(() => {
		const open = new Set(tabsOf(view));
		const had = new Set(order);
		const next = order.filter((id) => open.has(id) && (visible.has(id) || (had.has(id) && tabs[id]?.keepMounted !== false)));
		for (const id of visible) if (!next.includes(id)) next.push(id);
		order = next;
		return next;
	});

	// ───────────── measuring: every group's content area, relative to the root, so each panel can be laid over it
	type Rect = { x: number; y: number; w: number; h: number };
	let root = $state<HTMLDivElement>();
	let rects = $state<Record<string, Rect>>({});
	let splitPx = $state<Record<string, number>>({});
	// element -> group or split id (an element, not an id, is the key: a keyed block can hold the new element before the old one is gone)
	const areas = new Map<HTMLElement, string>();
	const splits = new Map<HTMLElement, string>();
	const lists = new Map<HTMLElement, string>();
	/** Groups whose tabs do not fit their strip: those get the All tabs button. */
	let overflow = $state<Record<string, boolean>>({});
	let ro: ResizeObserver | undefined;
	// runs once the root is attached (from effects and the observer it owns)
	function measure() {
		const el0 = root!;
		const r0 = el0.getBoundingClientRect();
		const next: Record<string, Rect> = {};
		for (const [el, g] of areas) {
			const r = el.getBoundingClientRect();
			next[g] = { x: r.left - r0.left - el0.clientLeft, y: r.top - r0.top - el0.clientTop, w: r.width, h: r.height };
		}
		const px: Record<string, number> = {};
		for (const [el, s] of splits) px[s] = el.dataset.dir === 'row' ? el.clientWidth : el.clientHeight;
		if (JSON.stringify(next) !== JSON.stringify(untrack(() => rects))) rects = next;
		if (JSON.stringify(px) !== JSON.stringify(untrack(() => splitPx))) splitPx = px;
		const over: Record<string, boolean> = {};
		for (const [el, g] of lists) if (el.scrollWidth > el.clientWidth + 1) over[g] = true;
		if (JSON.stringify(over) !== JSON.stringify(untrack(() => overflow))) overflow = over;
		if (el0.offsetWidth !== untrack(() => width)) width = el0.offsetWidth;
	}
	const observer = () => (ro ??= new ResizeObserver(() => measure()));
	const track = (map: Map<HTMLElement, string>, id: string): Attachment<HTMLElement> => (el) => {
		map.set(el, id);
		observer().observe(el);
		return () => {
			map.delete(el);
			ro?.unobserve(el);
		};
	};
	const rootAttach: Attachment<HTMLDivElement> = (el) => {
		root = el;
		observer().observe(el);
		return () => {
			ro?.disconnect();
			ro = undefined;
		};
	};
	// positions move without any size changing (two groups trade places): measure after every layout render
	$effect(() => {
		void shown;
		void mounted;
		// titles and marks change the strip's width too (the All tabs button)
		for (const id of allShown) void [desc(id).title, desc(id).dirty, desc(id).busy, desc(id).icon];
		measure();
	});

	/**
	 * Each mounted panel's box: its group's content area, or while that is being measured again (a group just created or re-keyed), the box
	 * it had last, so a panel once placed is never hidden again (which would drop the focus inside it). Only a panel never placed has none.
	 */
	let lastBox: Record<string, Rect> = {};
	const boxes = $derived.by(() => {
		const out: Record<string, Rect> = {};
		for (const id of mounted) {
			const g = findGroup(disp, id);
			const r = (g && rects[g.id]) ?? lastBox[id];
			if (r) out[id] = r;
		}
		lastBox = out;
		return out;
	});
	function stateOf(id: string): DockContentState {
		const r = boxes[id];
		return { active: disp.active === id, visible: visible.has(id), size: { width: r?.w ?? 0, height: r?.h ?? 0 } };
	}
	function panelVars(id: string) {
		const r = boxes[id];
		return r ? { '--x': `${r.x}px`, '--y': `${r.y}px`, '--w': `${r.w}px`, '--h': `${r.h}px` } : {};
	}

	// ───────────── dividers
	const DIV = 1;
	/** The least a node needs along a split direction: a group's `minSize`, the sum or the largest of a split's children. */
	function minAlong(n: DockNode, dir: 'row' | 'column'): number {
		if (n.type === 'group') return minSize;
		const m = n.children.map((c) => minAlong(c, dir));
		return n.dir === dir ? m.reduce((t, x) => t + x, 0) + DIV * (m.length - 1) : Math.max(...m);
	}
	const nameOf = (n: DockNode): string => (n.type === 'group' ? desc(n.active!).title : nameOf(n.children[0]));
	/** The divider before child `i`, as a share (0-100) of the pair it sits between, and the limits the minimum sizes allow. */
	function pair(s: DockSplit, i: number) {
		const a = s.sizes[i - 1], b = s.sizes[i];
		const total = (splitPx[s.id] ?? 0) - DIV * (s.children.length - 1);
		const px = total > 0 ? (total * (a + b)) / 100 : 0;
		const lo = px ? Math.min(50, (100 * minAlong(s.children[i - 1], s.dir)) / px) : 0;
		const hi = px ? Math.max(50, 100 - (100 * minAlong(s.children[i], s.dir)) / px) : 100;
		return { a, b, now: (100 * a) / (a + b), lo, hi, px };
	}
	function setPair(s: DockSplit, i: number, p: number) {
		const { a, b, lo, hi } = pair(s, i);
		const q = Math.min(hi, Math.max(lo, p));
		const sizes = [...s.sizes];
		sizes[i - 1] = ((a + b) * q) / 100;
		sizes[i] = ((a + b) * (100 - q)) / 100;
		apply((l) => resize(l, s.id, sizes, s.children.map((c) => c.id)), { type: 'resize', split: s.id, sizes });
	}
	function onDividerKey(e: KeyboardEvent, s: DockSplit, i: number) {
		const { now, lo, hi } = pair(s, i);
		const row = s.dir === 'row';
		const step = e.shiftKey ? 10 : 2;
		if (e.key === (row ? 'ArrowLeft' : 'ArrowUp')) setPair(s, i, now - step);
		else if (e.key === (row ? 'ArrowRight' : 'ArrowDown')) setPair(s, i, now + step);
		else if (e.key === 'Home') setPair(s, i, lo);
		else if (e.key === 'End') setPair(s, i, hi);
		else if (e.key === 'Enter') setPair(s, i, 50);
		else return;
		e.preventDefault();
	}
	let stopDrag: (() => void) | undefined;
	$effect(() => () => stopDrag?.());
	let resizing = $state(false);
	function onDividerDown(e: PointerEvent, s: DockSplit, i: number) {
		const start = pair(s, i);
		const px = start.px || 1; // not measured yet: any movement reaches a limit
		const row = s.dir === 'row';
		stopDrag = startDrag(e, {
			cursor: row ? 'col-resize' : 'row-resize',
			target: e.currentTarget as Element,
			move: (_, dx, dy) => setPair(s, i, start.now + (100 * (row ? dx : dy)) / px),
			end: () => ((stopDrag = undefined), (resizing = false))
		});
		resizing = !!stopDrag;
	}

	// ───────────── tab keys
	function onTabKey(e: KeyboardEvent, g: DockGroup, id: string) {
		const mod = e.ctrlKey || e.metaKey;
		const i = g.tabs.indexOf(id);
		const k = e.key;
		const arrows: Record<string, DockSide> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'top', ArrowDown: 'bottom' };
		if (e.altKey && e.shiftKey && arrows[k]) split(id, g.id, arrows[k]);
		else if (e.altKey && e.shiftKey && (k === 'PageDown' || k === 'PageUp')) toGroup(id, k === 'PageDown' ? 1 : -1);
		else if (e.altKey && e.shiftKey && k === 'Enter') toggleMax(id);
		else if (mod && e.shiftKey && (k === 'ArrowLeft' || k === 'ArrowRight')) move(id, g.id, Math.max(0, Math.min(g.tabs.length - 1, i + (k === 'ArrowLeft' ? -1 : 1))));
		else if (k === 'Delete' && !e.altKey && !mod) close([id]);
		else if (!e.altKey && !mod && !e.shiftKey && (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'Home' || k === 'End')) {
			const seq = narrow ? allShown : g.tabs;
			const j = seq.indexOf(id);
			const to = seq[k === 'Home' ? 0 : k === 'End' ? seq.length - 1 : (j + (k === 'ArrowLeft' ? -1 : 1) + seq.length) % seq.length];
			select(to);
			refocus(to);
		} else return;
		e.preventDefault();
	}
	/** The group the keyboard is in: the one holding the focused element (a tab or a panel), else the focused group. */
	function currentGroup(): DockGroup | undefined {
		const el = document.activeElement?.closest<HTMLElement>('[data-group], [data-panel]');
		const id = el?.dataset.group ?? (el?.dataset.panel !== undefined ? findGroup(disp, el.dataset.panel)?.id : undefined) ?? focusedGroup;
		return groupList.find((g) => g.id === id && g.tabs.length) ?? groupList.find((g) => g.tabs.length);
	}
	/**
	 * Workspace keys. A key the content already handled (`preventDefault`) is left alone, and from inside a panel only F6 is taken, so
	 * an editor keeps Ctrl+PageUp/PageDown; those cycle the group's tabs from its tab strip.
	 */
	function onRootKey(e: KeyboardEvent) {
		if (e.defaultPrevented) return;
		const inStrip = !!(e.target as Element).closest('.strip');
		const g = currentGroup();
		if (e.key === 'F6' && !e.ctrlKey && !e.metaKey && !e.altKey) {
			// no tab anywhere: nothing to move to
			if (!g) return;
			const list = groupList.filter((x) => x.tabs.length);
			const i = list.indexOf(g);
			const to = list[(i + (e.shiftKey ? -1 : 1) + list.length) % list.length];
			const id = to.active ?? to.tabs[0];
			select(id);
			refocus(id);
		} else if (inStrip && g && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key === 'PageDown' || e.key === 'PageUp')) {
			const seq = narrow ? allShown : g.tabs;
			const i = seq.indexOf(g.active!);
			const to = seq[(i + (e.key === 'PageDown' ? 1 : -1) + seq.length) % seq.length];
			select(to);
			refocus(to);
		} else return;
		e.preventDefault();
	}

	// ───────────── menus
	function menuFor(g: DockGroup, id: string): MenuEntry[] {
		// collapsed, the group on screen stands for every shown tab
		const seq = narrow ? allShown : g.tabs;
		const i = seq.indexOf(id);
		const others = seq.filter((t) => t !== id && closable(t));
		const right = seq.slice(i + 1).filter(closable);
		const alone = g.tabs.length < 2;
		const single = groups(view).length < 2;
		const own = desc(id).menu ?? [];
		const closing: MenuEntry[] = [
			{ label: L.closeOthers, icon: 'ban', danger: true, disabled: !others.length, onselect: () => close(others) },
			{ label: L.closeRight, icon: 'chevron-right', danger: true, disabled: !right.length, onselect: () => close(right) },
			{ label: L.close, icon: 'cross', danger: true, shortcut: 'delete', disabled: !closable(id), onselect: () => close([id]) }
		];
		const mine = [...own, ...(own.length ? [{ divider: true } as const] : [])];
		// collapsed: one group on screen, so the moves that need panes are left out
		if (narrow) return [...mine, ...closing];
		return [
			...mine,
			{ label: L.splitLeft, icon: 'arrow-left', shortcut: 'alt+shift+left', disabled: alone, onselect: () => split(id, g.id, 'left') },
			{ label: L.splitRight, icon: 'arrow-right', shortcut: 'alt+shift+right', disabled: alone, onselect: () => split(id, g.id, 'right') },
			{ label: L.splitUp, icon: 'arrow-up', shortcut: 'alt+shift+up', disabled: alone, onselect: () => split(id, g.id, 'top') },
			{ label: L.splitDown, icon: 'arrow-down', shortcut: 'alt+shift+down', disabled: alone, onselect: () => split(id, g.id, 'bottom') },
			{ label: L.nextGroup, icon: 'chevrons-right', shortcut: 'alt+shift+pagedown', disabled: single, onselect: () => toGroup(id, 1) },
			{ label: L.previousGroup, icon: 'chevrons-left', shortcut: 'alt+shift+pageup', disabled: single, onselect: () => toGroup(id, -1) },
			view.maximized
				? { label: L.restore, icon: 'minimize', shortcut: 'alt+shift+enter', onselect: () => toggleMax(id) }
				: { label: L.maximize, icon: 'expand', shortcut: 'alt+shift+enter', disabled: single, onselect: () => toggleMax(id) },
			{ divider: true },
			...closing
		];
	}
	/** The All tabs list of a group whose tabs overflow: every tab, the current one checked, marks as text; choosing one shows it. */
	function allFor(g: DockGroup): MenuEntry[] {
		return (narrow ? allShown : g.tabs).map((id) => {
			const d = desc(id);
			const meta = [d.dirty ? L.unsavedShort : '', d.busy ? L.busyShort : ''].filter(Boolean).join(', ');
			return { label: d.title, icon: d.icon, checked: id === (narrow ? current : g.active), ...(meta ? { meta } : {}), onselect: () => { select(id); refocus(id); } };
		});
	}
	function contextFor(g: DockGroup, target: Element | null): MenuEntry[] {
		const id = target?.closest<HTMLElement>('[data-tab]')?.dataset.tab;
		return id ? menuFor(g, id) : [];
	}

	// ───────────── dragging tabs: onto a strip reorders or stacks at that place, onto a content area's middle stacks, onto its edge splits
	type Drop = { group: string; index: number; at?: number } | { group: string; side: DockSide } | { group: string; stack: true };
	let drag = $state<{ id: string; drop: Drop | null } | null>(null);
	/** The drop under (x, y) for tab `id` (left out for a drag from outside, which no group holds). */
	function hit(x: number, y: number, id?: string): Drop | null {
		const from = (id === undefined ? undefined : findGroup(disp, id)) ?? { id: '', tabs: [] as string[] };
		for (const sec of root!.querySelectorAll<HTMLElement>('[data-group]')) {
			const r = sec.getBoundingClientRect();
			if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
			const gid = sec.dataset.group!;
			const strip = sec.querySelector<HTMLElement>('.strip')!.getBoundingClientRect();
			if (y <= strip.bottom) {
				const mids = [...sec.querySelectorAll<HTMLElement>('[data-tab]')].map((t) => { const b = t.getBoundingClientRect(); return b.left + b.width / 2; });
				const at = mids.filter((m) => m < x).length;
				const index = gid === from.id && from.tabs.indexOf(id as string) < at ? at - 1 : at;
				return gid === from.id && index === from.tabs.indexOf(id as string) ? null : { group: gid, index, at };
			}
			const fx = (x - r.left) / r.width, fy = (y - strip.bottom) / Math.max(1, r.bottom - strip.bottom);
			const edges: [number, DockSide][] = [[fx, 'left'], [1 - fx, 'right'], [fy, 'top'], [1 - fy, 'bottom']];
			const [d, side] = edges.reduce((m, e) => (e[0] < m[0] ? e : m));
			const mine = gid === from.id;
			if (d < 0.25) return mine && from.tabs.length < 2 ? null : { group: gid, side };
			return mine ? null : { group: gid, stack: true };
		}
		return null;
	}
	/** Escape while a tab is dragged: the drag ends with no drop (capture phase, before anything under the pointer sees it). */
	let offEscape: (() => void) | undefined;
	function watchEscape() {
		const onKey = (ev: KeyboardEvent) => {
			if (ev.key !== 'Escape') return;
			ev.preventDefault();
			ev.stopPropagation();
			stopDrag?.();
			stopDrag = undefined;
			drag = null;
			offEscape?.();
		};
		window.addEventListener('keydown', onKey, true);
		offEscape = () => { window.removeEventListener('keydown', onKey, true); offEscape = undefined; };
	}
	$effect(() => () => offEscape?.());
	function onTabDown(e: PointerEvent, id: string) {
		if (narrow || (e.target as HTMLElement).closest('.close, .more')) return;
		stopDrag = startDrag(e, {
			threshold: 5,
			cursor: 'grabbing',
			target: e.currentTarget as Element,
			move: (ev) => {
				// the drag is live once it passes the threshold
				if (!offEscape) watchEscape();
				drag = { id, drop: hit(ev.clientX, ev.clientY, id) };
			},
			end: (_, cancelled) => {
				stopDrag = undefined;
				offEscape?.();
				const d = drag;
				drag = null;
				if (cancelled || !d?.drop) return;
				const t = d.drop;
				if ('side' in t) split(d.id, t.group, t.side);
				else move(d.id, t.group, 'stack' in t ? (findNode(view, t.group) as DockGroup).tabs.length : t.index);
			}
		});
	}
	// ───────────── native drags from outside the workspace (ondropitem): the same targets and previews, no tab of ours moving
	let outside = $state<Drop | null>(null);
	/** A native drag that started inside the workspace (in a panel's content): never an outside drop. */
	let inner = false;
	const editable = (t: EventTarget | null) => !!(t as Element | null)?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])');
	function takes(e: DragEvent) {
		if (!ondropitem || e.defaultPrevented || editable(e.target) || !e.dataTransfer) return false;
		const types = [...e.dataTransfer.types];
		// a drag that started in a panel only when acceptDrop says so; any other one unless acceptDrop says no
		return inner ? acceptDrop?.(types, { inside: true }) === true : (acceptDrop?.(types, { inside: false }) ?? true);
	}
	$effect(() => {
		const clear = () => { outside = null; inner = false; };
		const leave = (e: DragEvent) => { if (!e.relatedTarget) outside = null; };
		window.addEventListener('dragend', clear);
		window.addEventListener('drop', clear);
		document.addEventListener('dragleave', leave);
		return () => {
			window.removeEventListener('dragend', clear);
			window.removeEventListener('drop', clear);
			document.removeEventListener('dragleave', leave);
			outside = null;
		};
	});
	function onOutsideOver(e: DragEvent) {
		if (drag || !takes(e)) {
			if (!drag) outside = null;
			return;
		}
		e.preventDefault();
		let t = hit(e.clientX, e.clientY);
		// collapsed: no panes to split into
		if (narrow && t && 'side' in t) t = { group: t.group, stack: true };
		outside = t;
		e.dataTransfer!.dropEffect = t ? 'copy' : 'none';
	}
	function onOutsideLeave(e: DragEvent) {
		if (!root!.contains(e.relatedTarget as Node | null)) outside = null;
	}
	function onOutsideDrop(e: DragEvent) {
		const t = outside;
		outside = null;
		if (!t || !takes(e)) return;
		e.preventDefault();
		// collapsed, the strip holds the current tab alone: before it or after it in its group
		const at = (i: number) => {
			if (!narrow) return fullIndex(t.group, undefined, i);
			const k = (findNode(full, t.group) as DockGroup).tabs.indexOf(current!);
			return i === 0 ? k : k + 1;
		};
		const target: DockTarget = 'side' in t ? { group: t.group, side: t.side } : 'stack' in t ? { group: t.group } : { group: t.group, index: at(t.index) };
		ondropitem!(e.dataTransfer!, target);
	}
	/** The drop in progress: a tab of ours, or something from outside. */
	const preview = $derived(drag?.drop ?? outside);
	/** The box the drop indicator covers: the content area for a stack, its half for a split. */
	const dropVars = $derived.by(() => {
		const t = preview;
		const r = t && !('index' in t) ? rects[t.group] : undefined;
		if (!t || !r) return null;
		const side = 'side' in t ? t.side : undefined;
		const x = side === 'right' ? r.x + r.w / 2 : r.x, y = side === 'bottom' ? r.y + r.h / 2 : r.y;
		const w = side === 'left' || side === 'right' ? r.w / 2 : r.w, h = side === 'top' || side === 'bottom' ? r.h / 2 : r.h;
		return { '--x': `${x}px`, '--y': `${y}px`, '--w': `${w}px`, '--h': `${h}px` };
	});
	/** What the preview shows: `stack` (the whole content area) or the side of a split (that half). */
	const dropKind = $derived(preview && 'side' in preview ? preview.side : 'stack');
	const dropMark = (g: DockGroup, i: number) => {
		const t = preview;
		if (!t || !('index' in t) || t.group !== g.id) return undefined;
		return t.at === i ? 'before' : t.at === g.tabs.length && i === g.tabs.length - 1 ? 'after' : undefined;
	};

	/**
	 * Moves focus to tab `id` (`'tab'`, its tab in the strip) or into its content (`'panel'`), making it the focused tab first, and waiting
	 * for the layout to show it (call it right after opening a tab). Resolves to whether the tab was there to focus.
	 */
	let focusGen = 0;
	/** The next frame, or a short timeout in a hidden page (no frames run there). */
	const frame = () => new Promise<void>((res) => (document.hidden ? setTimeout(res, 16) : requestAnimationFrame(() => res())));
	export async function focus(id: string, where: 'tab' | 'panel' = 'tab'): Promise<boolean> {
		const gen = ++focusGen;
		// superseded by a later call, or unmounted meanwhile
		const stale = () => !alive || gen !== focusGen;
		for (let i = 0; i < 20; i++) {
			await tick();
			if (stale()) return false;
			if (findGroup(view, id)) break;
			await frame();
		}
		if (stale() || !findGroup(view, id)) return false;
		if (disp.active !== id) select(id);
		for (let i = 0; i < 20; i++) {
			await tick();
			if (stale()) return false;
			const el = where === 'tab' ? tabEl(id) : root?.querySelector<HTMLElement>(`#${CSS.escape(panelDom(id))}[data-placed="true"]:not([hidden])`);
			if (el) {
				el.focus({ preventScroll: where === 'tab' });
				if (where === 'tab') reveal(el);
				// a placement that lands a frame later must not have taken the focus away
				await frame();
				if (stale()) return false;
				if (!el.isConnected) return false;
				if (!el.contains(document.activeElement)) el.focus({ preventScroll: where === 'tab' });
				return true;
			}
			await frame();
		}
		return false;
	}
	function onPanelFocus(id: string) {
		if (disp.active !== id) select(id);
	}
</script>

{#snippet node(n: DockNode)}
	{#if n.type === 'group'}
		{@render group(n)}
	{:else}
		<div class="split" data-dir={n.dir} data-split={n.id} {@attach track(splits, n.id)}>
			{#each n.children as c, i (c.id)}
				{#if i > 0}
					{const p = $derived(pair(n, i))}
					<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
					<div
						class="divider" role="separator" tabindex="0" aria-orientation={n.dir === 'row' ? 'vertical' : 'horizontal'}
						aria-label={L.resize(nameOf(n.children[i - 1]), nameOf(c))}
						aria-valuenow={Math.round(p.now)} aria-valuemin={Math.round(p.lo)} aria-valuemax={Math.round(p.hi)}
						onpointerdown={(e) => onDividerDown(e, n, i)} ondblclick={() => setPair(n, i, 50)} onkeydown={(e) => onDividerKey(e, n, i)}
					></div>
				{/if}
				<div class="cell" {@attach cssvars(() => ({ '--grow': n.sizes[i] }))}>{@render node(c)}</div>
			{/each}
		</div>
	{/if}
{/snippet}

{#snippet group(g: DockGroup)}
	<section class="group" data-group={g.id} data-focused={focusedGroup === g.id}>
		{#if g.tabs.length}
			<ContextMenu label={L.actions(desc(g.active!).title)} onopen={(e) => contextFor(g, e.target)}>
				<div class="strip">
					<!-- the tab list owns the tabs through aria-owns, so each tab's close and ⋯ buttons sit beside it, not inside the list -->
					<!-- svelte-ignore a11y_interactive_supports_focus -->
					<div class="owner" role="tablist" aria-label={L.group(groupList.indexOf(g) + 1)} aria-owns={g.tabs.map(tabDom).join(' ')}></div>
					<div class="list" {@attach track(lists, g.id)}>
						{#each g.tabs as id, i (id)}
							{const d = $derived(desc(id))}
							<!-- svelte-ignore a11y_no_static_element_interactions -->
							<div
								class="tab" data-tab={id} data-active={id === g.active} data-dragging={drag?.id === id} data-drop={dropMark(g, i)}
								onpointerdown={(e) => onTabDown(e, id)}
								onmousedown={(e) => { if (e.button === 1) e.preventDefault(); }}
								onauxclick={(e) => { if (e.button === 1 && closable(id) && !(e.target as Element).closest('.more, .close')) close([id]); }}
							>
								<button
									type="button" class="main" role="tab" id={tabDom(id)} aria-selected={id === g.active} tabindex={id === g.active ? 0 : -1}
									aria-controls={mounted.includes(id) ? panelDom(id) : undefined}
									onclick={() => select(id)} onkeydown={(e) => onTabKey(e, g, id)}
								>{#if d.icon}<Icon name={d.icon} />{/if}<span class="lbl">{d.title}</span>{#if d.busy}<span class="spin" aria-hidden="true"></span><span class="tr-visually-hidden">{L.busy}</span>{/if}{#if d.dirty}<span class="dot" aria-hidden="true"></span><span class="tr-visually-hidden">{L.unsavedChanges}</span>{/if}</button>
								{#if closable(id)}
									<button type="button" class="close" tabindex="-1" aria-label={L.closeTab(d.title)} onclick={() => close([id])}><Icon name="cross" /></button>
								{/if}
								<span class="more"><MenuButton label={L.actions(d.title)} icon="more" iconOnly variant="minimal" size="sm" align="end" tabindex={-1} items={menuFor(g, id)} /></span>
							</div>
						{/each}
					</div>
					{#if groupActions}<span class="actions">{@render groupActions(g.id)}</span>{/if}
					{#if overflow[g.id] || (narrow && allShown.length > 1)}
						<span class="all"><MenuButton label={L.allTabs} icon="chevron-down" iconOnly variant="minimal" size="sm" align="end" tabindex={-1} items={allFor(g)} /></span>
					{/if}
				</div>
			</ContextMenu>
		{/if}
		<div class="content" {@attach track(areas, g.id)}>
			{#if !g.tabs.length}{#if empty}{@render empty()}{:else}<p class="empty">{L.empty}</p>{/if}{/if}
		</div>
	</section>
{/snippet}

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div {...rest} class={['dock', klass]} data-resizing={resizing} data-dragging={!!drag} data-collapsed={narrow} onkeydown={onRootKey}
	ondragover={onOutsideOver} ondragleave={onOutsideLeave} ondrop={onOutsideDrop} ondragstart={() => (inner = true)} {@attach rootAttach}>
	<div class="tree">{@render node(shown)}</div>
	<div class="layer">
		{#each mounted as id (id)}
			{const st = $derived(stateOf(id))}
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<div
				class="panel" role="tabpanel" id={panelDom(id)} aria-labelledby={tabDom(id)} tabindex="0" data-panel={id} data-placed={!!boxes[id]}
				hidden={!st.visible} {@attach cssvars(() => panelVars(id))} onfocusin={() => onPanelFocus(id)}
			>
				{@render content(id, st)}
			</div>
		{/each}
	</div>
	{#if dropVars}<div class="drop" data-kind={dropKind} aria-hidden="true" {@attach cssvars(() => dropVars!)}></div>{/if}
</div>

<style>
	.dock { position: relative; display: flex; width: 100%; height: 100%; min-width: 0; min-height: 0; box-sizing: border-box; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); overflow: hidden; background: var(--tr-surface); }
	.dock[data-resizing='true'], .dock[data-dragging='true'] { user-select: none; }
	.tree { display: flex; flex: 1 1 0; min-width: 0; min-height: 0; }
	.split { display: flex; flex: 1 1 0; min-width: 0; min-height: 0; }
	.split[data-dir='column'] { flex-direction: column; }
	.cell { display: flex; flex: var(--grow, 1) 1 0px; min-width: 0; min-height: 0; }

	/* a 1px hairline with a wider invisible hit area, accented on hover, focus and drag, as in SplitPane */
	.divider { position: relative; z-index: 2; flex: none; background: var(--tr-outline-variant); touch-action: none; outline: none; }
	.split[data-dir='row'] > .divider { width: 1px; cursor: col-resize; }
	.split[data-dir='column'] > .divider { height: 1px; cursor: row-resize; }
	.divider::before { content: ''; position: absolute; }
	.split[data-dir='row'] > .divider::before { inset: 0 -4px; }
	.split[data-dir='column'] > .divider::before { inset: -4px 0; }
	.divider::after { content: ''; position: absolute; background: var(--tr-primary); opacity: 0; transition: opacity var(--tr-dur) var(--tr-ease); pointer-events: none; }
	.split[data-dir='row'] > .divider::after { top: 0; bottom: 0; left: -0.5px; width: 2px; }
	.split[data-dir='column'] > .divider::after { left: 0; right: 0; top: -0.5px; height: 2px; }
	.divider:hover::after, .divider:focus-visible::after { opacity: 1; }

	.group { display: flex; flex-direction: column; flex: 1 1 0; min-width: 0; min-height: 0; }
	.owner { position: absolute; width: 0; height: 0; overflow: hidden; }
	.strip { position: relative; flex: none; display: flex; align-items: stretch; border-bottom: 1px solid var(--tr-outline-variant); background: var(--tr-surface-container-low, var(--tr-surface)); }
	.list { display: flex; flex: 1; min-width: 0; overflow-x: auto; scrollbar-width: none; user-select: none; }
	.list::-webkit-scrollbar { display: none; }
	.content { position: relative; flex: 1 1 0; min-width: 0; min-height: 0; }
	.empty { margin: 0; padding: var(--tr-space-4); color: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); }

	.tab { position: relative; display: inline-flex; flex: none; align-items: center; max-width: min(var(--tr-tab-max-width, 15rem), 100%); border: 1px solid transparent; border-bottom: 0; margin-bottom: -1px; border-radius: var(--tr-radius-sm) var(--tr-radius-sm) 0 0; }
	.tab:hover { background: var(--tr-surface-container-high); }
	.tab[data-active='true'] { background: var(--tr-surface); border-color: var(--tr-outline-variant); }
	.group[data-focused='true'] .tab[data-active='true']::before { content: ''; position: absolute; left: -1px; right: -1px; top: -1px; height: 2px; border-radius: 2px 2px 0 0; background: var(--tr-tab-indicator-color, var(--tr-primary)); }
	.tab[data-dragging='true'] { opacity: 0.55; }
	.main {
		display: inline-flex; align-items: center; gap: 6px; min-width: 0; height: calc(var(--tr-tab-h) - 2px); padding: 0 4px 0 12px; border: 0; background: none;
		color: var(--tr-on-surface-variant); font: 600 var(--tr-text-md) var(--tr-font-sans); white-space: nowrap; cursor: pointer;
	}
	.main > :not(.lbl) { flex: none; }
	.main[aria-selected='true'] { color: var(--tr-tab-document-selected-color, var(--tr-primary-text, var(--tr-primary))); }
	.main:focus-visible { outline: none; box-shadow: inset 0 0 0 2px var(--tr-primary); }
	.lbl { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
	.dot { width: 8px; height: 8px; border-radius: 50%; background: var(--tr-warning); }
	.spin { width: 10px; height: 10px; border: 2px solid var(--tr-outline-variant); border-top-color: var(--tr-primary); border-radius: 50%; animation: tr-dock-spin calc(0.8s * var(--tr-spin-factor, 1)) linear infinite; }
	@keyframes tr-dock-spin { to { transform: rotate(360deg); } }
	.close { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 20px; height: 20px; padding: 0; border: 0; border-radius: var(--tr-radius-sm); background: none; color: var(--tr-on-surface-variant); font-size: 12px; cursor: pointer; }
	.close:hover { background: var(--tr-surface-container-highest); color: var(--tr-on-surface); }
	.close:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	.more { display: inline-flex; margin-right: 2px; }
	.actions { display: inline-flex; flex: none; align-items: center; gap: 2px; padding: 0 4px; }
	.all { display: inline-flex; flex: none; align-items: center; padding: 0 2px; border-left: 1px solid var(--tr-outline-variant); }
	.close, .more { opacity: 0; }
	.tab:hover :is(.close, .more), .tab[data-active='true'] :is(.close, .more), .tab:focus-within :is(.close, .more) { opacity: 1; }
	@media (hover: none) { .close, .more { opacity: 1; } }

	.layer { position: absolute; inset: 0; pointer-events: none; }
	.panel { position: absolute; left: var(--x, 0); top: var(--y, 0); width: var(--w, 0); height: var(--h, 0); box-sizing: border-box; overflow: auto; pointer-events: auto; outline: none; }
	.panel[data-placed='false'] { visibility: hidden; }
	.panel[hidden] { display: none; }
	.panel:focus-visible { box-shadow: inset 0 0 0 2px var(--tr-primary); }
	/* the drop preview: the region the tab will take, gliding between targets */
	.drop {
		position: absolute; z-index: 3; left: var(--x); top: var(--y); width: var(--w); height: var(--h); box-sizing: border-box;
		border: 2px solid var(--tr-dock-drop-color, var(--tr-primary)); border-radius: var(--tr-radius-sm);
		background: color-mix(in srgb, var(--tr-dock-drop-color, var(--tr-primary)) 14%, transparent); pointer-events: none;
		transition: left var(--tr-dur) var(--tr-ease), top var(--tr-dur) var(--tr-ease), width var(--tr-dur) var(--tr-ease), height var(--tr-dur) var(--tr-ease);
	}
	.tab[data-drop]::after { content: ''; position: absolute; top: 4px; bottom: 4px; width: 2px; border-radius: 1px; background: var(--tr-dock-drop-color, var(--tr-primary)); pointer-events: none; }
	.tab[data-drop='before']::after { left: -1px; }
	.tab[data-drop='after']::after { right: -1px; }
	@media (prefers-reduced-motion: reduce) { .spin { animation-duration: 2.4s; } .drop { transition: none; } }
</style>
