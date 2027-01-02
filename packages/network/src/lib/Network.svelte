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
		instructions: 'Arrow keys move between items, Shift extends the selection, Space selects, Ctrl+A selects all, Enter opens, Tab goes through the links of the focused item, F2 edits the label, Delete removes, L starts a link, Ctrl and arrows nudge, plus and minus zoom, 0 fits, Escape cancels.',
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
	import { draw, Layer, Pictures, viewRect, type TimeAxisState } from './render.js';
	import { clearRulerWidths, rangeText, rulerStep, RULER_FONT, RULER_H, Zone, type TimeScale } from './time.js';
	import { buildSvg } from './export-svg.js';
	import { defaultMeasure, publicScale } from './timescale.js';
	import { cull, exportSet, MAX_PAGES, PICTURE_BUDGET, pictureSource, pngScale, printPages, printPlan, readable, themed, toPng, type ExportSet, type Orientation, type PageSize, type PrintFit } from './export.js';
	import { readPalette, ColorCache, type Palette } from './theme.js';
	import { GlyphCache } from './icons.js';
	import { endId, LINE_H } from './geometry.js';
	import { linksByEnd, revealView, zoomAround } from './nav.js';
	import { LayoutRunner, abortError, layoutBase, layoutMoves, layoutRequest, type Moved } from './layout-client.js';
	import type { ChangeOrigin, ContextMenuEvent, Emphasis, ExportOptions, GridOptions, HitTarget, Id, LayoutKind, LayoutOptions, Mode, NetworkChange, NetworkEntity, NetworkItem, NetworkLink, NetworkProps, NetworkTimeScale, Peer, Point, TimeAxis, Viewport } from './types.js';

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
		/**
		 * A time axis: events are placed by their start (proportional: as wide as their span), bounded theme lines span their times, link ends
		 * attach at their `t`, and a ruler runs along the top. Timed events drag vertically only and have no resize handles.
		 */
		timeAxis?: TimeAxis | null;
		/** On a time axis, horizontal drags and Ctrl/⌘+arrow nudges of events set their times, and a link end dragged along a theme line sets its `t`. */
		timeEditable?: boolean;
		/** IANA zone for event dates and the ruler (default the browser's). */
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
		/** The time scale the chart uses: once mounted, then whenever it changes (null without a time axis). Build your own time views on it. */
		ontimescale?: (scale: NetworkTimeScale | null) => void;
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
		ontimescale,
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
	/** Each entity's listed links (built in one pass), and the list-item id of each link: the one under its `from` entity. */
	const linksOf = $derived(linksByEnd(links, (id) => !hidden.has(id), (id) => byId.has(id) && !hidden.has(id)));
	const selSet = $derived(new Set(selection));
	const peerNames = $derived.by(() => {
		const out = new Map<Id, string[]>();
		for (const p of peers)
			for (const id of p?.selection ?? []) {
				const list = out.get(id);
				if (list) list.push(p.name);
				else out.set(id, [p.name]);
			}
		return out;
	});
	// Stable list-item ids, by item id (a link's is on the item under its `from` entity): they do not shift when items come and go.
	const domIds = new Map<Id, string>();
	const domId = (id: Id, prefix: 'e' | 'l') => {
		let d = domIds.get(id);
		if (!d) domIds.set(id, (d = `${uid}-${prefix}${domIds.size}`));
		return d;
	};
	type LinkRow = { id: Id; dom: string | undefined; text: string };
	type Row = { id: Id; dom: string; text: string; links: LinkRow[]; key: string; deps: unknown[] };
	/**
	 * The list's rows as text. A row whose inputs are the same objects is reused without building any text, and one whose text comes out the
	 * same stays the same object: a drag (one item changes per update) or a document in which every item moved (new objects, same names)
	 * leaves the list alone instead of re-rendering thousands of items.
	 */
	const rowMemo = new Map<Id, Row>();
	const same = (a: unknown[], b: unknown[]) => a.length === b.length && a.every((x, i) => x === b[i]);
	const rows = $derived.by(() => {
		const out: Row[] = [];
		for (const e of listed) {
			const prev = rowMemo.get(e.id);
			const deps: unknown[] = [e, selSet.has(e.id), (peerNames.get(e.id) ?? []).join('\u0000'), L];
			for (const l of linksOf.get(e.id) ?? []) deps.push(l, byId.get(endId(l.from)), byId.get(endId(l.to)), selSet.has(l.id));
			if (prev && same(prev.deps, deps)) {
				out.push(prev);
				continue;
			}
			let text = nameOf(e);
			if (selSet.has(e.id)) text += `, ${L.selected}`;
			for (const name of peerNames.get(e.id) ?? []) text += `, ${fill(L.peerSelected, { name })}`;
			const ls: LinkRow[] = (linksOf.get(e.id) ?? []).map((l) => {
				let t = fill(L.linkFromTo, { from: nameOf(byId.get(endId(l.from))), to: nameOf(byId.get(endId(l.to))) });
				if (l.label) t += `: ${l.label}`;
				if (selSet.has(l.id)) t += `, ${L.selected}`;
				return { id: l.id, dom: endId(l.from) === e.id ? domId(l.id, 'l') : undefined, text: t };
			});
			const key = `${text}\u0000${ls.map((l) => `${l.id}\u0001${l.dom ?? ''}\u0001${l.text}`).join('\u0002')}`;
			const row = prev?.key === key ? Object.assign(prev, { deps }) : { id: e.id, dom: domId(e.id, 'e'), text, links: ls, key, deps };
			rowMemo.set(e.id, row);
			out.push(row);
		}
		return out;
	});
	const activeId = $derived.by(() => {
		if (!focusId || hidden.has(focusId)) return undefined;
		if (byId.has(focusId)) return domId(focusId, 'e');
		return rows.some((r) => r.links.some((l) => l.id === focusId && l.dom)) ? domId(focusId, 'l') : undefined;
	});

	/* ───────────── state ───────────── */
	let root: HTMLDivElement;
	let canvas = $state<HTMLCanvasElement>();
	let mounted = $state(false);
	/** False again once torn down: queued callbacks (a resize, a promise, a timer) check it and do nothing. */
	let alive = false;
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
	/** An event's date line: its `dateFormat` (default date and time) in its own zone if it names one, else the chart's `timeZone`. */
	const formatDate = (e: NetworkEntity & { kind: 'event' }) => {
		const opts = e.dateFormat ?? { dateStyle: 'medium', timeStyle: 'short' };
		const k = JSON.stringify(opts);
		let f = formats.get(k);
		if (!f) {
			const zoned = timeZone && !opts.timeZone ? { ...opts, timeZone } : opts;
			try {
				f = new Intl.DateTimeFormat(undefined, zoned);
			} catch {
				// a zone (or an option) the browser does not know: the browser's zone, then the defaults
				try {
					f = new Intl.DateTimeFormat(undefined, { ...opts, timeZone: undefined });
				} catch {
					f = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
				}
			}
			formats.set(k, f);
		}
		const valid = (t: unknown) => typeof t === 'number' && Number.isFinite(t);
		if (!valid(e.start)) return '';
		return valid(e.end) ? f.formatRange(e.start, e.end!) : f.format(e.start);
	};

	const scene = new Scene(measure, formatDate);
	/** The zone the ruler's ticks, time snapping and nudges follow. */
	const zone = $derived(new Zone(timeZone));
	const rulerOn = () => !!timeAxis && timeAxis.ruler !== false && !!scene.time;
	const rulerMeasure = (text: string) => measure(text, RULER_FONT);
	/** The time axis as the renderer takes it (null without one). */
	const axisState = (): TimeAxisState | null => (scene.time ? { time: scene.time, zone, ruler: rulerOn(), measure: rulerMeasure } : null);
	/** The scale apps see (`ontimescale`, `timeScale()`): the scene's mapping in the ruler's zone and font, one object per mapping and zone. */
	let live: { time: TimeScale; zone: Zone; value: NetworkTimeScale } | null = null;
	function liveScale(): NetworkTimeScale | null {
		const time = scene.time;
		if (!time) return (live = null);
		if (live?.time !== time || live.zone !== zone) live = { time, zone, value: publicScale(time, zone, () => (measureCtx ? rulerMeasure : defaultMeasure)) };
		return live.value;
	}
	let reported: NetworkTimeScale | null | undefined;
	/** Tells the app when the scale changed (a new axis, zone or set of times, or a time drag ended), once mounted. */
	function reportScale() {
		if (!mounted || !ontimescale) return;
		const now = liveScale();
		if (now === reported) return;
		reported = now;
		ontimescale(now);
	}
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
		props: () => ({
			readonly, mode, timeAxis: !!timeAxis, timeEditable: !!timeEditable, zone, rulerH: rulerOn() ? RULER_H : 0, grid, hidden: (id) => hidden.has(id), reducedMotion: prefersReducedMotion, oncreate, onactivate, oncontextmenu,
			tickStep: () => (scene.time?.mode === 'proportional' && measureCtx ? rulerStep(scene.time, zone, view.zoom, rulerMeasure) : null)
		}),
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
		if (!raf && alive) raf = requestAnimationFrame(frame);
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
			handles: editor.handlesFor(),
			endHandles: editor.timesEditable(),
			axis: axisState()
		});
		axisText();
		reportScale();
		// one User Timing measure a frame, for profiling (and the perf check): kept out of the buffer, observers still see it
		performance.measure('truss-network:frame', { start: t0 });
		performance.clearMeasures('truss-network:frame');
	}
	/**
	 * The ruler's screen-reader equivalent: the visible range, as text (named by `labels.timeAxis`). Brought up to date a little after the view
	 * settles, not on every frame of a pan.
	 */
	let rangeLabel = $state('');
	let rangeKey = '';
	let rangeTimer: ReturnType<typeof setTimeout> | undefined;
	function axisText() {
		const a = axisState();
		if (!a?.ruler) return;
		// the mapping, not the document: a remote op that places nothing differently does not restart the wait
		const key = `${view.x}|${view.zoom}|${size.width}|${scene.timeVersion}|${zone.name}`;
		if (key === rangeKey) return;
		rangeKey = key;
		clearTimeout(rangeTimer);
		rangeTimer = setTimeout(() => {
			const now = axisState();
			if (!alive || !now?.ruler) return;
			const step = now.time.mode === 'proportional' ? rulerStep(now.time, now.zone, view.zoom, rulerMeasure) : null;
			rangeLabel = rangeText(now.time, now.zone, { x: view.x, zoom: view.zoom, width: size.width }, step);
		}, 120);
	}
	function draft() {
		const d = editor.g?.kind === 'link' && editor.g.started ? editor.g : editor.keyLink;
		return d ? { from: d.fromPt, to: d.to } : null;
	}

	/**
	 * Follows the element's size. Setting a canvas's size clears it, so the picture is redrawn at once, in the same callback (a ResizeObserver
	 * runs after layout and before paint): waiting a frame would show a blank canvas on every frame of an animated resize (a drawer sliding in).
	 * Does nothing once the component is torn down (a resize can still be queued then).
	 */
	function resize() {
		if (!alive || !root || !canvas) return;
		const r = root.getBoundingClientRect();
		size = { width: Math.max(1, Math.round(r.width)), height: Math.max(1, Math.round(r.height)) };
		dpr = window.devicePixelRatio;
		const w = Math.round(size.width * dpr);
		const hgt = Math.round(size.height * dpr);
		if (canvas.width !== w || canvas.height !== hgt) [canvas.width, canvas.height] = [w, hgt];
		if (!fitted && scene.entities.size) {
			fitted = true;
			editor.fit(null, 48, false);
		}
		cancelAnimationFrame(raf);
		frame();
	}

	/* ───────────── announcements (polite, throttled) ───────────── */
	// two queues into one live region: the user's own actions are said at once; other users' changes are coalesced and said at most every
	// 1.5 s. Neither drops the other: a selection said meanwhile does not cancel a pending remote summary.
	let lastSaid = 0;
	let sayTimer: ReturnType<typeof setTimeout> | undefined;
	let remoteTimer: ReturnType<typeof setTimeout> | undefined;
	let queued = '';
	let remoteQueued = '';
	function announce(text: string, throttle = true) {
		if (throttle) {
			remoteQueued = text;
			clearTimeout(remoteTimer);
			remoteTimer = setTimeout(() => {
				announcement = remoteQueued;
				lastSaid = Date.now();
			}, Math.max(0, lastSaid + 1500 - Date.now()));
			return;
		}
		queued = text;
		clearTimeout(sayTimer);
		sayTimer = setTimeout(() => {
			announcement = queued;
			lastSaid = Date.now();
		}, 0);
	}

	/* ───────────── document sync ───────────── */
	/**
	 * Reconciles a new document. Should reconciling ever throw on data it did not expect, the scene is rebuilt from scratch instead of being
	 * left half updated; what was removed is still reported, and nothing is announced as added or changed.
	 */
	function syncScene(e: readonly NetworkEntity[], l: readonly NetworkLink[]) {
		try {
			return scene.sync(e, l);
		} catch {
			const before = [...scene.entities.keys(), ...scene.links.keys()];
			scene.reset();
			scene.sync(e, l);
			return { added: [], changed: [], removed: before.filter((id) => !scene.entities.has(id) && !scene.links.has(id)) };
		}
	}

	// turned read-only: a running gesture is cancelled (its begin gets a cancel) and an open label edit closes without committing
	$effect(() => {
		if (!readonly) return;
		untrack(() => {
			editor.cancel();
			editing = null;
		});
	});

	// time editing needs a time axis: without one nothing is placed by time, so no gesture changes a time (said once)
	let editWarned = false;
	$effect(() => {
		if (!timeEditable || timeAxis || editWarned) return;
		editWarned = true;
		console.warn('[truss-network] `timeEditable` needs a `timeAxis`: without one no gesture changes start, end or t.');
	});

	// the time axis: what it places is laid out again when it (or any of its fields) changes
	$effect.pre(() => {
		const a = timeAxis;
		void [a?.mode, a?.scale, a?.origin, a?.ruler];
		untrack(() => {
			scene.setAxis(a ? { ...a } : null);
			editor.axisChanged();
			rangeKey = '';
			reportScale();
			invalidate();
		});
	});

	$effect.pre(() => {
		const e = entities;
		const l = links;
		if (!mounted) return;
		untrack(() => {
			const res = syncScene(e, l);
			editor.sync(res.removed);
			layoutSynced();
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
			reportScale();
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
		void [selection, hidden, dimmed, highlighted, peers, grid, mode, readonly, focusVisible, focusId, timeEditable];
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
			rangeKey = '';
			reportScale();
			invalidate();
		});
	});

	// a new `ontimescale` hears the current scale at once
	$effect(() => {
		void ontimescale;
		untrack(() => {
			reported = undefined;
			reportScale();
		});
	});

	onMount(() => {
		measureCtx = document.createElement('canvas').getContext('2d');
		font = getComputedStyle(root).fontFamily;
		palette = readPalette(root);
		colors = new ColorCache(root);
		mounted = true;
		alive = true;
		const stops = [
			observeResize(root, resize),
			onThemeChange(root, () => {
				palette = readPalette(root);
				colors.clear();
				clearRulerWidths();
				styleKey++;
				invalidate();
			}),
			watchDpr()
		];
		tick().then(resize);
		return () => {
			alive = false;
			for (const s of stops) s();
			cancelAnimationFrame(raf);
			cancelAnimationFrame(cursorRaf);
			clearTimeout(sayTimer);
			clearTimeout(remoteTimer);
			clearTimeout(againTimer);
			clearTimeout(rangeTimer);
			layoutCtl?.abort();
			finishAnimation();
			runner?.destroy();
			printJob?.cancel();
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
			mq = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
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
		finishAnimation();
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
		const z = view.zoom;
		editor.pointerMove(e);
		// a pinch: the overview layer is scaled from its first frame
		if (view.zoom !== z) layer.zoomedAt = performance.now();
		cursor(editor.toChart({ x: e.clientX, y: e.clientY }));
	}
	function onpointerup(e: PointerEvent) {
		editor.pointerUp(e);
		invalidate();
	}
	function onwheel(e: WheelEvent) {
		e.preventDefault();
		const z = view.zoom;
		editor.wheel(e);
		if (view.zoom !== z) layer.zoomedAt = performance.now();
	}

	/* ───────────── keyboard ───────────── */
	function onkeydown(e: KeyboardEvent) {
		if (e.target !== root) return;
		finishAnimation();
		if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) {
			const id = focusId ?? selection[0];
			// an item's own point (a theme line's nearest the view's middle, within its span), else the view's middle
			const known = !!id && (scene.eg.has(id) || scene.lg.has(id));
			const at = editor.toClient(known ? editor.centerOf(id!) : { x: view.x + size.width / view.zoom / 2, y: view.y + size.height / view.zoom / 2 });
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
			if (!alive) return;
			input?.focus();
			input?.select();
		});
	}
	function commitEdit() {
		const ed = editing;
		if (!ed) return;
		editing = null;
		editor.commitLabel(ed.id, input!.value);
	}
	function cancelEdit() {
		editing = null;
		root.focus({ preventScroll: true });
	}
	/** Where the inline editor goes, in pixels (follows the view). */
	function boxOf(ed: { id: Id }) {
		const g = scene.eg.get(ed.id);
		const lg = scene.lg.get(ed.id);
		const k = view.zoom;
		const toScreen = (p: Point) => ({ x: (p.x - view.x) * k, y: (p.y - view.y) * k });
		if (g?.line) return { x: Math.max(8, ((g.line.x0 ?? -Infinity) - view.x) * k + 8), y: (g.line.y - view.y) * k - 28, width: 220, size: 12, multiline: false };
		if (g) {
			const r = g.label && g.label.align === 'center' ? { x: g.label.x - Math.max(g.shape.width, 140) / 2, y: g.label.y, width: Math.max(g.shape.width, 140) } : g.label ? { x: g.label.x - (g.label.align === 'start' ? 0 : g.label.width), y: g.label.y, width: g.label.width } : { x: g.shape.x, y: g.shape.y, width: g.shape.width };
			const s = toScreen(r);
			return { ...s, width: Math.max(80, r.width * k), size: Math.max(11, (g.label?.size ?? 12) * k), multiline: scene.entities.get(ed.id)!.kind === 'text' };
		}
		// over the label where it is drawn (beside a short link's line: labelPlace)
		const b = lg!.label;
		const m = toScreen(b ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : lg!.mid);
		return { x: m.x - 80, y: m.y - 12, width: 160, size: 12, multiline: false };
	}
	/** The inline editor's position and size, as CSS properties (set through the CSSOM). */
	const editStyle = () => {
		const b = boxOf(editing!);
		return { left: `${b.x}px`, top: `${b.y}px`, width: `${b.width}px`, 'font-size': `${b.size}px` };
	};
	function editKey(e: KeyboardEvent) {
		e.stopPropagation();
		if (e.key === 'Escape') {
			e.preventDefault();
			cancelEdit();
		} else if (e.key === 'Enter' && !(e.shiftKey && boxOf(editing!).multiline)) {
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
	/** The time scale the chart uses now (its zone and ruler font), or null without a time axis: the object `ontimescale` reports. */
	export function timeScale(): NetworkTimeScale | null {
		return liveScale();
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

	/* ───────────── layout ───────────── */
	let runner: LayoutRunner | undefined;
	let layoutCtl: AbortController | null = null;
	/** An animating entity, with the document object it had when the result was reported (a different one is the echo or a newer value). */
	type Animated = Moved & { doc: NetworkEntity | undefined };
	/** The running layout animation: what moves, and how to end it (jump to the end and hand the result to the editor's settling). */
	let anim: { moved: Animated[]; raf: number; done: () => void } | null = null;
	const at = (e: NetworkEntity | undefined, p: { x: number; y: number }) => !!e && e.x === p.x && e.y === p.y;

	/**
	 * A new document arrived while the layout animates: an entity whose value is not the layout's own (a peer moved, locked or removed it)
	 * stops animating and shows the document at once. The echo of the layout's own change animates on.
	 */
	function layoutSynced() {
		const a = anim;
		if (!a) return;
		a.moved = a.moved.filter((m) => {
			const doc = scene.entities.get(m.id);
			if (doc === m.doc) return true;
			if (at(doc, m.to) && !doc!.locked) {
				m.doc = doc;
				return true;
			}
			if (doc) scene.override(m.id, null);
			return false;
		});
		invalidate();
	}
	/** More entities than this move without animation (a frame would have to lay out every one of them and their links). */
	const ANIMATE_MAX = 400;
	const ANIMATE_MS = 400;

	/** Shows the animation's last frame at once and settles it (a gesture, a key, a new layout or teardown interrupts it). */
	function finishAnimation() {
		const a = anim;
		if (!a) return;
		anim = null;
		cancelAnimationFrame(a.raf);
		// only what still waits for the layout's echo keeps showing the result (settling): the echo itself, or a newer value, shows as it is
		const busy = editor.busy();
		const waiting: Id[] = [];
		for (const m of a.moved) {
			const doc = scene.entities.get(m.id);
			if (!doc || busy.has(m.id)) continue;
			if (doc === m.doc && !at(doc, m.to)) {
				scene.override(m.id, m.to);
				waiting.push(m.id);
			} else scene.override(m.id, null);
		}
		editor.settle(waiting);
		invalidate();
		a.done();
	}

	function animate(moved: Animated[]): Promise<void> {
		return new Promise((done) => {
			const t0 = performance.now();
			const a = { moved, raf: 0, done };
			anim = a;
			const step = (t: number) => {
				if (anim !== a) return;
				const k = Math.min(1, (t - t0) / ANIMATE_MS);
				if (k >= 1) return finishAnimation();
				const ease = 1 - (1 - k) ** 3;
				// a gesture that took an entity owns it from then on
				const busy = editor.busy();
				if (busy.size) a.moved = a.moved.filter((m) => !busy.has(m.id));
				for (const m of a.moved) scene.override(m.id, { x: m.from.x + (m.to.x - m.from.x) * ease, y: m.from.y + (m.to.y - m.from.y) * ease });
				invalidate();
				a.raf = requestAnimationFrame(step);
			};
			a.raf = requestAnimationFrame(step);
		});
	}

	/**
	 * Runs a layout in a worker. `ids` (default the selected entities, else every visible one) move; every other entity, and locked ones, stay
	 * where they are as obstacles. The result is reported as one `once` change (origin and action `layout`) of absolute moves for what
	 * actually moved, at the start of the animation to it, so the document holds the final positions from the first frame. A new layout
	 * cancels a running one. Read-only, nothing is computed or reported and the promise resolves.
	 */
	export async function layout(kind: LayoutKind, options: LayoutOptions = {}): Promise<void> {
		if (options.signal?.aborted) throw abortError();
		if (readonly || !alive) return;
		layoutCtl?.abort();
		finishAnimation();
		const ctl = new AbortController();
		layoutCtl = ctl;
		const stop = () => ctl.abort();
		options.signal?.addEventListener('abort', stop, { once: true });
		try {
			const req = layoutRequest(scene, kind, options, { selection, hidden: (id) => hidden.has(id), timeAxis: !!timeAxis });
			const base = layoutBase(scene, req);
			runner ??= new LayoutRunner();
			const res = await runner.run(req, ctl.signal);
			if (ctl.signal.aborted) throw abortError();
			if (!alive || readonly) return;
			// checked against the chart as it is now: what was locked, hidden, removed, moved or taken by a gesture meanwhile stays
			const busy = editor.busy();
			const { ops, moved } = layoutMoves(scene, req, res, base, { hidden: (id) => hidden.has(id), busy: (id) => busy.has(id) });
			const docs = moved.map((m): Animated => ({ ...m, doc: scene.entities.get(m.id) }));
			if (!editor.layoutResult(ops)) return;
			// cancelled after the result was reported: the change stands, the animation jumps to its end
			ctl.signal.addEventListener('abort', finishAnimation, { once: true });
			const motion = (options.animate ?? true) && !prefersReducedMotion() && moved.length <= ANIMATE_MAX;
			if (motion) await animate(docs);
		} finally {
			options.signal?.removeEventListener('abort', stop);
			if (layoutCtl === ctl) layoutCtl = null;
		}
	}
	/* ───────────── export and print ───────────── */
	const unmounted = (what: string) => new DOMException(`truss-network: ${what} needs a mounted chart`, 'InvalidStateError');
	/** Counts exports, so the ids of two exports of one chart never collide when both are inlined in a page. */
	let exports = 0;
	/**
	 * What an export shows, and its colours (dispose of them once everything is drawn). It shows the document: while a gesture or a layout
	 * animation shows other positions, the export lays out the document afresh.
	 */
	function prepare(options: ExportOptions) {
		let sc = scene;
		if (scene.overrides.size) {
			sc = new Scene(measure, formatDate, () => {});
			sc.setAxis(scene.axis);
			sc.sync(entities, links);
		}
		const set = exportSet(sc, options.scope ?? 'all', { hidden: (id) => hidden.has(id), selection: selSet, view: viewRect(view, size.width, size.height), ruler: !!sc.time && rulerOn() });
		return { sc, set, theme: themed(root, options.theme ?? 'current', { palette, colors }), pics: pictureSource((u) => pictures.get(u)), id: `trn-${uid}-${++exports}` };
	}
	type Prepared = ReturnType<typeof prepare>;
	function svgOf(options: ExportOptions, p: Prepared, set: ExportSet = p.set, id = p.id, paper?: { width: string; height: string }): string {
		return buildSvg({
			scene: p.sc, palette: p.theme.palette, colors: p.theme.colors, icons, measure, rect: set.rect, entities: set.entities, links: set.links, dimmed, highlighted,
			overlays: options.overlays ? { selection: selSet, peers } : null,
			background: options.background === 'transparent' ? null : p.theme.palette.surface,
			picture: (url) => p.pics.get(url),
			title: label,
			idPrefix: id,
			size: paper,
			time: p.sc.time ? { scale: p.sc.time, zone, ruler: set.ruler ?? null, label: L.timeAxis } : null
		});
	}
	function warnPictures(p: Prepared, what: string) {
		if (p.pics.over) console.warn(`[truss-network] ${what}: the pictures are over ${PICTURE_BUDGET / 1024 / 1024} MB; the rest are drawn as their icons.`);
	}
	/**
	 * A standalone SVG document of the chart, built from the scene (not a screenshot): `scope` `all` (default), `selection` or `viewport`;
	 * `overlays` adds selection outlines and presence; `background` `theme` (default) or `transparent`; `theme` `current` (default), `light`
	 * or `dark`, whatever the page shows. Rejects with an InvalidStateError once unmounted.
	 */
	export async function exportSvg(options: ExportOptions = {}): Promise<string> {
		if (!alive) throw unmounted('exportSvg');
		const p = prepare(options);
		try {
			return svgOf(options, p);
		} finally {
			p.theme.dispose();
			warnPictures(p, 'exportSvg');
		}
	}
	/**
	 * A PNG of the chart, drawn by the canvas renderer into a detached canvas at `scale` device pixels per chart unit (default the screen's
	 * pixel ratio, at least 2), with the same options as `exportSvg`. Over the browser's canvas limits the scale is lowered, with a warning;
	 * when the browser still cannot encode it, it tries again at half the scale (three times) before rejecting.
	 */
	export async function exportPng(options: ExportOptions & { scale?: number } = {}): Promise<Blob> {
		if (!alive) throw unmounted('exportPng');
		const p = prepare(options);
		const { rect } = p.set;
		const asked = typeof options.scale === 'number' && Number.isFinite(options.scale) && options.scale > 0 ? options.scale : Math.max(2, window.devicePixelRatio);
		let { scale, capped } = pngScale(rect.width, rect.height, asked);
		if (capped) console.warn(`[truss-network] exportPng: ${rect.width} × ${rect.height} at scale ${asked} is over the canvas limits; drawn at scale ${scale.toFixed(3)} instead.`);
		// a viewport export keeps links to ends off screen (the view culls the rest); the others hide what is not in the set
		const keep = new Set<Id>([...p.set.entities.map((e) => e.id), ...p.set.links.map((l) => l.id)]);
		const skip = options.scope === 'viewport' ? hidden : new Set<Id>([...p.sc.entities.keys(), ...p.sc.links.keys()].filter((id) => !keep.has(id)));
		const paint = (k: number, pics: Pictures) => {
			const canvas = document.createElement('canvas');
			canvas.width = Math.max(1, Math.round(rect.width * k));
			canvas.height = Math.max(1, Math.round(rect.height * k));
			const ctx = canvas.getContext('2d')!;
			draw(ctx, p.sc, {
				styleKey, layer: new Layer(), again: () => {},
				palette: p.theme.palette, colors: p.theme.colors, glyphs, pictures: pics, view: { x: rect.x, y: rect.y, zoom: 1 }, width: rect.width, height: rect.height, dpr: k,
				selection: options.overlays ? selSet : new Set(), focus: null, hidden: skip, dimmed, highlighted, peers: options.overlays ? peers : [], editing: null,
				marquee: null, draft: null, grid: { size: 16, visible: false }, handles: null,
				axis: p.sc.time ? { time: p.sc.time, zone, ruler: !!p.set.ruler, measure: rulerMeasure } : null
			});
			if (options.background !== 'transparent') {
				ctx.setTransform(1, 0, 0, 1, 0, 0);
				ctx.globalCompositeOperation = 'destination-over';
				ctx.fillStyle = p.theme.palette.surface;
				ctx.fillRect(0, 0, canvas.width, canvas.height);
			}
			return { canvas, ctx };
		};
		const none = { get: () => null } as unknown as Pictures;
		try {
			for (let attempt = 0; ; attempt++) {
				let { canvas, ctx } = paint(scale, pictures);
				if (!readable(ctx)) {
					// a picture from another origin tainted the canvas, for good: a fresh canvas, with the icons instead
					console.warn('[truss-network] exportPng: a picture cannot be exported (another origin without CORS); its icon is drawn instead.');
					({ canvas } = paint(scale, none));
				}
				const blob = await toPng(canvas);
				if (blob) return blob;
				if (attempt === 3) throw new DOMException('truss-network: the PNG could not be encoded', 'EncodingError');
				scale /= 2;
				console.warn(`[truss-network] exportPng: the browser could not encode the PNG; trying again at scale ${scale.toFixed(3)}.`);
			}
		} finally {
			p.theme.dispose();
		}
	}
	let printJob: { cancel: () => void } | null = null;
	/**
	 * Opens the browser's print dialog for the chart, cut into `pageSize` pages (a4, letter or a3; `orientation` chosen for the fewest pages
	 * when omitted) at `fit` (`actual` size by default, `page`, or at most a number of pages across; never more than 100 pages), with the
	 * export options (`theme` defaults to `light` here: paper). Each page is an SVG of just what is on it, in a print-only container that is
	 * removed once the dialog is closed, when the promise resolves (see printPages for how that is told).
	 */
	export async function print(options: ExportOptions & { pageSize?: PageSize; orientation?: Orientation; fit?: PrintFit } = {}): Promise<void> {
		if (!alive) throw unmounted('print');
		printJob?.cancel();
		const opts = { ...options, theme: options.theme ?? 'light' };
		const p = prepare(opts);
		const plan = printPlan(p.set.rect, options.pageSize, options.orientation, options.fit);
		if (plan.capped) console.warn(`[truss-network] print: the chart would take more than ${MAX_PAGES} pages; it prints at ${Math.round(plan.scale * 100)}% on ${plan.pages.length}.`);
		let pages: string[];
		try {
			const paper = { width: `${plan.paper.width}mm`, height: `${plan.paper.height}mm` };
			pages = plan.pages.map((r, i) => svgOf(opts, p, cull(p.sc, p.set, r), `${p.id}-p${i}`, paper));
		} finally {
			p.theme.dispose();
			warnPictures(p, 'print');
		}
		const job = printPages(pages, plan);
		printJob = job;
		try {
			await job.done;
		} finally {
			if (printJob === job) printJob = null;
		}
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
	aria-describedby={rangeLabel && rulerOn() ? `${uid}-help ${uid}-axis` : `${uid}-help`}
	aria-activedescendant={activeId}
	data-renderer="canvas"
	{onkeydown}
	onfocus={() => (focusVisible = root.matches(':focus-visible'))}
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
		{#each rows as r (r.id)}
			<li id={r.dom}>
				{r.text}
				{#if r.links.length}
					<ul>
						{#each r.links as l (l.id)}
							<li id={l.dom}>{l.text}</li>
						{/each}
					</ul>
				{/if}
			</li>
		{/each}
	</ul>
	<p id="{uid}-help" class="sr-only">{L.instructions}</p>
	{#if rangeLabel && timeAxis && timeAxis.ruler !== false}
		<!-- the ruler's screen-reader equivalent: the visible range of time -->
		<div id="{uid}-axis" class="sr-only" role="group" aria-label={L.timeAxis}>{rangeLabel}</div>
	{/if}
	<div class="sr-only" aria-live="polite">{announcement}</div>
	{#if editing}
		{#if boxOf(editing).multiline}
			<textarea bind:this={input} class="edit" aria-label={L.editLabel} value={editing.value} onkeydown={editKey} onblur={commitEdit} {@attach cssvars(editStyle)}></textarea>
		{:else}
			<input bind:this={input} class="edit" aria-label={L.editLabel} value={editing.value} onkeydown={editKey} onblur={commitEdit} {@attach cssvars(editStyle)} />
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
	/* print(): a print-only container of page SVGs (added to <body> while printing); the rest of the page is hidden meanwhile */
	:global(.trn-print) {
		display: none;
	}
	@media print {
		/* an app shell that fixes its height and scrolls inside (height: 100%; overflow: hidden) would clip the pages to one */
		:global(html.trn-printing),
		:global(html.trn-printing body) {
			height: auto !important;
			min-height: 0 !important;
			max-height: none !important;
			overflow: visible !important;
		}
		:global(html.trn-printing body > :not(.trn-print)) {
			display: none !important;
		}
		:global(html.trn-printing body > .trn-print) {
			display: block;
		}
		:global(.trn-print-page) {
			break-after: page;
			break-inside: avoid;
		}
		:global(.trn-print-page:last-child) {
			break-after: auto;
		}
		:global(.trn-print-page > svg) {
			display: block;
		}
		:global(.trn-print-page.trn-a4-portrait) {
			page: trn-a4-portrait;
		}
		:global(.trn-print-page.trn-a4-landscape) {
			page: trn-a4-landscape;
		}
		:global(.trn-print-page.trn-letter-portrait) {
			page: trn-letter-portrait;
		}
		:global(.trn-print-page.trn-letter-landscape) {
			page: trn-letter-landscape;
		}
		:global(.trn-print-page.trn-a3-portrait) {
			page: trn-a3-portrait;
		}
		:global(.trn-print-page.trn-a3-landscape) {
			page: trn-a3-landscape;
		}
	}
	/* the margin matches PAGE_MARGIN_MM in export.ts (which adds an unnamed @page rule with it, only while a chart prints, for browsers
	   without named pages) */
	@page trn-a4-portrait {
		size: A4 portrait;
		margin: 10mm;
	}
	@page trn-a4-landscape {
		size: A4 landscape;
		margin: 10mm;
	}
	@page trn-letter-portrait {
		size: letter portrait;
		margin: 10mm;
	}
	@page trn-letter-landscape {
		size: letter landscape;
		margin: 10mm;
	}
	@page trn-a3-portrait {
		size: A3 portrait;
		margin: 10mm;
	}
	@page trn-a3-landscape {
		size: A3 landscape;
		margin: 10mm;
	}
</style>
