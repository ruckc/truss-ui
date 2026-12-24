<script module lang="ts">
	import type { WidgetLabels } from './Widget.svelte';
	import type { GridLayoutLabels } from './GridLayout.svelte';

	export type DashboardLabels = {
		/** Accessible name of the dashboard (when `label` is not given). */
		dashboard: string;
		/** Accessible name of the toolbar; `name` is the dashboard's name. */
		toolbar: (name: string) => string;
		/** Accessible name of the layout grid; `name` is the dashboard's name. */
		layout: (name: string) => string;
		/** Accessible name of a tile; `title` is the widget's title. */
		widget: (title: string) => string;
		/** Button that turns edit mode on and off. */
		editLayout: string;
		/** Menu button that adds a widget. */
		addWidget: string;
		/** Title of the empty state. */
		emptyTitle: string;
		/** Hint of the empty state in edit mode. */
		emptyEditing: string;
		/** Hint of the empty state outside edit mode. */
		emptyIdle: string;
		/** Announcement after a widget was added. */
		added: (title: string) => string;
		/** Announcement after a widget was removed. */
		removed: (title: string) => string;
		/** Announcement after a widget moved up (single-column layout). */
		movedUp: (title: string) => string;
		/** Announcement after a widget moved down (single-column layout). */
		movedDown: (title: string) => string;
		/** Announcement after a widget was collapsed. */
		collapsed: (title: string) => string;
		/** Announcement after a widget was expanded. */
		expanded: (title: string) => string;
		/** Announcement when edit mode turned on. */
		editingOn: string;
		/** Announcement when edit mode turned off. */
		editingOff: string;
	};
	const DEFAULTS: DashboardLabels = {
		dashboard: 'Dashboard',
		toolbar: (name) => `${name} actions`,
		layout: (name) => `${name} layout`,
		widget: (title) => `${title} widget`,
		editLayout: 'Edit layout',
		addWidget: 'Add widget',
		emptyTitle: 'No widgets yet',
		emptyEditing: 'Use Add widget to place one.',
		emptyIdle: 'Turn on Edit layout to add widgets.',
		added: (title) => `Added ${title}.`,
		removed: (title) => `Removed ${title}.`,
		movedUp: (title) => `Moved ${title} up.`,
		movedDown: (title) => `Moved ${title} down.`,
		collapsed: (title) => `${title} collapsed.`,
		expanded: (title) => `${title} expanded.`,
		editingOn: 'Editing on. Add, move, resize or remove widgets.',
		editingOff: 'Editing off.'
	};
</script>

<script lang="ts">
	import { tick, untrack } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import Button from './Button.svelte';
	import { cssvars } from '../cssvars.js';
	import EmptyState from './EmptyState.svelte';
	import GridLayout from './GridLayout.svelte';
	import MenuButton from './MenuButton.svelte';
	import Widget from './Widget.svelte';
	import { bottom, nearestSize, type GridItem } from '../grid-layout.js';
	import {
		DEFAULT_SHAPES, DEFAULT_SLOTS, firstFree, fromGrid, moveBy, nextId, parseLayout, parseShape, removeItem, shapeKey, shapeSizes, slotFor, toGridItem, unitCols,
		type DashboardItem, type SlotConfig, type WidgetContext, type WidgetDef
	} from '../dashboard.js';
	import type { MenuEntry } from '../types.js';
	import { useLabels } from '../labels.js';

	/**
	 * An editable dashboard of widgets on a drag-and-resize grid, in two variants. `mode="unit"` is a fine grid (`unit` px): widgets snap to the unit
	 * in both axes and the column count follows the container width. `mode="slots"` is a coarse grid of slots where a widget has one of a few
	 * shapes (`shapes`): dragging moves it between slots and resizing cycles through the shapes. The layout is a bindable, JSON-serialisable array.
	 */
	let {
		mode = 'unit',
		layout = $bindable([]),
		widgets,
		editing = $bindable(false),
		unit = 16,
		shapes = DEFAULT_SHAPES,
		slots = DEFAULT_SLOTS,
		gap,
		colWidth,
		overflow,
		guides,
		persist,
		toolbar = true,
		phoneBelow = 560,
		collapsedHeight = 40,
		label,
		labels,
		widgetLabels,
		gridLabels,
		onchange,
		gridAttrs,
		class: klass,
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'onchange' | 'role'> & {
		/** `unit`: a fine pixel grid with free sizes. `slots`: coarse slots with a few allowed shapes. */
		mode?: 'unit' | 'slots';
		/** The widgets on the dashboard. Bound: dragging, resizing, adding, removing, collapsing and settings write back. */
		layout?: DashboardItem[];
		/** The registry: the widget types that can be shown and added. A layout item whose `type` is not listed is kept but not shown. */
		widgets: WidgetDef[];
		/** Edit mode: drag handles, resizing, the keyboard model, remove and the add menu. Bound. */
		editing?: boolean;
		/** Unit grid: the cell size in px (8, 16...). Rows are one unit tall; columns are the container width divided by it. */
		unit?: number;
		/** Preset slots: the allowed shapes as `"<w>x<h>"`. Resizing cycles through them. */
		shapes?: string[];
		/** Preset slots: slot columns and slot height (px) for container widths, e.g. `{ 0: { cols: 2, size: 160 }, 900: { cols: 4, size: 200 } }`. */
		slots?: SlotConfig;
		/** Space between slots in px (preset slots). Defaults to the `--tr-gap` token. The unit grid has no gap: widgets are inset 4px inside their cells. */
		gap?: number;
		/**
		 * Preset slots: a fixed slot width in px. The grid is then `cols * colWidth + (cols - 1) * gap` px wide whatever the container (slots stay the same size
		 * when the window resizes), scrolls sideways in a narrower one and leaves space after it in a wider one. `cols` still follows `slots` for the container
		 * width, and the phone layout (below `phoneBelow`) stays fluid. The unit grid is already a fixed pixel grid, so it ignores this.
		 */
		colWidth?: number;
		/** Preset slots with `colWidth`: `self` (default) scrolls the grid sideways in its own wrapper; `container` leaves that to the nearest scrolling ancestor, so a tall dashboard's scrollbar stays in reach. See `GridLayout`. */
		overflow?: 'self' | 'container';
		/** Grid lines while editing: `drag` only during a drag (the unit grid default), `edit` the whole time (the slots default), or `none`. */
		guides?: 'none' | 'drag' | 'edit';
		/** A localStorage key: the layout is restored from it after mount and saved on every change. Storage that is unavailable is ignored. */
		persist?: string;
		/** Show the edit toggle and the add menu. Turn it off to drive `editing` and the layout yourself. */
		toolbar?: boolean;
		/** Below this container width in px the dashboard is a single column with no dragging; in edit mode each widget gets move up and move down buttons. */
		phoneBelow?: number;
		/** Unit grid: the height in px a collapsed widget shrinks to. */
		collapsedHeight?: number;
		/** Accessible name of the dashboard. Wins over an `aria-label` attribute, which wins over `labels.dashboard`. */
		label?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<DashboardLabels>;
		/** The `labels` of every widget on the dashboard (its buttons, menu and states). */
		widgetLabels?: Partial<WidgetLabels>;
		/** The `labels` of the grid under the widgets (keyboard help and move announcements). */
		gridLabels?: Partial<GridLayoutLabels>;
		/** Called with the new layout after the user changes it (a drop, add, remove, collapse or settings change). */
		onchange?: (layout: DashboardItem[]) => void;
		/** Attributes for the grid under the widgets (a `data-testid`, a `class`, `id`...), forwarded to its root as `GridLayout` rest props. Other attributes go to the dashboard's root. */
		gridAttrs?: Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'onchange' | 'role'>;
	} = $props();

	const L = useLabels('Dashboard', DEFAULTS, () => labels);
	const name = $derived(label ?? rest['aria-label'] ?? L.dashboard);
	let root: HTMLDivElement;
	let width = $state(0);
	let announcement = $state('');

	$effect(() => {
		const el = root;
		const ro = new ResizeObserver(() => (width = el.clientWidth));
		width = el.clientWidth;
		ro.observe(el);
		return () => ro.disconnect();
	});

	const slotMode = $derived(mode === 'slots');
	const phone = $derived(width > 0 && width < phoneBelow);
	const slot = $derived(slotFor(width, slots));
	const cols = $derived(phone ? 1 : slotMode ? slot.cols : unitCols(width, unit));
	const rowHeight = $derived(slotMode ? slot.size : unit);
	const sizes = $derived(slotMode ? shapeSizes(shapes) : undefined);
	/** Unit grid: a collapsed widget is its header plus the 8px inset, rounded up to whole units. */
	const collapsedRows = $derived(slotMode ? undefined : Math.max(1, Math.ceil((collapsedHeight + 8) / unit)));
	const defs = $derived(new Map(widgets.map((w) => [w.type, w])));
	const shown = $derived(layout.filter((i) => defs.has(i.type)));
	const grid = $derived(shown.map((i) => toGridItem(i, { sizes, collapsedRows, min: (it) => defs.get(it.type)?.minSize })));
	const byId = $derived(new Map(layout.map((i) => [i.id, i])));
	const guideMode = $derived(!editing ? 'none' : (guides ?? (slotMode ? 'edit' : 'drag')));
	const minRows = $derived(editing ? Math.max(Math.ceil(320 / rowHeight), bottom(grid) + (slotMode ? 1 : Math.ceil(96 / unit))) : 0);
	/** The unit grid is exactly `cols` units wide, so tiles land on whole units. */
	const gridWidth = $derived(!slotMode && !phone && width > 0 ? `${cols * unit}px` : undefined);
	const titleOf = (id: string) => defs.get(byId.get(id)!.type)!.title;

	function set(next: DashboardItem[], say?: string) {
		layout = next;
		onchange?.(next);
		if (say) announcement = say;
	}
	const patch = (id: string, f: (i: DashboardItem) => DashboardItem) => layout.map((i) => (i.id === id ? f(i) : i));

	function gridChange(g: GridItem[]) {
		set(fromGrid(layout, g, grid, cols, { slots: slotMode, collapsedRows }));
	}

	function add(def: WidgetDef) {
		const want = parseShape(def.defaultShape) ?? sizes?.[0];
		const size = sizes && want ? nearestSize(sizes, want.w, want.h) : (def.defaultSize ?? { w: Math.ceil(320 / unit), h: Math.ceil(224 / unit) });
		const at = firstFree(grid, size.w, size.h, cols);
		const item: DashboardItem = { id: nextId(layout, def.type), type: def.type, ...at, w: size.w, h: size.h };
		if (sizes) item.shape = shapeKey(size);
		if (def.defaultSettings !== undefined) item.settings = def.defaultSettings;
		set([...layout, item], L.added(def.title));
	}

	async function remove(id: string) {
		const title = titleOf(id);
		set(removeItem(layout, id), L.removed(title));
		await tick();
		root?.querySelector<HTMLElement>('.bar button')?.focus();
	}

	const reorder = (id: string, dir: 1 | -1) => set(moveBy(layout, id, dir), (dir < 0 ? L.movedUp : L.movedDown)(titleOf(id)));
	const order = $derived(grid.map((g) => g.id).sort((a, b) => (byId.get(a)!.y - byId.get(b)!.y) || layout.indexOf(byId.get(a)!) - layout.indexOf(byId.get(b)!)));

	function toggleEditing() {
		editing = !editing;
		announcement = editing ? L.editingOn : L.editingOff;
	}

	const entries = $derived<MenuEntry[]>(widgets.map((w) => ({ label: w.title, icon: w.icon, description: w.description, onselect: () => add(w) })));

	// ───────────── persistence: restore once per key (after mount, so server and first client render agree), then save every change
	let restored: string | undefined;
	$effect(() => {
		const key = persist;
		restored = key ? restored : undefined;
		if (!key) return;
		try {
			if (restored !== key) {
				restored = key;
				const raw = localStorage.getItem(key);
				const saved = raw === null ? undefined : parseLayout(JSON.parse(raw));
				if (saved) { layout = saved; return; }
			}
			localStorage.setItem(key, JSON.stringify(layout));
		} catch { /* storage unavailable or unreadable: the layout just is not remembered */ }
	});
</script>

<div {...rest} bind:this={root} class={['db', klass]} data-mode={mode} data-editing={editing || undefined} data-phone={phone || undefined} role="group" aria-label={name}>
	{#if toolbar}
		<div class="bar" role="toolbar" aria-label={L.toolbar(name)}>
			<Button variant={editing ? 'tonal' : 'outlined'} intent="neutral" size="sm" icon="edit" pressed={editing} onclick={toggleEditing}>{L.editLayout}</Button>
			{#if editing}<MenuButton label={L.addWidget} icon="plus" variant="filled" intent="primary" size="sm" align="end" items={entries} />{/if}
		</div>
	{/if}
	{#if shown.length === 0}
		<EmptyState icon="grid" title={L.emptyTitle} description={editing ? L.emptyEditing : L.emptyIdle} />
	{:else}
		<div class="grid" {@attach cssvars(() => ({ width: gridWidth }))}>
			<GridLayout
				items={grid} {cols} {rowHeight} gap={slotMode ? gap : 0} colWidth={slotMode && !phone ? colWidth : undefined} {overflow} {sizes} {minRows} guides={guideMode} editable={editing && !phone}
				{...gridAttrs} handle="[data-widget-handle]" label={L.layout(name)} itemLabel={(g) => L.widget(titleOf(g.id))} labels={gridLabels} onchange={gridChange}
			>
				{#snippet tile({ item: g })}
					{const it = $derived(byId.get(g.id)!)}
					{const def = $derived(defs.get(it.type)!)}
					{const st = $derived(def.status?.(it))}
					{const ctx = $derived({ item: it, update: (s: unknown) => set(patch(it.id, (i) => ({ ...i, settings: s }))) } satisfies WidgetContext)}
					{#snippet body()}{@render def.render(ctx)}{/snippet}
					{#snippet editor()}{@render def.settings!(ctx)}{/snippet}
					<div class="cell" data-tr-rise {@attach cssvars(() => ({ '--_i': untrack(() => Math.min(order.indexOf(it.id), 11)) }))}>
						<Widget
							labels={widgetLabels}
							title={def.title} icon={def.icon} subtitle={typeof def.subtitle === 'function' ? def.subtitle(it) : def.subtitle}
							{editing} draggable={!phone} collapsible={def.collapsible ?? true} bind:collapsed={() => !!it.collapsed, (c) => set(patch(it.id, (i) => ({ ...i, collapsed: c || undefined })), (c ? L.collapsed : L.expanded)(titleOf(it.id)))}
							expandable={def.expandable} settings={def.settings ? editor : undefined} settingsIn={def.settingsIn} help={def.help}
							removable={def.removable ?? true} onremove={() => remove(it.id)} actions={typeof def.actions === 'function' ? def.actions(it) : def.actions}
							onmoveup={editing && phone ? () => reorder(it.id, -1) : undefined} onmovedown={editing && phone ? () => reorder(it.id, 1) : undefined}
							first={order[0] === it.id} last={order[order.length - 1] === it.id}
							loading={st?.loading} error={st?.error} onretry={def.onretry ? () => def.onretry!(it) : undefined} empty={st?.empty}
						>{@render body()}</Widget>
					</div>
				{/snippet}
			</GridLayout>
		</div>
	{/if}
	<div class="tr-visually-hidden" role="status" aria-live="polite" aria-atomic="true">{announcement}</div>
</div>

<style>
	.db { width: 100%; min-width: 0; }
	.bar { display: flex; justify-content: flex-end; align-items: center; gap: 8px; margin-bottom: 8px; }
	.grid { max-width: 100%; }
	.cell { box-sizing: border-box; width: 100%; height: 100%; min-width: 0; min-height: 0; }
	.db[data-mode='unit'] .cell { padding: 4px; }
	/* the opt-in entry (#294): with --tr-rise-dur set, each widget fades and rises in reading order, --tr-stagger-step after the one before
	   (the index is set once, when the widget mounts, capped at the 12th); 0s (classic) is off, as is reduced motion. Always ends at rest.
	   data-tr-rise tells a StatTile or PageHeader inside not to rise a second time. */
	.cell { animation: tr-db-rise calc(var(--tr-rise-dur, 0s) * var(--tr-motion-distance)) var(--tr-load-ease, var(--tr-ease)) calc(var(--tr-stagger-step, 0s) * var(--_i, 0) * var(--tr-motion-distance)) backwards; }
	@keyframes tr-db-rise { from { opacity: 0; translate: 0 calc(14px * var(--tr-motion-distance)); } }
</style>
