<script module lang="ts">
	import type { NetworkLabels } from './types.js';

	const DEFAULTS: NetworkLabels = {
		chart: 'network chart',
		itemList: 'Items in the chart',
		linkFromTo: '{from} to {to}',
		selectedCount: '{count} selected',
		peerSelected: 'selected by {name}',
		editLabel: 'Label',
		timeAxis: 'Time axis',
		minimap: 'Minimap',
		instructions: 'Arrow keys move between items, Shift extends the selection, Space selects, Enter opens, F2 edits the label, Delete removes, L starts a link, Ctrl and arrows nudge, plus and minus zoom, 0 fits, Escape cancels.',
		selected: 'selected',
		unnamed: 'Unnamed item',
		remoteChanges: '{added} added, {changed} changed, {removed} removed',
		linking: 'Linking from {from}: arrows pick the other end, Enter links, Escape cancels'
	};
</script>

<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { onThemeChange, prefersReducedMotion, observeResize } from '@ruckc/truss-ui';
	import { useLabels } from './labels.js';
	import { cssvars } from './cssvars.js';
	import { Scene } from './scene.js';
	import { Editor } from './editor.js';
	import { draw, Layer, Pictures } from './render.js';
	import { readPalette, ColorCache, type Palette } from './theme.js';
	import { GlyphCache } from './icons.js';
	import { endId, LINE_H } from './geometry.js';
	import { revealView, zoomAround } from './nav.js';
	import type { ChangeOrigin, ContextMenuEvent, Emphasis, ExportOptions, GridOptions, HitTarget, Id, LayoutKind, LayoutOptions, Mode, NetworkChange, NetworkEntity, NetworkItem, NetworkLink, NetworkProps, Peer, Point, TimeAxis, Viewport } from './types.js';

	type OwnProps = {
		/** The entities to draw (plain objects keyed by `id`). The component never changes them: edits arrive through `onchange`. */
		entities: readonly NetworkEntity[];
		/** The links between entities. A link whose end is missing (dangling) is tolerated: not drawn, hit or listed. */
		links: readonly NetworkLink[];
		/** Accessible name of the chart (it is a labelled application region). */
		label: string;
		/** Selected entity and link ids. Bindable. */
		selection?: Id[];
		/** The view: the chart point at the top-left corner and the zoom (1 = 1 CSS px per chart unit). Bindable; fits the chart on mount when unset. */
		viewport?: Viewport;
		/** `select` (default): click, Shift+click and Shift+drag select, drags move. `pan`: every drag pans. `link`: drag from one entity to another to link them. Bindable. */
		mode?: Mode;
		/** Grid cell size, snapping of drags and resizes, and a dot grid. */
		grid?: GridOptions;
		/** The time axis (P2: accepted and ignored for now, so timed items behave like untimed ones). */
		timeAxis?: TimeAxis | null;
		/** Whether gestures may change times on a time axis (P2; without a time axis it has no effect). */
		timeEditable?: boolean;
		/** IANA zone for event dates (default the browser's). */
		timeZone?: string;
		/** Hidden, dimmed and highlighted ids (search results, filters). Hidden items take no clicks and leave keyboard navigation and the list. */
		emphasis?: Emphasis;
		/** Other users: their cursors and selections, in their colour with their name. */
		peers?: readonly Peer[];
		/** The app's icons: SVG path data per name (single colour, 24×24 viewBox), merged over the truss set. */
		icons?: Record<string, string | string[]>;
		/** No editing gestures and no ops; selection, pan, zoom and keyboard browsing still work. */
		readonly?: boolean;
		/** `canvas`, `webgl` or `auto` (default). Every value draws with the canvas 2D renderer for now (WebGL is P2). */
		renderer?: 'auto' | 'webgl' | 'canvas';
		/** Interface strings (truss i18n convention). */
		labels?: Partial<NetworkLabels>;
		/** Every user edit, as a batch of operations with absolute values (gestures: begin, update, end or cancel). */
		onchange?: (change: NetworkChange) => void;
		/** The selection changed (by the user, or because a selected item was removed). */
		onselect?: (ids: Id[]) => void;
		/** The view changed. */
		onviewport?: (v: Viewport) => void;
		/** Own pointer in chart units (null when it leaves), at most once an animation frame: broadcast it as your presence cursor. */
		oncursor?: (p: Point | null) => void;
		/** Double-click or Enter on an item: its default action. */
		onactivate?: (target: HitTarget) => void;
		/** A right-click, the ContextMenu key or Shift+F10, with the target and the selection (the target joins it first). */
		oncontextmenu?: (e: ContextMenuEvent) => void;
		/** Fills in, re-ids or vetoes (null) an item the UI is about to add; the returned item is what is reported, selected and edited next. */
		oncreate?: <T extends NetworkItem>(item: T, origin: ChangeOrigin) => T | null;
	};
	// the props are the contract's NetworkProps, exactly
	type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
	const contract: Same<OwnProps, NetworkProps> = true;
	void contract;

	let {
		entities,
		links,
		label,
		selection = $bindable([]),
		viewport = $bindable(),
		mode = $bindable('select'),
		grid,
		timeAxis = null,
		timeEditable = false,
		timeZone,
		emphasis,
		peers = [],
		icons,
		readonly = false,
		renderer = 'auto',
		labels,
		onchange,
		onselect,
		onviewport,
		oncursor,
		onactivate,
		oncontextmenu,
		oncreate,
		class: klass = '',
		...rest
	}: OwnProps & Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'class' | 'role' | 'tabindex' | 'onkeydown' | 'onchange' | 'onselect' | 'oncontextmenu'> & { class?: string } = $props();

	const L = useLabels('Network', DEFAULTS, () => labels);
	const uid = $props.id();
	const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (m, k: string) => (k in v ? String(v[k]) : m));

	/* ───────────── emphasis ───────────── */
	const toSet = (v: ReadonlySet<Id> | readonly Id[] | undefined): ReadonlySet<Id> => (v instanceof Set ? v : new Set(v ?? []));
	const hidden = $derived(toSet(emphasis?.hidden));
	const dimmed = $derived(toSet(emphasis?.dimmed));
	const highlighted = $derived(toSet(emphasis?.highlighted));

	/* ───────────── the screen-reader list (also rendered on the server) ───────────── */
	const byId = $derived(new Map(entities.filter(Boolean).map((e) => [e.id, e])));
	const nameOf = (e: NetworkEntity | undefined) => e?.label?.trim() || L.unnamed;
	const listed = $derived(entities.filter((e) => e && !hidden.has(e.id)));
	const linksOf = $derived.by(() => {
		const out = new Map<Id, NetworkLink[]>();
		for (const l of links) {
			if (!l || hidden.has(l.id)) continue;
			const f = endId(l.from);
			const t = endId(l.to);
			if (!byId.has(f) || !byId.has(t) || hidden.has(f) || hidden.has(t)) continue;
			for (const id of f === t ? [f] : [f, t]) out.set(id, [...(out.get(id) ?? []), l]);
		}
		return out;
	});
	const selSet = $derived(new Set(selection));
	const peerNames = $derived.by(() => {
		const out = new Map<Id, string[]>();
		for (const p of peers) for (const id of p?.selection ?? []) out.set(id, [...(out.get(id) ?? []), p.name]);
		return out;
	});
	const domId = (i: number) => `${uid}-e${i}`;

	/* ───────────── state ───────────── */
	let root: HTMLDivElement;
	let canvas = $state<HTMLCanvasElement>();
	let mounted = $state(false);
	let size = { width: 0, height: 0 };
	let dpr = 1;
	let view = $state<Viewport>(untrack(() => viewport) ?? { x: 0, y: 0, zoom: 1 });
	let fitted = untrack(() => !!viewport);
	let focusId = $state<Id | null>(null);
	let focusVisible = $state(false);
	let editing = $state<{ id: Id; value: string } | null>(null);
	let pendingEdit: { id: Id; until: number } | null = null;
	let announcement = $state('');

	let measureCtx: CanvasRenderingContext2D | null = null;
	let font = 'sans-serif';
	const widths = new Map<string, number>();
	const measure = (text: string, size: number, bold = false) => {
		const k = `${size}|${bold ? 1 : 0}|${text}`;
		let w = widths.get(k);
		if (w === undefined) {
			measureCtx!.font = `${bold ? '600 ' : ''}${size}px ${font}`;
			w = measureCtx!.measureText(text).width;
			widths.set(k, w);
		}
		return w;
	};
	const formats = new Map<string, Intl.DateTimeFormat>();
	const formatDate = (e: NetworkEntity & { kind: 'event' }) => {
		const opts = e.dateFormat ?? { dateStyle: 'medium', timeStyle: 'short' };
		const k = JSON.stringify(opts);
		let f = formats.get(k);
		if (!f) {
			try {
				f = new Intl.DateTimeFormat(undefined, { ...opts, timeZone });
			} catch {
				f = new Intl.DateTimeFormat(undefined, opts);
			}
			formats.set(k, f);
		}
		const valid = (t: unknown) => typeof t === 'number' && Number.isFinite(t);
		if (!valid(e.start)) return '';
		return valid(e.end) ? f.formatRange(e.start, e.end!) : f.format(e.start);
	};

	const scene = new Scene(measure, formatDate);
	let palette: Palette;
	let colors: ColorCache;
	let glyphs = new GlyphCache(untrack(() => icons));
	const pictures = new Pictures(() => {
		styleKey++;
		invalidate();
	});
	/** Bumped when colours, emphasis or icons change: the overview layer is redrawn. */
	let styleKey = 0;
	const layer = new Layer();
	let againTimer: ReturnType<typeof setTimeout> | undefined;
	const again = (ms: number) => {
		clearTimeout(againTimer);
		againTimer = setTimeout(invalidate, ms);
	};

	const editor = new Editor({
		scene,
		props: () => ({ readonly, mode, grid, hidden: (id) => hidden.has(id), reducedMotion: prefersReducedMotion, oncreate, onactivate, oncontextmenu }),
		emit: (c) => onchange?.(c),
		selection: () => selection,
		select: (ids) => {
			if (ids.length === selection.length && ids.every((id, i) => id === selection[i])) return;
			selection = ids;
			onselect?.(ids);
			announce(fill(L.selectedCount, { count: ids.length }), false);
			invalidate();
		},
		view: () => view,
		setView,
		size: () => size,
		origin: () => {
			const r = canvas!.getBoundingClientRect();
			return { x: r.left, y: r.top };
		},
		invalidate: () => invalidate(),
		startEdit,
		focused: (id) => (focusId = id)
	});

	function setView(v: Viewport) {
		if (v.x === view.x && v.y === view.y && v.zoom === view.zoom) return;
		view = v;
		viewport = v;
		onviewport?.(v);
		invalidate();
	}

	/* ───────────── drawing ───────────── */
	let raf = 0;
	function invalidate() {
		if (!raf && mounted) raf = requestAnimationFrame(frame);
	}
	function frame() {
		raf = 0;
		const ctx = canvas?.getContext('2d');
		if (!ctx || !size.width) return;
		const t0 = performance.now();
		draw(ctx, scene, {
			styleKey, layer, again,
			palette, colors, glyphs, pictures, view, width: size.width, height: size.height, dpr,
			selection: selSet, focus: focusVisible ? focusId : null, hidden, dimmed, highlighted, peers, editing: editing?.id ?? null,
			marquee: editor.g?.kind === 'marquee' ? editor.g.rect : null,
			draft: draft(),
			grid: { size: grid?.size ?? 16, visible: !!grid?.visible },
			handles: editor.handlesFor()
		});
		// one User Timing measure a frame, for profiling (and the perf check): kept out of the buffer, observers still see it
		performance.measure('truss-network:frame', { start: t0 });
		performance.clearMeasures('truss-network:frame');
	}
	function draft() {
		const d = editor.g?.kind === 'link' && editor.g.started ? editor.g : editor.keyLink;
		return d ? { from: d.fromPt, to: d.to } : null;
	}

	function resize() {
		const r = root.getBoundingClientRect();
		size = { width: Math.max(1, Math.round(r.width)), height: Math.max(1, Math.round(r.height)) };
		dpr = window.devicePixelRatio || 1;
		canvas!.width = Math.round(size.width * dpr);
		canvas!.height = Math.round(size.height * dpr);
		if (!fitted && scene.entities.size) {
			fitted = true;
			editor.fit(null, 48, false);
		}
		invalidate();
	}

	/* ───────────── announcements (polite, throttled) ───────────── */
	let lastSaid = 0;
	let sayTimer: ReturnType<typeof setTimeout> | undefined;
	let queued = '';
	function announce(text: string, throttle = true) {
		queued = text;
		clearTimeout(sayTimer);
		const wait = throttle ? Math.max(0, lastSaid + 1500 - Date.now()) : 0;
		sayTimer = setTimeout(() => {
			announcement = queued;
			lastSaid = Date.now();
		}, wait);
	}

	/* ───────────── document sync ───────────── */
	$effect.pre(() => {
		const e = entities;
		const l = links;
		if (!mounted) return;
		untrack(() => {
			const res = scene.sync(e, l);
			editor.sync(res.removed);
			if (editing && !(scene.entities.has(editing.id) || scene.links.has(editing.id))) editing = null;
			if (pendingEdit && Date.now() < pendingEdit.until && (scene.entities.has(pendingEdit.id) || scene.links.has(pendingEdit.id))) startEdit(pendingEdit.id);
			const remote = (ids: Id[]) => ids.filter((id) => !editor.recent.has(id)).length;
			const [a, c, r] = [remote(res.added), remote(res.changed), remote(res.removed)];
			editor.recent.clear();
			if (a + c + r) announce(fill(L.remoteChanges, { added: a, changed: c, removed: r }));
			if (!fitted && size.width && scene.entities.size) {
				fitted = true;
				editor.fit(null, 48, false);
			}
			invalidate();
		});
	});

	// a view the app sets
	$effect.pre(() => {
		const v = viewport;
		if (v && (v.x !== untrack(() => view.x) || v.y !== untrack(() => view.y) || v.zoom !== untrack(() => view.zoom))) {
			view = v;
			fitted = true;
			invalidate();
		}
	});

	$effect(() => {
		void [hidden, dimmed, highlighted];
		styleKey++;
	});

	// anything else that changes the picture
	$effect(() => {
		void [selection, hidden, dimmed, highlighted, peers, grid, mode, readonly, focusVisible, focusId];
		invalidate();
	});

	$effect(() => {
		const i = icons;
		untrack(() => {
			glyphs = new GlyphCache(i);
			styleKey++;
			invalidate();
		});
	});

	let lastZone = untrack(() => timeZone);
	$effect(() => {
		if (timeZone === lastZone) return;
		lastZone = timeZone;
		untrack(() => {
			formats.clear();
			scene.relayout();
			invalidate();
		});
	});

	onMount(() => {
		measureCtx = document.createElement('canvas').getContext('2d');
		font = getComputedStyle(root).fontFamily || font;
		palette = readPalette(root);
		colors = new ColorCache(root);
		mounted = true;
		const stops = [
			observeResize(root, resize),
			onThemeChange(root, () => {
				palette = readPalette(root);
				colors.clear();
				styleKey++;
				invalidate();
			}),
			watchDpr()
		];
		tick().then(resize);
		return () => {
			for (const s of stops) s();
			cancelAnimationFrame(raf);
			cancelAnimationFrame(cursorRaf);
			clearTimeout(sayTimer);
			clearTimeout(againTimer);
			editor.destroy();
		};
	});

	/** Redraws sharp when the device pixel ratio changes (zoom, a move to another screen). */
	function watchDpr() {
		let mq: MediaQueryList | null = null;
		const on = () => {
			resize();
			listen();
		};
		const listen = () => {
			mq?.removeEventListener('change', on);
			mq = matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
			mq.addEventListener('change', on);
		};
		listen();
		return () => mq?.removeEventListener('change', on);
	}

	/* ───────────── pointer ───────────── */
	let cursorRaf = 0;
	let cursorAt: Point | null = null;
	function cursor(p: Point | null) {
		cursorAt = p;
		if (!oncursor || cursorRaf) return;
		cursorRaf = requestAnimationFrame(() => {
			cursorRaf = 0;
			oncursor?.(cursorAt);
		});
	}

	function onpointerdown(e: PointerEvent) {
		if (editing) commitEdit();
		root.focus({ preventScroll: true });
		focusVisible = false;
		// a synthetic pointer (no active pointer behind it) cannot be captured; the gesture still works while it stays over the canvas
		try {
			canvas!.setPointerCapture(e.pointerId);
		} catch {
			/* not an active pointer */
		}
		editor.pointerDown(e);
		invalidate();
	}
	function onpointermove(e: PointerEvent) {
		editor.pointerMove(e);
		cursor(editor.toChart({ x: e.clientX, y: e.clientY }));
	}
	function onpointerup(e: PointerEvent) {
		editor.pointerUp(e);
		invalidate();
	}
	function onwheel(e: WheelEvent) {
		e.preventDefault();
		editor.wheel(e);
	}

	/* ───────────── keyboard ───────────── */
	function onkeydown(e: KeyboardEvent) {
		if (e.target !== root) return;
		if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) {
			const id = focusId ?? selection[0];
			const g = id ? scene.eg.get(id) : undefined;
			const at = editor.toClient(g ? (g.line ? { x: view.x + size.width / view.zoom / 2, y: g.line.y } : g.center) : { x: view.x + size.width / view.zoom / 2, y: view.y + size.height / view.zoom / 2 });
			if (editor.contextMenu(at, () => {})) e.preventDefault();
			return;
		}
		const linking = !editor.keyLink;
		if (editor.key(e)) {
			e.preventDefault();
			if (linking && editor.keyLink) announce(fill(L.linking, { from: nameOf(byId.get(endId(editor.keyLink.from))) }), false);
		}
	}

	/* ───────────── inline label edit ───────────── */
	let input = $state<HTMLInputElement | HTMLTextAreaElement>();
	function startEdit(id: Id) {
		const item = scene.entities.get(id) ?? scene.links.get(id);
		if (!item) {
			pendingEdit = { id, until: Date.now() + 2000 };
			return;
		}
		pendingEdit = null;
		const g = scene.eg.get(id);
		const target = g ? (g.line ? { x: view.x + 8 / view.zoom, y: g.line.y - LINE_H } : g.label ? { x: g.label.x, y: g.label.y } : g.center) : scene.lg.get(id)!.mid;
		if (g) editor.setFocus(id);
		else setView(revealView(view, { x: target.x - 40, y: target.y - 10, width: 80, height: 20 }, size.width, size.height, 24));
		editing = { id, value: item.label ?? '' };
		tick().then(() => {
			input?.focus();
			input?.select();
		});
	}
	function commitEdit() {
		const ed = editing;
		if (!ed) return;
		editing = null;
		editor.commitLabel(ed.id, input?.value ?? ed.value);
	}
	function cancelEdit() {
		editing = null;
		root.focus({ preventScroll: true });
	}
	const editBox = $derived.by(() => {
		if (!editing) return null;
		void view;
		const g = scene.eg.get(editing.id);
		const lg = scene.lg.get(editing.id);
		const k = view.zoom;
		const toScreen = (p: Point) => ({ x: (p.x - view.x) * k, y: (p.y - view.y) * k });
		if (g?.line) return { x: 8, y: (g.line.y - view.y) * k - 28, width: 220, size: 12, multiline: false };
		if (g) {
			const r = g.label && g.label.align === 'center' ? { x: g.label.x - Math.max(g.shape.width, 140) / 2, y: g.label.y, width: Math.max(g.shape.width, 140) } : g.label ? { x: g.label.x - (g.label.align === 'start' ? 0 : g.label.width), y: g.label.y, width: g.label.width } : { x: g.shape.x, y: g.shape.y, width: g.shape.width };
			const s = toScreen(r);
			return { ...s, width: Math.max(80, r.width * k), size: Math.max(11, (g.label?.size ?? 12) * k), multiline: scene.entities.get(editing.id)?.kind === 'text' };
		}
		const m = toScreen(lg!.mid);
		return { x: m.x - 80, y: m.y - 12, width: 160, size: 12, multiline: false };
	});
	function editKey(e: KeyboardEvent) {
		e.stopPropagation();
		if (e.key === 'Escape') {
			e.preventDefault();
			cancelEdit();
		} else if (e.key === 'Enter' && !(e.shiftKey && editBox?.multiline)) {
			e.preventDefault();
			commitEdit();
			root.focus({ preventScroll: true });
		}
	}

	/* ───────────── API ───────────── */
	/** Zooms and pans so `ids` (default every visible entity) are in view. */
	export function fit(ids?: Id[], options: { padding?: number; animate?: boolean } = {}) {
		editor.fit(ids ?? null, options.padding ?? 48, options.animate ?? true);
	}
	/** Zooms to `zoom`, keeping the chart point `around` (default the centre of the view) in place. */
	export function zoomTo(zoom: number, around?: Point) {
		setView(zoomAround(view, zoom, around ?? { x: view.x + size.width / view.zoom / 2, y: view.y + size.height / view.zoom / 2 }));
	}
	/** Scrolls an entity into view and gives it keyboard focus (not selection). */
	export function focusItem(id: Id) {
		if (!scene.eg.has(id) || hidden.has(id)) return;
		editor.setFocus(id);
		root.focus({ preventScroll: true });
		focusVisible = true;
	}
	/** Starts editing an item's label inline (also for an item the app is about to add, e.g. right after `oncreate`). */
	export function editLabel(id: Id) {
		editor.editLabel(id);
	}
	/** Client pixels to chart units. */
	export function toChart(client: Point): Point {
		return editor.toChart(client);
	}
	/** Chart units to client pixels. */
	export function toClient(chart: Point): Point {
		return editor.toClient(chart);
	}
	/** Changes an entity's kind under the same id (reports a `replace` op). */
	export function changeKind(id: Id, item: NetworkEntity) {
		editor.changeKind(id, item, 'api');
	}
	const later = (what: string) => Promise.reject(new DOMException(`truss-network: ${what} is not available yet (P2)`, 'NotSupportedError'));
	/** Runs a layout (P2: rejects with a NotSupportedError for now). */
	export function layout(kind: LayoutKind, options?: LayoutOptions): Promise<void> {
		void kind;
		void options;
		return later('layout');
	}
	/** Exports SVG (P2: rejects with a NotSupportedError for now). */
	export function exportSvg(options?: ExportOptions): Promise<string> {
		void options;
		return later('exportSvg');
	}
	/** Exports PNG (P2: rejects with a NotSupportedError for now). */
	export function exportPng(options?: ExportOptions & { scale?: number }): Promise<Blob> {
		void options;
		return later('exportPng');
	}
	/** Prints (P2: rejects with a NotSupportedError for now). */
	export function print(options?: ExportOptions): Promise<void> {
		void options;
		return later('print');
	}
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex (an application region: one tab stop, its items reached with the arrow keys) -->
<div
	{...rest}
	bind:this={root}
	class={['trn', klass, { pan: mode === 'pan', linking: mode === 'link' }]}
	role="application"
	tabindex="0"
	aria-label={label}
	aria-roledescription={L.chart}
	aria-describedby="{uid}-help"
	aria-activedescendant={focusId && byId.has(focusId) && !hidden.has(focusId) ? domId(listed.findIndex((e) => e.id === focusId)) : undefined}
	data-renderer="canvas"
	{onkeydown}
	onfocus={(e) => {
		if (e.target === root) focusVisible = root.matches(':focus-visible');
	}}
	onblur={() => (focusVisible = false)}
>
	{#if mounted}
		<canvas
			bind:this={canvas}
			aria-hidden="true"
			{onpointerdown}
			{onpointermove}
			{onpointerup}
			onpointercancel={(e) => editor.pointerCancel(e)}
			onlostpointercapture={(e) => editor.g && editor.g.kind !== 'press' && editor.pointerCancel(e)}
			onpointerleave={() => cursor(null)}
			{onwheel}
			ondblclick={(e) => editor.dblclick({ x: e.clientX, y: e.clientY })}
			oncontextmenu={(e) => {
				if (editor.contextMenu({ x: e.clientX, y: e.clientY }, () => {})) e.preventDefault();
			}}
		></canvas>
	{/if}
	<ul class="sr-only" aria-label={L.itemList}>
		{#each listed as e, i (e.id)}
			<li id={domId(i)}>
				{nameOf(e)}{#if selSet.has(e.id)}, {L.selected}{/if}{#each peerNames.get(e.id) ?? [] as name, j (j)}, {fill(L.peerSelected, { name })}{/each}
				{#if linksOf.get(e.id)}
					<ul>
						{#each linksOf.get(e.id) ?? [] as l (l.id)}
							<li>{fill(L.linkFromTo, { from: nameOf(byId.get(endId(l.from))), to: nameOf(byId.get(endId(l.to))) })}{#if l.label}: {l.label}{/if}{#if selSet.has(l.id)}, {L.selected}{/if}</li>
						{/each}
					</ul>
				{/if}
			</li>
		{/each}
	</ul>
	<p id="{uid}-help" class="sr-only">{L.instructions}</p>
	<div class="sr-only" aria-live="polite">{announcement}</div>
	{#if editing && editBox}
		{#if editBox.multiline}
			<textarea bind:this={input} class="edit" aria-label={L.editLabel} value={editing.value} onkeydown={editKey} onblur={commitEdit} {@attach cssvars(() => ({ left: `${editBox.x}px`, top: `${editBox.y}px`, width: `${editBox.width}px`, 'font-size': `${editBox.size}px` }))}></textarea>
		{:else}
			<input bind:this={input} class="edit" aria-label={L.editLabel} value={editing.value} onkeydown={editKey} onblur={commitEdit} {@attach cssvars(() => ({ left: `${editBox.x}px`, top: `${editBox.y}px`, width: `${editBox.width}px`, 'font-size': `${editBox.size}px` }))} />
		{/if}
	{/if}
</div>

<style>
	.trn {
		position: relative;
		width: 100%;
		height: 100%;
		min-height: 320px;
		overflow: hidden;
		background: var(--tr-surface);
		color: var(--tr-on-surface);
		font-family: var(--tr-font-sans, sans-serif);
		border-radius: var(--tr-radius-md, 4px);
		outline: none;
		box-sizing: border-box;
	}
	.trn:focus-visible {
		box-shadow: inset 0 0 0 2px var(--tr-focus-ring, var(--tr-primary));
	}
	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		display: block;
		touch-action: none;
		cursor: default;
	}
	.pan canvas {
		cursor: grab;
	}
	.linking canvas {
		cursor: crosshair;
	}
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: -1px;
		padding: 0;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
		border: 0;
	}
	.edit {
		position: absolute;
		box-sizing: border-box;
		min-height: 1.6em;
		padding: 1px 4px;
		font: inherit;
		color: var(--tr-on-surface);
		background: var(--tr-surface);
		border: 1px solid var(--tr-primary);
		border-radius: var(--tr-radius-sm, 2px);
		outline: 2px solid var(--tr-focus-ring, var(--tr-primary));
		outline-offset: 1px;
		resize: none;
		z-index: 1;
	}
</style>
