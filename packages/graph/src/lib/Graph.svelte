<script module lang="ts">
	export type GraphLabels = {
		/** Accessible name of the graph when it is interactive and not editable (an `aria-label` attribute replaces it). */
		graph: string;
		/** Accessible name of an editable graph. */
		graphEditor: string;
		/** Accessible name of a static graph (`interactive={false}`). */
		graphStatic: string;
		/** Accessible name of an edge: the ids of its two nodes. */
		edge: (from: string, to: string) => string;
		/** Name of a category in the legend when `categories` does not name it; `n` counts from 1. */
		category: (n: number) => string;
		/** Name of a node or edge kind in the legend when neither the `legend` prop nor `edgeKinds` names it; `kind` is the kind (`success`, `danger`, `parent_of`, ...). */
		kind: (kind: string) => string;
		/** Accessible name of the legend. */
		legend: string;
		/** Tooltip of a legend entry that shows or hides the edges of one kind. */
		toggleEdges: (kind: string) => string;
		/** Tooltip of a legend entry that shows or hides the nodes of one category. */
		toggleCategory: (category: string) => string;
		/** Accessible name of the badge that expands a collapsed node: its label and how many nodes it hides. */
		expand: (label: string, hidden: number) => string;
		/** Accessible name of the minimap. */
		minimap: string;
		/** Accessible name of the toolbar of zoom buttons. */
		controls: string;
		/** Accessible name of the zoom-in button. */
		zoomIn: string;
		/** Accessible name of the zoom-out button. */
		zoomOut: string;
		/** Accessible name of the fit-to-view button. */
		fitToView: string;
		/** Accessible name of the auto-layout button. */
		autoLayout: string;
	};
	const DEFAULTS: GraphLabels = {
		graph: 'Graph. Arrow keys move between nodes, Enter collapses or expands, plus and minus zoom, 0 fits to view.',
		graphEditor: 'Graph editor. Arrow keys move selected nodes, Delete removes, plus and minus zoom, 0 fits to view.',
		graphStatic: 'Graph. Arrow keys move between nodes, Enter collapses or expands.',
		edge: (from, to) => `Edge ${from} to ${to}`,
		category: (n) => `Category ${n}`,
		kind: (kind) => kind.charAt(0).toUpperCase() + kind.slice(1),
		legend: 'Legend',
		toggleEdges: (kind) => `Show or hide ${kind} edges`,
		toggleCategory: (category) => `Show or hide ${category} nodes`,
		expand: (label, hidden) => `Expand ${label}, ${hidden} hidden`,
		minimap: 'Minimap: drag to pan the view',
		controls: 'Graph controls',
		zoomIn: 'Zoom in',
		zoomOut: 'Zoom out',
		fitToView: 'Fit to view',
		autoLayout: 'Auto layout'
	};
</script>

<script lang="ts">
	import { useLabels } from './labels.js';
	import { cssvars } from './cssvars.js';
	import SsrStyle from './SsrStyle.svelte';
	import GeneratedStyle from './GeneratedStyle.svelte';
	const uid = $props.id();
	import { onMount, tick, untrack, type Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { Button, safeColor, startDrag, type DragOptions } from '@ruckc/truss-ui';
	import { SvelteMap } from 'svelte/reactivity';
	import { autoLayout, forceLayout, radialLayout } from './layout.js';
	import { cardHeight, grownHeight, pushApart } from './card.js';
	import { defaultPorts, opposite, portAnchor, routeEdge, spreadLabels, labelSize, type Anchor, type Rect } from './routing.js';
	import { NODE_H, NODE_W, type EdgeKind, type EdgeType, type GraphEdge, type GraphKindStyle, type GraphLayout, type GraphLayoutOptions, type GraphLegend, type GraphNode, type GraphPort, type HighlightDirection, type NodeCtx, type NodeRenderer } from './types.js';

	let {
		nodes = $bindable([]),
		edges = $bindable([]),
		selected = $bindable([]),
		selectedEdge = $bindable(),
		collapsed = $bindable([]),
		hiddenEdgeKinds = $bindable([]),
		hiddenCategories = $bindable([]),
		height = 480,
		edgeType = 'bezier',
		direction = 'LR',
		layout: layoutMode = 'layered',
		legend,
		legendAttrs,
		categories,
		edgeKinds,
		connectable = true,
		editable = true,
		fitOnMount = true,
		autoFit = false,
		fit: fitMode = 'both',
		interactive = true,
		labelLines = 2,
		minimap = false,
		minimapPosition = 'bottom-right',
		minimapMinWidth = 480,
		nodeTypes,
		node,
		body,
		edgeLabel,
		isValidConnection,
		onconnect,
		onchange,
		onnodeclick,
		onnodedblclick,
		onnodehover,
		onnodecontextmenu,
		labels,
		class: klass = '',
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'class' | 'role' | 'tabindex' | 'onchange' | 'onpointerdown' | 'onkeydown'> & {
		/** Other attributes (`data-testid`, `id`, `style`, `aria-*`, ...) go to the root `.trg` `<div>`. `class` is added to `trg`; `style` is kept alongside the graph's own height and transform variables (which win). `role`, `tabindex` and the pointer/keyboard handlers are internal and cannot be overridden; `aria-label` can. */
		class?: string;
		nodes?: GraphNode[];
		edges?: GraphEdge[];
		/** Selected node ids. */
		selected?: string[];
		selectedEdge?: string;
		/** Ids of collapsed nodes: everything downstream of them is hidden. Use `collapse(id)` / `expand(id)` or bind this. */
		collapsed?: string[];
		/** Edge kinds currently filtered out (the legend toggles these): the intents and your own kinds alike. Edges without a kind count as `neutral`. */
		hiddenEdgeKinds?: EdgeKind[];
		/**
		 * Node categories currently filtered out (`node.category` values; the legend's category rows toggle these). Their nodes, and every edge
		 * that touches one, are not drawn (a selected one is unselected, a selected edge that touches one too); the legend keeps their rows so they can
		 * be shown again. The `primary` node, the centre of the graph, is never hidden by its category. Since 1.86.0.
		 */
		hiddenCategories?: number[];
		height?: number | string;
		/** Default routing for every edge (an edge's own `type` wins): bezier, straight, step, smoothstep, or avoid (steers around nodes; falls back to smoothstep on large graphs). */
		edgeType?: EdgeType;
		/** Which sides the default ports use, and the direction of the layered layout. */
		direction?: 'LR' | 'TB';
		/** Algorithm used by `layout()` and the auto-layout button. `force` and `radial` also run once on mount. Default `layered` keeps your positions on mount. */
		layout?: GraphLayout;
		/**
		 * Key for node and edge kinds and categories. `true` derives it from what is in use: a row per node kind (of nodes without a colour), per
		 * category, in the colour its nodes are drawn in, and per edge kind, labelled and coloured by `edgeKinds`. Or pass labels per kind
		 * (`GraphLegend`). Edge rows are buttons that toggle `hiddenEdgeKinds`, category rows buttons that toggle `hiddenCategories`. Nodes with their
		 * own `color` and no `category` have no row: give them a category to list them. On a graph narrower than 480px the legend folds behind a
		 * "Legend" button in the top-left corner, which opens it, so it does not cover the nodes; Escape (focus goes back to the button) or a press
		 * outside closes it.
		 */
		legend?: boolean | GraphLegend;
		/**
		 * Attributes for the legend's `<div role="group">` (`data-*`, `aria-*`, `id`, `class`, ...), e.g. a `data-testid`. Only used when `legend` is set.
		 * An `id` given here replaces the generated one, and the fold button of a narrow graph points at it (`aria-controls`).
		 */
		legendAttrs?: Omit<HTMLAttributes<HTMLDivElement>, 'children'>;
		/**
		 * Names, and optionally colours, of the node categories (index = `node.category`): `['Table', 'View']`, or
		 * `[{ label: 'Person', color: '#b5475a' }, ...]`. A category without a colour takes its slot of the chart categorical palette. A node's own
		 * `color` still wins on the canvas, and the legend row shows the category's colour unless every node in it has its own (then the first one's).
		 * Missing names read "Category N".
		 */
		categories?: (string | GraphKindStyle)[];
		/**
		 * Label and colour per edge kind, `{ parent_of: { label: 'Parent of', color: '#6250d6' }, owns: { label: 'Owns' } }`. Any string is a kind
		 * (`edge.kind`); the five intents keep their theme colours unless you give them one here. A kind without a colour takes a slot of the chart
		 * categorical palette (`--trc-s1..8`, 8 slots that wrap): the kinds listed here in their order, then the others by name, so the order of the
		 * edges never changes a colour (list your kinds to pin theirs). With `legend`, kinds in use are listed in this order, then in order of appearance.
		 * Colours here, in `categories` and on nodes must pass `safeColor` (from `@ruckc/truss-ui`); any other value is ignored, as if not given.
		 * Since 1.85.0 (edge kinds of your own: `GraphEdge.kind` and `hiddenEdgeKinds` take any string, see `EdgeKind`).
		 */
		edgeKinds?: Record<string, GraphKindStyle>;
		/** Drag from an output port to an input port to create edges. */
		connectable?: boolean;
		/** Allow moving and deleting. */
		editable?: boolean;
		fitOnMount?: boolean;
		/**
		 * Refit (`fit()`) when the app changes what is drawn: `nodes` or `edges` (new arrays: positions it computed again), the `layout` or
		 * `direction`, `hiddenCategories` or `hiddenEdgeKinds` (also the legend's toggles), so no node ends up off-screen. At most one fit per
		 * frame. The graph's own edits (a drag, a keyboard move, a connection, a delete, `update` from a custom node, `layout({ pin })`, room
		 * made for a card that grew) and collapsing leave the view alone, and so does a copy of the graph's edit that the app stores and hands
		 * back (a new array with the same ids, positions and sizes, in the same order). Off by default. Since 1.87.0.
		 */
		autoFit?: boolean;
		/**
		 * What `fit()` and `fitOnMount` fit. `both` (default) fits the whole graph into the box, clear of the legend and the minimap. `width` fits it to
		 * the container's width (never enlarging past 100%) and sizes the box's height to the content at that scale, ignoring `height`, so the page
		 * scrolls rather than the graph. Re-fits when the container is resized. A width fit is worked out without measuring anything (so the server
		 * renders it), and so does not keep clear of the legend or the minimap: it spans the full width, 16px in, below a 48px band for the zoom
		 * controls when `interactive`. A legend (top left) or minimap (`minimapPosition`) shown with it floats over the content.
		 */
		fit?: 'both' | 'width';
		/** Set false for a static, scroll-through graph: no pan, zoom, drag or connect, no controls or minimap, and `touch-action` is left to the browser, so touches and wheels scroll the page. Node clicks (`onnodeclick`), keyboard focus and Enter still work. Pair with `fit="width"` on touch screens. */
		interactive?: boolean;
		/** Lines the default card's label and subtitle wrap onto before an ellipsis (default 2; 1 truncates on one line). The card grows to fit (also for `body`), and the layout and edges follow, unless the node sets its own `height`. A card that would cover the one below it moves it down, and the new position is written to `nodes`; positions without an overlap are never touched. */
		labelLines?: number;
		/** Overview panel showing every node and the current viewport; click or drag it to pan. */
		minimap?: boolean;
		minimapPosition?: 'bottom-right' | 'bottom-left';
		/** The minimap is hidden while the graph is narrower than this many pixels, so it does not cover nodes on phones (default 480). 0 always shows it. */
		minimapMinWidth?: number;
		/**
		 * Custom node components by `node.type`. Each is a snippet receiving `{ node, selected, dragging, update }` and draws the whole node.
		 * The node box is bare (no fill) and its text inherits `--tr-on-surface`: paint a surface with tokens (`--tr-surface-container-low`,
		 * `--tr-outline-variant`), not fixed colours, or dark mode and themes put light text on your light fill.
		 */
		nodeTypes?: Record<string, NodeRenderer>;
		/** Custom component for every node that has no matching `nodeTypes` entry. */
		node?: NodeRenderer;
		/** Content inside the default card, under the title. */
		body?: Snippet<[node: GraphNode]>;
		/** Custom component rendered at the middle of each edge (replaces `edge.label`). */
		edgeLabel?: Snippet<[edge: GraphEdge]>;
		/** Return false to reject a connection. */
		isValidConnection?: (from: { node: string; port: string }, to: { node: string; port: string }) => boolean;
		onconnect?: (edge: GraphEdge) => void;
		onchange?: () => void;
		/** A node was clicked (also Enter on a focused node). Selection has already updated; call `event.preventDefault()` on an Enter press to skip the collapse toggle. Clicks that end a drag, and clicks on ports, expander badges or controls inside custom nodes, do not count. */
		onnodeclick?: (node: GraphNode, event: MouseEvent | KeyboardEvent) => void;
		/** A node was double-clicked. A double-click also fires `onnodeclick` twice first, as the browser does; the graph itself has no double-click action. */
		onnodedblclick?: (node: GraphNode, event: MouseEvent) => void;
		/** The pointer entered a node, or `null` when it left. */
		onnodehover?: (node: GraphNode | null) => void;
		/** Right-click, or ContextMenu / Shift+F10 on a focused node. The native menu is suppressed when this is set (except over inputs and links inside custom nodes). */
		onnodecontextmenu?: (node: GraphNode, event: MouseEvent | KeyboardEvent) => void;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<GraphLabels>;
	} = $props();

	const L = useLabels('Graph', DEFAULTS, () => labels);

	// a static graph never edits, whatever `editable` says
	const edit = $derived(editable && interactive);
	let root: HTMLDivElement;
	let viewport: HTMLDivElement;
	let overlay: HTMLDivElement;
	let tx = $state(0), ty = $state(0), k = $state(1);
	let drag = $state<{ ids: string[]; dx: number; dy: number } | null>(null);
	let link = $state<{ from: string; port: string; x: number; y: number; over?: { node: string; port: string } } | null>(null);
	let panning = $state(false);
	// sensible guesses until the first measurement, so a big graph does not render everything once
	let rw = $state(1000), rh = $state(480);

	// ---- minimap geometry: world bounds = nodes ∪ viewport (so the viewport box is always visible)
	const MW = 184, MH = 124;
	const mm = $derived.by(() => {
		if (!minimap || !interactive || !rw || rw < minimapMinWidth) return null;
		const vx = -tx / k, vy = -ty / k, vw = rw / k, vh = rh / k;
		let x0 = vx, y0 = vy, x1 = vx + vw, y1 = vy + vh;
		for (const n of live) { x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x + W(n)); y1 = Math.max(y1, n.y + H(n)); }
		const pad = 24; x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
		const sc = Math.min(MW / (x1 - x0), MH / (y1 - y0));
		return { x0, y0, sc, w: (x1 - x0) * sc, h: (y1 - y0) * sc, view: { x: (vx - x0) * sc, y: (vy - y0) * sc, w: vw * sc, h: vh * sc } };
	});
	// every drag goes through startDrag; the ones still running are abandoned when the graph unmounts
	const running = new Set<() => void>();
	function begin(e: PointerEvent, o: Required<Pick<DragOptions, 'move' | 'end'>> & DragOptions): boolean {
		const stop = startDrag(e, { ...o, end: (ev, cancelled) => { running.delete(stop!); o.end(ev, cancelled); } });
		if (stop) running.add(stop);
		return !!stop;
	}
	$effect(() => () => { for (const stop of running) stop(); running.clear(); });
	function mmPan(e: PointerEvent) {
		if (!mm) return;
		const svg = e.currentTarget as SVGSVGElement;
		const to = (ev: PointerEvent) => {
			const r = svg.getBoundingClientRect();
			const gx = mm.x0 + (ev.clientX - r.left) / mm.sc, gy = mm.y0 + (ev.clientY - r.top) / mm.sc;
			tx = rw / 2 - gx * k;
			ty = rh / 2 - gy * k;
		};
		if (begin(e, { move: to, end: () => {}, cursor: 'grabbing' })) to(e);
	}

	const W = (n: GraphNode) => n.width ?? NODE_W;
	const H = (n: GraphNode) => n.height ?? autoH(n) ?? NODE_H;
	// ---- default-card height: label and subtitle wrap to `labelLines` lines, so a long title needs a taller card. Estimated from
	// character widths first (SSR-safe, and the layout can use it before anything is rendered), then measured: a wider font, or a
	// `body`, can need more than the estimate. Height the content needs, by node id; only cards that need more than the estimate are in it.
	const grown = new SvelteMap<string, number>();
	/** Draws the default rectangular card: the one shape whose height follows its text. */
	const isCard = (n: GraphNode) => !rendererOf(n) && (!n.shape || n.shape === 'rect');
	function autoH(n: GraphNode): number | undefined {
		if (!isCard(n)) return undefined;
		const h = Math.max(cardHeight(n, labelLines), grown.get(n.id) ?? 0);
		return h === NODE_H ? undefined : h;
	}
	const portsOf = (n: GraphNode): GraphPort[] => n.ports ?? defaultPorts(n, direction);
	// ---- reachability, collapsing, edge-kind filter
	const adjacency = (from: 'from' | 'to') => {
		const m = new Map<string, string[]>();
		for (const e of edges) {
			const a = from === 'from' ? e.from : e.to, b = from === 'from' ? e.to : e.from;
			const l = m.get(a);
			if (l) l.push(b); else m.set(a, [b]);
		}
		return m;
	};
	const childrenOf = $derived(adjacency('from'));
	const parentsOf = $derived(adjacency('to'));
	/** Every node reachable from `id` along `map` (excluding `id` itself). */
	function reach(id: string, map: Map<string, string[]>): Set<string> {
		const seen = new Set<string>([id]), stack = [id];
		while (stack.length) for (const v of map.get(stack.pop()!) ?? []) if (!seen.has(v)) { seen.add(v); stack.push(v); }
		seen.delete(id);
		return seen;
	}
	const hiding = $derived.by(() => {
		const hidden = new Set<string>(), counts = new Map<string, number>();
		for (const c of collapsed) {
			const r = reach(c, childrenOf);
			counts.set(c, r.size);
			for (const d of r) hidden.add(d);
		}
		return { hidden, counts };
	});
	/** The nodes a collapse leaves; the legend lists their categories, shown or not. */
	const unfolded = $derived(hiding.hidden.size ? nodes.filter((n) => !hiding.hidden.has(n.id)) : nodes);
	// one Set of the hidden categories (not an array lookup per node), and no pass at all while none is hidden
	const live = $derived.by(() => {
		if (!hiddenCategories.length) return unfolded;
		const off = new Set(hiddenCategories);
		return unfolded.filter((n) => !hidesNode(n, off));
	});
	const liveEdges = $derived(hiddenEdgeKinds.length ? edges.filter((e) => !hiddenEdgeKinds.includes(e.kind ?? 'neutral')) : edges);
	let hl = $state<Set<string> | null>(null);

	// ---- large graphs: only nodes and edges near the viewport are in the DOM. The window is snapped to a
	// coarse grid so panning does not rebuild anything until it crosses a cell.
	const BIG = 150, CELL = 320;
	const big = $derived(live.length > BIG);
	const minK = $derived(big ? 0.04 : 0.2);
	// the window is only read when `big` (see `visible` and `geo`), so these need no small-graph fallback
	const vx0 = $derived(Math.floor(-tx / k / CELL - 1) * CELL);
	const vy0 = $derived(Math.floor(-ty / k / CELL - 1) * CELL);
	const vx1 = $derived(Math.ceil((rw - tx) / k / CELL + 1) * CELL);
	const vy1 = $derived(Math.ceil((rh - ty) / k / CELL + 1) * CELL);
	/** Zoomed far out on a big graph: nodes are drawn as plain tiles without content or ports. */
	const lod = $derived(big && k < 0.3);

	// cards that grew to fit their text carry that height, so edges, routing and the minimap meet the card
	const sized = (n: GraphNode) => { const h = n.height == null ? autoH(n) : undefined; return h ? { ...n, height: h } : n; };
	const shown = $derived(live.map((n) => sized(drag?.ids.includes(n.id) ? { ...n, x: n.x + drag.dx, y: n.y + drag.dy } : n)));
	const byId = $derived(new Map(shown.map((n) => [n.id, n])));
	const visible = $derived(big ? shown.filter((n) => n.x + W(n) >= vx0 && n.x <= vx1 && n.y + H(n) >= vy0 && n.y <= vy1) : shown);
	const rects = $derived<Rect[]>(shown.map((n) => ({ id: n.id, x: n.x, y: n.y, w: W(n), h: H(n) })));
	// obstacle-aware routing is O(nodes) per edge: large graphs fall back to the cheap, obstacle-blind routers
	const needsObstacles = $derived(!big);
	// strings built in script: interpolating them in markup would add unreachable `?? ''` branches
	const px = (v: number) => `${v}px`;
	const edgeAria = (e: GraphEdge) => L.edge(e.from, e.to);
	const routeType = (t: EdgeType): EdgeType => (big && t === 'avoid' ? 'smoothstep' : t);

	const findPort = (n: GraphNode, id: string | undefined, kind: 'in' | 'out') => {
		const ps = portsOf(n);
		return ps.find((p) => p.kind === kind && (id == null || p.id === id)) ?? ps.find((p) => p.kind === kind);
	};
	const geo = $derived(
		spreadLabels(liveEdges.flatMap((e) => {
			const a = byId.get(e.from), b = byId.get(e.to);
			if (!a || !b) return [];
			if (big && (Math.max(a.x + W(a), b.x + W(b)) < vx0 || Math.min(a.x, b.x) > vx1 || Math.max(a.y + H(a), b.y + H(b)) < vy0 || Math.min(a.y, b.y) > vy1)) return [];
			const pa = findPort(a, e.fromPort, 'out'), pb = findPort(b, e.toPort, 'in');
			if (!pa || !pb) return [];
			const r = routeEdge(routeType(e.type ?? edgeType), portAnchor(a, pa, portsOf(a)), portAnchor(b, pb, portsOf(b)), needsObstacles ? rects : [], labelSize(e, !!edgeLabel));
			return [{ e, d: r.d, m: r.mid }];
		}), (g) => labelSize(g.e, !!edgeLabel), needsObstacles ? rects : [])
	);
	const toGraph = (cx: number, cy: number) => {
		const r = root.getBoundingClientRect();
		return { x: (cx - r.left - tx) / k, y: (cy - r.top - ty) / k };
	};

	const bounds = () => {
		let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
		for (const n of live) { x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x + W(n)); y1 = Math.max(y1, n.y + H(n)); }
		return { x0, y0, x1, y1 };
	};
	/** The space an overlay keeps free around itself in `fit()`. */
	const OVERLAY_GAP = 8;
	/**
	 * The box `fit()` fits into: `padding` in from each side, and clear of the overlays that are shown, the legend (on a narrow graph only
	 * its fold button: the open legend is a popover that a press outside closes) and the minimap. Each sits in a corner, so the nodes go
	 * either beside it or above or below it: of those ways, the one that zooms out the least. Measured on each fit, nothing per node.
	 * The minimap counts only while it is drawn for the current width (`mm`: an element still in the DOM for a width just measured as too
	 * narrow does not), and an overlay that does not overlap the graph (moved out of it by the app's CSS) is ignored.
	 */
	function fitBox(r: DOMRect, padding: number, w: number, h: number) {
		const folded = !!legendToggle?.offsetWidth;
		const overlays = [folded ? legendToggle : legendEl, mm ? minimapEl : undefined];
		const boxes = overlays
			.filter((el) => !!el?.offsetWidth)
			.map((el) => el!.getBoundingClientRect())
			.filter((o) => o.right > r.left && o.left < r.right && o.bottom > r.top && o.top < r.bottom);
		let best = { l: padding, t: padding, r: padding, b: padding, s: -Infinity };
		for (let way = 0; way < 1 << boxes.length; way++) {
			const box = { l: padding, t: padding, r: padding, b: padding };
			boxes.forEach((o, i) => {
				if ((way >> i) & 1) {
					if (o.left + o.right < r.left + r.right) box.l = Math.max(box.l, o.right - r.left + OVERLAY_GAP);
					else box.r = Math.max(box.r, r.right - o.left + OVERLAY_GAP);
				} else if (o.top + o.bottom < r.top + r.bottom) box.t = Math.max(box.t, o.bottom - r.top + OVERLAY_GAP);
				else box.b = Math.max(box.b, r.bottom - o.top + OVERLAY_GAP);
			});
			const s = Math.min(Math.max(1, r.width - box.l - box.r) / w, Math.max(1, r.height - box.t - box.b) / h);
			if (s > best.s) best = { ...box, s };
		}
		return best;
	}
	/**
	 * Zoom and pan so every visible node is in view, clear of the legend and the minimap when they are shown. With `fit="width"` it
	 * applies the width fit instead, which does not avoid them (see `fit`). On a graph too small for the padding and the overlays, the
	 * room to fit into counts as at least 1px each way, so no way round the overlays scores a zero or negative zoom (the zoom is then the
	 * smallest, and the nodes stay centred where the room would be).
	 */
	export function fit(padding = 48) {
		if (!live.length || !root) return;
		if (widthFit) { ({ k, tx, ty } = widthFit); return; }
		const { x0, y0, x1, y1 } = bounds();
		const r = root.getBoundingClientRect();
		const box = fitBox(r, padding, x1 - x0, y1 - y0);
		k = Math.min(1.5, Math.max(minK, box.s));
		tx = box.l + (r.width - box.l - box.r - (x1 - x0) * k) / 2 - x0 * k;
		ty = box.t + (r.height - box.t - box.b - (y1 - y0) * k) / 2 - y0 * k;
	}
	/** One fit on the next frame, however many changes ask for it; not if the graph is gone by then (navigating away). */
	let fitFrame = 0;
	function queueFit() {
		if (fitFrame) return;
		fitFrame = requestAnimationFrame(() => { fitFrame = 0; if (root?.isConnected) fit(); });
	}
	/**
	 * The arrays the graph itself last wrote to `nodes` and `edges` (its edits, its layout, making room for a card that grew), as the props
	 * read them back (a parent's `$state` hands back its own proxy of what was written): `autoFit` leaves those alone.
	 */
	let ownNodes: GraphNode[] | undefined, ownEdges: GraphEdge[] | undefined;
	function setNodes(v: GraphNode[]) { nodes = v; if (autoFit) ownNodes = untrack(() => nodes); }
	function setEdges(v: GraphEdge[]) { edges = v; if (autoFit) ownEdges = untrack(() => edges); }
	/** Same ids, positions and sizes in the same order: a copy (the graph's edit stored by the app and handed back) changes nothing drawn. */
	const sameNodes = (a: GraphNode[], b: GraphNode[] | undefined) =>
		!!b && a.length === b.length && a.every((n, i) => n.id === b[i].id && n.x === b[i].x && n.y === b[i].y && n.width === b[i].width && n.height === b[i].height);
	const sameEdges = (a: GraphEdge[], b: GraphEdge[] | undefined) => !!b && a.length === b.length && a.every((e, i) => e.id === b[i].id && e.from === b[i].from && e.to === b[i].to);
	/** What `autoFit` saw last; unset until it has seen the values it started with (the mount fit, or the app, placed the view for those). */
	let seen: { nodes: GraphNode[]; edges: GraphEdge[]; view: string } | undefined;
	$effect(() => {
		if (!autoFit) { seen = undefined; return; }
		const n = nodes, e = edges, view = `${layoutMode}|${direction}|${hiddenCategories.join()}|${hiddenEdgeKinds.join()}`;
		untrack(() => {
			const was = seen;
			seen = { nodes: n, edges: e, view };
			if (!was) return;
			// a new array from the app: not the one the graph wrote, nor a copy of it or of what was there (one pass each, only on a change)
			const nodesChanged = n !== was.nodes && n !== ownNodes && !sameNodes(n, ownNodes) && !sameNodes(n, was.nodes);
			const edgesChanged = e !== was.edges && e !== ownEdges && !sameEdges(e, ownEdges) && !sameEdges(e, was.edges);
			if (view !== was.view || nodesChanged || edgesChanged) queueFit();
		});
	});
	// `fit="width"`: scale to the container's width and size the box to the content, so the page scrolls instead of the graph
	const WIDTH_PAD = 16;
	// the zoom controls float over the top-right corner (8px in, about 32px tall): an interactive width fit starts the content
	// below them, so the last column never sits under the buttons. A static graph has no controls and needs no band.
	const CONTROLS_BAND = 48;
	let measured = $state(false);
	const widthFit = $derived.by(() => {
		if (fitMode !== 'width' || !live.length || !rw) return null;
		const { x0, y0, x1, y1 } = bounds();
		const top = WIDTH_PAD + (interactive ? CONTROLS_BAND : 0);
		// until the container is measured (server render, first paint) `rw` is a guess: stay at full size, left-aligned
		const s = measured ? Math.min(1, Math.max(minK, (rw - WIDTH_PAD * 2) / (x1 - x0))) : 1;
		return { k: s, tx: measured ? (rw - (x1 - x0) * s) / 2 - x0 * s : WIDTH_PAD - x0, ty: top - y0 * s, h: Math.ceil((y1 - y0) * s + top + WIDTH_PAD) };
	});
	// what is drawn: the width fit straight from the derived value (so server-rendered markup is already right), else the pan and zoom state
	const view = $derived(widthFit ?? { k, tx, ty });
	$effect(() => { if (widthFit) ({ k, tx, ty } = widthFit); });
	/** Pan (keeping the zoom) so the middle of the graph is in the middle of the view. */
	export function center() {
		if (!live.length || !root) return;
		const { x0, y0, x1, y1 } = bounds();
		tx = root.clientWidth / 2 - ((x0 + x1) / 2) * k;
		ty = root.clientHeight / 2 - ((y0 + y1) / 2) * k;
	}
	/** Centre a node in the view and zoom to `scale` (default: at least 1). Returns false if the node is missing or hidden by a collapse. */
	export function zoomTo(id: string, opts: { scale?: number } = {}): boolean {
		const n = byId.get(id);
		if (!n || !root) return false;
		k = Math.min(2.5, Math.max(minK, opts.scale ?? Math.max(k, 1)));
		tx = root.clientWidth / 2 - (n.x + W(n) / 2) * k;
		ty = root.clientHeight / 2 - (n.y + H(n) / 2) * k;
		return true;
	}
	/** Dim everything except the node and its upstream (`up`), downstream (`down`) or both neighbourhoods. */
	export function highlight(id: string, direction: HighlightDirection = 'both') {
		if (!nodes.some((n) => n.id === id)) return;
		const s = new Set<string>([id]);
		if (direction !== 'down') for (const v of reach(id, parentsOf)) s.add(v);
		if (direction !== 'up') for (const v of reach(id, childrenOf)) s.add(v);
		hl = s;
	}
	export function clearHighlight() { hl = null; }
	/** Hide everything downstream of a node. */
	export function collapse(id: string) {
		if (collapsed.includes(id) || !nodes.some((n) => n.id === id)) return;
		collapsed = [...collapsed, id];
		const gone = reach(id, childrenOf);
		if (selected.some((s) => gone.has(s))) selected = selected.filter((s) => !gone.has(s));
	}
	export function expand(id: string) { if (collapsed.includes(id)) collapsed = collapsed.filter((c) => c !== id); }
	/**
	 * Re-run the `layout` algorithm over all nodes, then fit. With `{ pin }` it is incremental: those ids keep their
	 * position, the other nodes are placed near their neighbours, and the viewport is left alone (no fit). Use it
	 * after adding nodes ("expand neighbours"): `g.layout({ pin: existingIds })`.
	 */
	export function layout(opts: GraphLayoutOptions = {}) {
		setNodes(computeLayout(opts));
		settled();
		onchange?.();
		if (!opts.pin?.length) queueFit();
	}
	function computeLayout({ pin, gapX, gapY }: GraphLayoutOptions = {}): GraphNode[] {
		// the layout spaces nodes by their size: hand it the heights drawn (wrapped labels, measured cards), then keep only the positions
		const sizedIn = nodes.map((n) => ({ ...n, height: H(n) }));
		const out = layoutMode === 'force' ? forceLayout(sizedIn, edges, { pin })
			: layoutMode === 'radial' ? radialLayout(sizedIn, edges, { root: selected[0], pin })
			: autoLayout(sizedIn, edges, { direction, pin, gapX, gapY, edgeLabel: !!edgeLabel });
		const orig = new Map(nodes.map((n) => [n.id, n]));
		return out.map((o) => ({ ...orig.get(o.id)!, x: o.x, y: o.y }));
	}
	function zoomAt(factor: number, cx: number, cy: number) {
		if (!interactive) return;
		const nk = Math.min(2.5, Math.max(minK, k * factor));
		tx = cx - (cx - tx) * (nk / k);
		ty = cy - (cy - ty) * (nk / k);
		k = nk;
	}
	const zoomCenter = (f: number) => zoomAt(f, root.clientWidth / 2, root.clientHeight / 2);

	onMount(() => {
		const wheel = (e: WheelEvent) => {
			// let scrollable content inside custom nodes scroll normally
			if ((e.target as HTMLElement).closest('.nowheel, .trg-overlay')) return;
			e.preventDefault();
			const r = root.getBoundingClientRect();
			zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX - r.left, e.clientY - r.top);
		};
		measured = true;
		// before the first paint: cards that need more room than estimated get it, and the layout knows
		const sizes = new ResizeObserver(() => measure());
		contentSizes = sizes;
		for (const el of contents) sizes.observe(el);
		measure(layoutMode === 'layered');
		if (interactive) root.addEventListener('wheel', wheel, { passive: false });
		if (layoutMode !== 'layered' && nodes.length) { setNodes(computeLayout()); settled(); }
		// the width bound below follows a ResizeObserver, a frame late: measure now, so the mount fit sees whether the minimap is drawn
		rw = root.clientWidth; rh = root.clientHeight;
		if (fitOnMount) fit();
		// Popovers a node opens in `fixed` mode would sit inside the transformed canvas, which makes the canvas (not
		// the page) their containing block and scales them. Move them to a layer outside it, then re-place them.
		const lift = () => {
			const found = viewport.querySelectorAll('.tr-popover[data-fixed="true"]');
			for (const el of found) {
				overlay.append(el);
				(el as HTMLElement).showPopover(); // moving a top-layer popover out of the document hides it
			}
			if (found.length) overlay.dispatchEvent(new Event('scroll')); // Popover re-places itself on scroll
		};
		const mo = new MutationObserver(lift);
		mo.observe(viewport, { childList: true, subtree: true });
		lift();
		return () => { root.removeEventListener('wheel', wheel); mo.disconnect(); sizes.disconnect(); cancelAnimationFrame(fitFrame); };
	});

	// ---- measured cards. A card's content is as tall as its text at the card's width, whatever the card's height, so measuring settles
	// at once; a later pass only finds something when a web font arrives or the text, theme or density changes.
	const contents = new Set<HTMLElement>();
	let contentSizes: ResizeObserver | undefined;
	function content(el: HTMLElement) {
		contents.add(el);
		contentSizes?.observe(el);
		return () => { contents.delete(el); contentSizes?.unobserve(el); };
	}
	// Positions are made for some heights: 56px a card when they come from the app (the layouts do not know how a node is drawn), the heights
	// drawn once the graph has laid out or made room. `made` holds the latter with the position they go with; `placed` is where the user
	// dropped a node, which nothing pushes.
	type Spot = { x: number; y: number };
	const made = new Map<string, Spot & { h: number }>(), placed = new Map<string, Spot>();
	const at = (p: Spot | undefined, n: GraphNode) => p?.x === n.x && p.y === n.y;
	/** After the graph itself wrote positions, or found nothing to move. */
	function settled() { for (const n of nodes) made.set(n.id, { x: n.x, y: n.y, h: H(n) }); }
	/** After the user moved nodes. They stay put; a card that grew during the move makes room for itself around them. */
	function dropped(ids: string[]) {
		for (const n of nodes) if (ids.includes(n.id)) {
			placed.set(n.id, { x: n.x, y: n.y });
			made.set(n.id, { x: n.x, y: n.y, h: made.get(n.id)?.h ?? H(n) });
		}
		if (late) makeRoom(); else settled();
	}
	function measure(settle = true) {
		const byNode = new Map(nodes.map((n) => [n.id, n]));
		let more = false;
		for (const el of contents) {
			const n = byNode.get((el.parentElement as HTMLElement).dataset.id!);
			// not laid out (a hidden tab): nothing to learn. A node with its own height keeps it.
			if (!n || !el.offsetHeight) continue;
			const h = n.height == null ? grownHeight(el.offsetHeight, cardHeight(n, labelLines)) : undefined, was = grown.get(n.id);
			if (h === was) continue;
			if (h === undefined) grown.delete(n.id);
			else { grown.set(n.id, h); more ||= h > (was ?? 0); }
		}
		for (const id of grown.keys()) if (!byNode.has(id)) grown.delete(id);
		if (more && settle) makeRoom();
	}
	/** Moves cards that a card above them covers. Not on a big graph, where cards are only measured as they scroll into view. */
	function makeRoom() {
		// not `big`: it reads the nodes, and on the server a derived is computed once, so the markup would keep the old positions
		if (nodes.length - hiding.hidden.size > BIG) return;
		if (drag) { late = true; return; }
		late = false;
		const moved = pushApart(nodes, {
			was: (a, n) => { const m = made.get(a.id); return m && at(m, a) && at(made.get(n.id), n) ? m.h : (a.height ?? NODE_H); },
			now: H,
			keep: (n) => at(placed.get(n.id), n),
			ranks: layoutMode === 'layered' && direction === 'TB'
		});
		if (moved.size) setNodes(nodes.map((n) => (moved.has(n.id) ? { ...n, y: moved.get(n.id)! } : n)));
		settled();
	}
	let late = false;
	// new nodes, and positions the app set again (its own layout)
	$effect(() => {
		if (nodes.some((n) => !at(made.get(n.id), n))) untrack(makeRoom);
	});
	// lifted overlays follow their anchor while the canvas pans and zooms
	$effect(() => {
		void tx; void ty; void k;
		if (overlay?.firstElementChild) overlay.dispatchEvent(new Event('scroll'));
	});

	// ---- background: pan + clear selection
	function bgDown(e: PointerEvent) {
		if ((e.target as HTMLElement).closest('.node, .controls, .edge-hit, .elabel, .minimap, .legend, .lg-toggle, .trg-overlay')) return;
		selected = []; selectedEdge = undefined;
		root.focus({ preventScroll: !interactive || !!widthFit }); // a tall static or width-fitted graph must not jump the page when tapped
		if (!interactive) return; // no pan: the browser scrolls the page
		const tx0 = tx, ty0 = ty;
		panning = begin(e, { move: (_, dx, dy) => { tx = tx0 + dx; ty = ty0 + dy; }, end: () => (panning = false), cursor: 'grabbing' });
	}

	// ---- nodes: select + drag. Controls inside custom nodes opt out of dragging.
	const INTERACTIVE = 'input, textarea, select, button, a, label, [contenteditable="true"], [role="slider"], .nodrag';
	function nodeDown(e: PointerEvent, n: GraphNode) {
		const t = e.target as HTMLElement;
		if (t.closest('.port')) return;
		e.stopPropagation();
		if (!interactive) return; // static: a touch that starts a page scroll must not select; the click does (see nodeClick)
		selectedEdge = undefined;
		if (e.shiftKey || e.ctrlKey || e.metaKey) selected = selected.includes(n.id) ? selected.filter((i) => i !== n.id) : [...selected, n.id];
		else if (!selected.includes(n.id)) selected = [n.id];
		if (!edit || t.closest(INTERACTIVE)) return;
		const ids = [...selected];
		begin(e, {
			cursor: 'grabbing',
			threshold: 3, // a click that barely moves is not a drag, and is not captured
			move: (_, sx, sy) => { drag = { ids, dx: sx / k, dy: sy / k }; },
			end: (_, cancelled) => {
				const d = drag;
				drag = null;
				if (!d || cancelled) { if (late) makeRoom(); return; }
				suppressClick = true; // the click that ends a drag is not a node click
				setTimeout(() => (suppressClick = false));
				setNodes(nodes.map((m) => (d.ids.includes(m.id) ? { ...m, x: Math.round(m.x + d.dx), y: Math.round(m.y + d.dy) } : m)));
				dropped(d.ids);
				onchange?.();
			}
		});
	}
	let suppressClick = false, keyMenuAt = -Infinity;
	// controls inside custom nodes and the node's own badges handle their own clicks
	const ownsEvent = (e: Event) => !!(e.target as HTMLElement).closest(`.port, .expander, ${INTERACTIVE}`);
	function nodeClick(e: MouseEvent, n: GraphNode) {
		if (suppressClick || ownsEvent(e)) return;
		if (!interactive) { selected = [n.id]; selectedEdge = undefined; }
		onnodeclick?.(n, e);
	}
	function nodeDblClick(e: MouseEvent, n: GraphNode) { if (!ownsEvent(e)) onnodedblclick?.(n, e); }
	function nodeMenu(e: MouseEvent, n: GraphNode) {
		if (!onnodecontextmenu || ownsEvent(e)) return;
		e.preventDefault();
		// a keyboard menu press already reported through onKey; browsers then also fire `contextmenu`
		if (performance.now() - keyMenuAt > 300) onnodecontextmenu(n, e);
	}
	function updateNode(id: string, patch: Partial<GraphNode>) {
		setNodes(nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)));
		onchange?.();
	}
	const ctxOf = (n: GraphNode): NodeCtx => ({
		node: n,
		selected: selected.includes(n.id),
		dragging: !!drag?.ids.includes(n.id),
		update: (patch) => updateNode(n.id, patch)
	});
	const rendererOf = (n: GraphNode) => (n.type ? nodeTypes?.[n.type] : undefined) ?? node;
	// before the first render, on the server too: the heights estimated from the text are known here, so the markup does not change on hydration
	untrack(() => { if (layoutMode === 'layered') makeRoom(); });

	// ---- connecting
	const valid = (from: { node: string; port: string }, to: { node: string; port: string }) =>
		from.node !== to.node && (isValidConnection?.(from, to) ?? true);
	function portDown(e: PointerEvent, n: GraphNode, p: GraphPort) {
		if (!connectable || !edit) return;
		e.stopPropagation();
		e.preventDefault();
		const g0 = toGraph(e.clientX, e.clientY);
		const started = begin(e, {
			cursor: 'crosshair',
			move: (ev) => {
				const g = toGraph(ev.clientX, ev.clientY);
				const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>('[data-port-in]');
				const over = el ? { node: el.dataset.portIn!, port: el.dataset.portId! } : undefined;
				link = { from: n.id, port: p.id, x: g.x, y: g.y, over: over && valid({ node: n.id, port: p.id }, over) ? over : undefined };
			},
			end: (_, cancelled) => {
				const to = cancelled ? undefined : link?.over;
				if (to && !edges.some((x) => x.from === n.id && x.to === to.node && (x.fromPort ?? p.id) === p.id && (x.toPort ?? to.port) === to.port)) {
					const edge: GraphEdge = { id: `${n.id}.${p.id}->${to.node}.${to.port}`, from: n.id, to: to.node, fromPort: p.id, toPort: to.port };
					setEdges([...edges, edge]);
					onconnect?.(edge);
					onchange?.();
				}
				link = null;
			}
		});
		if (started) link = { from: n.id, port: p.id, x: g0.x, y: g0.y };
	}
	const linkRoute = $derived.by(() => {
		if (!link) return null;
		const a = byId.get(link.from);
		const pa = a && portsOf(a).find((p) => p.id === link!.port);
		if (!a || !pa) return null;
		const from = portAnchor(a, pa, portsOf(a));
		const to: Anchor = { x: link.x, y: link.y, side: opposite(from.side) };
		const t = edgeType === 'avoid' ? 'smoothstep' : edgeType;
		return routeEdge(t, from, to).d;
	});

	function remove() {
		if (!edit) return;
		if (selectedEdge) setEdges(edges.filter((e) => e.id !== selectedEdge));
		if (selected.length) {
			setEdges(edges.filter((e) => !selected.includes(e.from) && !selected.includes(e.to)));
			setNodes(nodes.filter((n) => !selected.includes(n.id)));
		}
		selected = []; selectedEdge = undefined;
		onchange?.();
	}

	// ---- legend
	const { class: legendCls, id: legendIdAttr, ...legendRest } = $derived(legendAttrs ?? {});
	// Graph-local copy of the chart palette: `--trc-s1..8` when the charts stylesheet is loaded, built-in values otherwise
	const SLOTS = 8;
	const slotVar = (c: number) => `var(--trg-s${((Math.trunc(c) % SLOTS) + SLOTS) % SLOTS + 1})`;
	// kinds and keys are app data (csra's are user-defined): look them up as own properties only, so a kind named `constructor` is just a kind
	const own = <T,>(o: Record<string, T> | undefined, k: string): T | undefined => (o && Object.hasOwn(o, k) ? o[k] : undefined);
	/** `categories[c]` as a style; a plain string is the label. */
	const catStyle = (c: number): GraphKindStyle | undefined => { const v = categories?.[c]; return typeof v === 'string' ? { label: v } : v; };
	// colours are app data and reach the server-rendered stylesheet: one that `safeColor` refuses (`red}body{...`, `url(...)`) counts as no colour
	const catColor = (c: number) => safeColor(catStyle(c)?.color) ?? slotVar(c);
	const nodeColor = (n: GraphNode) => safeColor(n.color);
	/** Drawn in its category's colour: has a category, no colour of its own, and is not the `primary` node, whose accent wins over its category's (#420). */
	const inCatColor = (n: GraphNode) => n.category != null && nodeColor(n) == null && n.kind !== 'primary';
	const colorOf = (n: GraphNode) => nodeColor(n) ?? (inCatColor(n) ? catColor(n.category!) : undefined);
	// ---- edge kinds: the five intents are coloured by the stylesheet (`data-kind`), any other kind by `edgeKinds` or the categorical palette
	const INTENTS: readonly string[] = ['neutral', 'primary', 'success', 'warning', 'danger'];
	const kindOf = (e: GraphEdge) => e.kind ?? 'neutral';
	/** Palette slot per kind of your own: those `edgeKinds` lists, in its order, then the rest by name (the order of the edges does not matter). */
	const edgeSlots = $derived.by(() => {
		const listed = Object.keys(edgeKinds ?? {}).filter((k) => !INTENTS.includes(k));
		const rest = [...new Set(edges.map(kindOf))].filter((k) => !INTENTS.includes(k) && !listed.includes(k)).sort();
		return new Map([...listed, ...rest].map((k, i) => [k, i]));
	});
	/** The colour of an edge kind, or undefined for an intent left to the stylesheet. */
	const kindColor = (k: string) => safeColor(own(edgeKinds, k)?.color) ?? (INTENTS.includes(k) ? undefined : slotVar(edgeSlots.get(k) ?? 0));
	/** The colour of each kind in use, worked out once per kind (not per edge: a large graph has thousands). */
	const kindColors = $derived.by(() => {
		const m = new Map<string, string | undefined>();
		for (const e of edges) { const k = kindOf(e); if (!m.has(k)) m.set(k, kindColor(k)); }
		return m;
	});
	const edgeColor = (k: string) => (kindColors.has(k) ? kindColors.get(k) : kindColor(k));
	/** The coloured kinds in use, numbered: an edge carries its kind's number (`data-kc`) and one rule per kind colours it, so the edges need no per-element style. */
	const kindNo = $derived(new Map([...kindColors].filter(([, c]) => c).map(([k], i) => [k, i])));
	/**
	 * First-paint colour rules per edge, built on the server only: `SsrStyle` renders its rules there alone, and reading `geo` while the rules are built
	 * in the browser (outside any effect) left it to be checked against every edge's dependencies on each later read (a 1000-node graph mounted
	 * several times slower). The kind colours are read once, not per edge.
	 */
	const SERVER = typeof window === 'undefined';
	const edgeRules = () => { const kc = kindColors; return Object.fromEntries(geo.flatMap((g, i) => ssrColor(` .edges > g.edge:nth-of-type(${i + 1})`, kc.get(kindOf(g.e))))); };
	const kindCss = $derived([...kindNo].map(([k, i]) => `[data-sv="${uid}"] .edges > g.edge[data-kc="${i}"]{--c:${kindColors.get(k)}}`).join(''));
	const edgeName = (k: string) => (typeof legend === 'object' ? own(legend.edges, k) : undefined) ?? own(edgeKinds, k)?.label ?? L.kind(k);
	type Row<K> = { key: K; label: string; color?: string };
	/** A `SsrStyle` rule giving `sel` the colour `c`, if there is one. */
	const ssrColor = (sel: string, c: string | undefined): [string, string][] => (c ? [[sel, `--c:${c}`]] : []);
	const legendData = $derived.by(() => {
		if (!legend) return null;
		const derive = legend === true;
		const kinds = (xs: { kind?: string }[]) => [...new Set(xs.map((x) => x.kind ?? 'neutral'))];
		// coloured nodes are not described by their kind
		const nodeRows: Row<string>[] = derive ? kinds(live.filter((n) => colorOf(n) == null)).map((k) => ({ key: k, label: L.kind(k) })) : Object.entries(legend.nodes ?? {}).map(([k, label]) => ({ key: k, label: label! }));
		let edgeKeys = derive ? kinds(edges) : Object.keys(legend.edges ?? {});
		if (derive && edgeKinds) { const listed = Object.keys(edgeKinds).filter((k) => edgeKeys.includes(k)); edgeKeys = [...listed, ...edgeKeys.filter((k) => !listed.includes(k))]; }
		const edgeRows: Row<string>[] = edgeKeys.map((k) => ({ key: k, label: edgeName(k), color: edgeColor(k) }));
		// every category in use, in the colour its nodes show: the category's own, unless all of its nodes carry their own `color`
		const byCat = new Map<number, GraphNode[]>();
		// hidden categories keep their rows (from `unfolded`, not `live`), so they can be shown again
		if (derive || legend.categories !== false) for (const n of unfolded) if (n.category != null) { const l = byCat.get(n.category); if (l) l.push(n); else byCat.set(n.category, [n]); }
		const catRows: Row<number>[] = [...byCat].sort((a, b) => a[0] - b[0]).map(([c, ns]) => ({
			key: c, label: catStyle(c)?.label ?? L.category(c + 1), color: ns.some(inCatColor) ? catColor(c) : (nodeColor(ns[0]) ?? catColor(c))
		}));
		return nodeRows.length || edgeRows.length || catRows.length ? { nodeRows, edgeRows, catRows } : null;
	});
	/** Hidden by its category: the `primary` node (the centre of the graph, e.g. GraphExplorer's focus) never is, so the graph keeps its anchor. */
	function hidesNode(n: GraphNode, off: ReadonlySet<number>) {
		return n.category != null && n.kind !== 'primary' && off.has(n.category);
	}
	const toggleEdgeKind = (kind: string) => (hiddenEdgeKinds = hiddenEdgeKinds.includes(kind) ? hiddenEdgeKinds.filter((x) => x !== kind) : [...hiddenEdgeKinds, kind]);
	function toggleCategory(c: number) {
		if (hiddenCategories.includes(c)) { hiddenCategories = hiddenCategories.filter((x) => x !== c); return; }
		hiddenCategories = [...hiddenCategories, c];
		// a hidden node is no longer selected, nor an edge that touches one, as with a collapse
		const off = new Set([c]);
		const gone = new Set(nodes.filter((n) => hidesNode(n, off)).map((n) => n.id));
		if (selected.some((s) => gone.has(s))) selected = selected.filter((s) => !gone.has(s));
		const sel = selectedEdge === undefined ? undefined : edges.find((e) => e.id === selectedEdge);
		if (sel && (gone.has(sel.from) || gone.has(sel.to))) selectedEdge = undefined;
	}
	/** Whether the legend is open on a narrow graph, where it folds behind its button (a container query). */
	let legendOpen = $state(false);
	let legendToggle = $state<HTMLButtonElement>();
	let legendEl = $state<HTMLElement>();
	let minimapEl = $state<HTMLElement>();
	/** The legend's id: the one given in `legendAttrs`, else a generated one; the fold button's `aria-controls` names it. */
	const legendId = $derived(legendIdAttr ?? `${uid}-legend`);
	/** Closes the open legend; with `refocus`, focus goes back to its button (Escape), not when the click went elsewhere. */
	function closeLegend(refocus: boolean) {
		legendOpen = false;
		if (refocus) legendToggle?.focus();
	}
	/** A press outside the open legend and its button closes it. */
	function outside(e: PointerEvent) {
		const t = e.target as Node;
		if (legendOpen && !legendEl?.contains(t) && !legendToggle?.contains(t)) closeLegend(false);
	}

	// ---- read-only keyboard traversal: arrows hop to the nearest node in that direction
	const DIRS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
	function neighbour(from: GraphNode | undefined, key: string): GraphNode | undefined {
		if (!from) return shown.reduce<GraphNode | undefined>((m, n) => (!m || n.y + n.x * 0.01 < m.y + m.x * 0.01 ? n : m), undefined);
		const [ux, uy] = DIRS[key];
		const fx = from.x + W(from) / 2, fy = from.y + H(from) / 2;
		let best: GraphNode | undefined, bestScore = Infinity;
		for (const n of shown) {
			if (n.id === from.id) continue;
			const vx = n.x + W(n) / 2 - fx, vy = n.y + H(n) / 2 - fy, d = Math.hypot(vx, vy) || 1;
			const cos = (vx * ux + vy * uy) / d;
			if (cos < 0.5) continue; // within 60 degrees of the arrow
			const score = d / cos;
			if (score < bestScore) { best = n; bestScore = score; }
		}
		return best;
	}
	function goTo(n: GraphNode) {
		selected = [n.id]; selectedEdge = undefined;
		if (interactive) panInto(n);
		tick().then(() => root?.querySelector<HTMLElement>(`.node[data-id="${CSS.escape(n.id)}"]`)?.focus());
	}
	function panInto(n: GraphNode) {
		const pad = 32, sx = n.x * k + tx, sy = n.y * k + ty, sw = W(n) * k, sh = H(n) * k;
		if (sx < pad) tx += pad - sx; else if (sx + sw > rw - pad) tx -= sx + sw - (rw - pad);
		if (sy < pad) ty += pad - sy; else if (sy + sh > rh - pad) ty -= sy + sh - (rh - pad);
	}
	function onKey(e: KeyboardEvent) {
		// Escape in the open legend, or on its button, closes it first and returns focus to the button
		if (e.key === 'Escape' && legendOpen && (e.target as HTMLElement).closest('.legend, .lg-toggle')) {
			closeLegend(true);
			e.preventDefault();
			return;
		}
		if ((e.target as HTMLElement).closest('input, textarea, select, [contenteditable="true"], .trg-overlay')) return; // typing inside a node, or a card lifted out of one
		const on = e.target as HTMLElement;
		const focused = on.classList.contains('node') ? byId.get(on.dataset.id!)! : undefined;
		if (focused && onnodecontextmenu && (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey))) {
			keyMenuAt = performance.now();
			onnodecontextmenu(focused, e);
			e.preventDefault();
			return;
		}
		const step = e.shiftKey ? 32 : 8;
		const mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
		if (mv && !edit) {
			const cur = (e.target as HTMLElement).closest<HTMLElement>('.node')?.dataset.id ?? selected[0];
			const next = neighbour(cur ? byId.get(cur) : undefined, e.key);
			if (!next) return;
			goTo(next);
		} else if (e.key === 'Enter' && focused) {
			onnodeclick?.(focused, e);
			if (e.defaultPrevented) return; // the handler took the key: no collapse toggle
			const id = focused.id;
			if (collapsed.includes(id)) expand(id);
			else if (childrenOf.get(id)?.length) collapse(id);
			else return;
		} else if (mv && selected.length && edit) {
			setNodes(nodes.map((n) => (selected.includes(n.id) ? { ...n, x: n.x + mv[0], y: n.y + mv[1] } : n)));
			dropped(selected);
		} else if (e.key === 'Delete' || e.key === 'Backspace') remove();
		else if (interactive && (e.key === '+' || e.key === '=')) zoomCenter(1.2);
		else if (interactive && e.key === '-') zoomCenter(1 / 1.2);
		else if (interactive && e.key === '0') fit();
		else if (e.key === 'Escape') { selected = []; selectedEdge = undefined; }
		else return;
		e.preventDefault();
	}
</script>

<svelte:window onpointerdown={legendOpen ? outside : undefined} />
<GeneratedStyle css={kindCss} />
<SsrStyle
	{uid}
	rules={{
		'': `height:${widthFit ? px(widthFit.h) : typeof height === 'number' ? `${height}px` : height};--tx:${px(view.tx)};--ty:${px(view.ty)};--k:${view.k};--trg-lines:${Math.max(1, labelLines)}`,
		' .viewport': `transform:translate(${view.tx}px, ${view.ty}px) scale(${view.k})`,
		...Object.fromEntries(visible.map((n, i) => [` .viewport > .node:nth-child(${i + 2})`, `left:${px(n.x)};top:${px(n.y)};width:${px(W(n))};height:${px(H(n))}${colorOf(n) ? `;--c:${colorOf(n)}` : ''}`])),
		// first-paint colours of your own edge kinds and of the legend's coloured swatches (the CSSOM values replace them after mount)
		...(SERVER ? edgeRules() : {}),
		...Object.fromEntries((legendData ? [...legendData.catRows, ...legendData.edgeRows] : []).flatMap((r, i) => ssrColor(` .legend > .lg-item:nth-child(${legendData!.nodeRows.length + i + 1}) > span`, r.color)))
	}}
/>
<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div
	{...rest} class={'trg ' + klass} data-sv={uid} bind:this={root} bind:clientWidth={rw} bind:clientHeight={rh} role="application" tabindex="0" data-panning={panning} data-static={!interactive}
	aria-label={rest['aria-label'] ?? (!interactive ? L.graphStatic : editable ? L.graphEditor : L.graph)}
 {@attach cssvars(() => ({ 'height': widthFit ? px(widthFit.h) : typeof height === 'number' ? `${height}px` : height }))}
 {@attach cssvars(() => ({ '--tx': px(view.tx) }))} {@attach cssvars(() => ({ '--ty': px(view.ty) }))} {@attach cssvars(() => ({ '--k': view.k }))} {@attach cssvars(() => ({ '--trg-lines': Math.max(1, labelLines) }))}
	onpointerdown={bgDown} onkeydown={onKey}
>
	<div class="viewport" bind:this={viewport} {@attach cssvars(() => ({ 'transform': `translate(${view.tx}px, ${view.ty}px) scale(${view.k})` }))}>
		<svg class="edges" width="1" height="1">
			<defs>
				<marker id="trg-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
					<path d="M1,1 L9,5 L1,9 z" fill="currentColor" />
				</marker>
			</defs>
			{#each geo as g (g.e.id)}
				<g class="edge" data-kind={kindOf(g.e)} data-kc={kindNo.get(kindOf(g.e))} data-selected={selectedEdge === g.e.id} data-animated={g.e.animated} data-dim={hl ? !(hl.has(g.e.from) && hl.has(g.e.to)) : undefined}>
					<path class="line" d={g.d} marker-end="url(#trg-arrow)" />
					{#if !lod}
					<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
					<path class="edge-hit" d={g.d} role="img" aria-label={edgeAria(g.e)} onclick={(ev) => { ev.stopPropagation(); selected = []; selectedEdge = g.e.id; root.focus(); }} />
					{/if}
					{#if lod}
						<!-- labels are unreadable this far out -->
					{:else if edgeLabel}
						<foreignObject x={g.m.x - 90} y={g.m.y - 16} width="180" height="32" class="elabel">
							<div class="elabel-in">{@render edgeLabel(g.e)}</div>
						</foreignObject>
					{:else if g.e.label}
						<g transform="translate({g.m.x},{g.m.y})">
							<rect class="lbl-bg" x={-(g.e.label.length * 3.4 + 8)} y="-10" width={g.e.label.length * 6.8 + 16} height="20" rx="10" />
							<text class="lbl" text-anchor="middle" dominant-baseline="central">{g.e.label}</text>
						</g>
					{/if}
				</g>
			{/each}
			{#if linkRoute}<path class="line temp" d={linkRoute} />{/if}
		</svg>

		{#each visible as n (n.id)}
			{const render = $derived(rendererOf(n))}
			{const bare = $derived(!!render && n.chrome !== true)}
			{const ports = $derived(lod ? [] : portsOf(n))}
			<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
			<div
				class="node" role="group" tabindex="0" aria-label="{n.label}{n.subtitle ? `, ${n.subtitle}` : ''}"
				data-id={n.id} data-kind={n.kind ?? 'neutral'} data-shape={n.shape && n.shape !== 'rect' ? n.shape : undefined} data-bare={bare} data-selected={selected.includes(n.id)} data-dragging={!!drag?.ids.includes(n.id)}
				data-dim={hl ? !hl.has(n.id) : undefined} data-collapsed={hiding.counts.has(n.id) ? true : undefined}
			 {@attach cssvars(() => ({ 'left': px(n.x) }))} {@attach cssvars(() => ({ 'top': px(n.y) }))} {@attach cssvars(() => ({ 'width': px(W(n)) }))} {@attach cssvars(() => ({ 'height': px(H(n)) }))}
			 {@attach cssvars(() => ({ '--c': colorOf(n) }))}
				onpointerdown={(e) => nodeDown(e, n)} onclick={(e) => nodeClick(e, n)} ondblclick={(e) => nodeDblClick(e, n)} oncontextmenu={(e) => nodeMenu(e, n)}
				onpointerenter={() => onnodehover?.(n)} onpointerleave={() => onnodehover?.(null)}
			>
				{#if lod}
					<!-- tile only -->
				{:else if render}
					<div class={['custom', { fill: bare }]}>{@render render(ctxOf(n))}</div>
				{:else}
					<div class="content" {@attach content}>
						<div class="label">{n.label}</div>
						{#if n.subtitle}<div class="subtitle">{n.subtitle}</div>{/if}
						{#if body}{@render body(n)}{/if}
					</div>
				{/if}

				{#each ports as p (p.id)}
					{const a = $derived(portAnchor(n, p, ports))}
					{#if p.kind === 'in'}
						<span class="port" data-side={p.side} data-port-in={n.id} data-port-id={p.id} data-hot={link?.over?.node === n.id && link.over.port === p.id}
						 {@attach cssvars(() => ({ 'left': `${a.x - n.x}px` }))} {@attach cssvars(() => ({ 'top': `${a.y - n.y}px` }))}></span>
					{:else}
						<span class="port" role="presentation" data-side={p.side} data-connectable={connectable && edit} onpointerdown={(e) => portDown(e, n, p)}
						 {@attach cssvars(() => ({ 'left': `${a.x - n.x}px` }))} {@attach cssvars(() => ({ 'top': `${a.y - n.y}px` }))}></span>
					{/if}
					{#if p.label}<span class="plabel" data-side={p.side} {@attach cssvars(() => ({ 'left': `${a.x - n.x}px` }))} {@attach cssvars(() => ({ 'top': `${a.y - n.y}px` }))}>{p.label}</span>{/if}
				{/each}
				{#if !lod && hiding.counts.has(n.id)}
					{const hidden = $derived(hiding.counts.get(n.id)!)}
					<button type="button" class="expander nodrag" aria-label={L.expand(n.label, hidden)} onclick={(e) => { e.stopPropagation(); expand(n.id); }}>{`+${hidden}`}</button>
				{/if}
			</div>
		{/each}
	</div>

	{#if mm}
		<div class="minimap" bind:this={minimapEl} data-pos={minimapPosition} {@attach cssvars(() => ({ 'width': `${MW}px` }))} {@attach cssvars(() => ({ 'height': `${MH}px` }))}>
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<svg width={mm.w} height={mm.h} role="img" aria-label={L.minimap} onpointerdown={mmPan}>
				{#each big ? [] : geo as g (g.e.id)}
					<!-- `geo` only holds edges whose two ends are both in `byId` -->
					{const a = $derived(byId.get(g.e.from)!)}{const bn = $derived(byId.get(g.e.to)!)}
					<line class="mme" x1={(a.x + W(a) / 2 - mm.x0) * mm.sc} y1={(a.y + H(a) / 2 - mm.y0) * mm.sc} x2={(bn.x + W(bn) / 2 - mm.x0) * mm.sc} y2={(bn.y + H(bn) / 2 - mm.y0) * mm.sc} />
				{/each}
				{#each shown as n (n.id)}
					<rect class="mmn" data-kind={n.kind ?? 'neutral'} {@attach cssvars(() => ({ 'fill': colorOf(n) }))} data-selected={selected.includes(n.id)} x={(n.x - mm.x0) * mm.sc} y={(n.y - mm.y0) * mm.sc} width={Math.max(2, W(n) * mm.sc)} height={Math.max(2, H(n) * mm.sc)} rx="1.5" />
				{/each}
				<rect class="mmv" x={mm.view.x} y={mm.view.y} width={mm.view.w} height={mm.view.h} />
			</svg>
		</div>
	{/if}

	{#if legendData}
		<!-- shown only on a narrow graph (container query), where the legend would cover the nodes: it opens and closes the legend -->
		<button type="button" class="lg-toggle" bind:this={legendToggle} aria-expanded={legendOpen} aria-controls={legendId} onclick={() => (legendOpen = !legendOpen)}>{L.legend}</button>
		<div id={legendId} bind:this={legendEl} class={['legend', legendCls]} data-open={legendOpen} role="group" aria-label={L.legend} {...legendRest}>
			{#each legendData.nodeRows as row (row.key)}
				<span class="lg-item"><span class="lg-node" data-kind={row.key}></span>{row.label}</span>
			{/each}
			{#each legendData.catRows as row (row.key)}
				<button type="button" class="lg-item lg-cat" data-category={row.key} aria-pressed={!hiddenCategories.includes(row.key)} title={L.toggleCategory(row.label)} onclick={() => toggleCategory(row.key)}>
					<span class="lg-node" {@attach cssvars(() => ({ '--c': row.color }))}></span>{row.label}
				</button>
			{/each}
			{#each legendData.edgeRows as row (row.key)}
				<button type="button" class="lg-item lg-edge" data-kind={row.key} aria-pressed={!hiddenEdgeKinds.includes(row.key)} title={L.toggleEdges(row.label)} onclick={() => toggleEdgeKind(row.key)}>
					<span class="lg-line" {@attach cssvars(() => ({ '--c': row.color }))}></span>{row.label}
				</button>
			{/each}
		</div>
	{/if}

	<!-- node-attached overlays (HoverCard, Popover) are lifted here, outside the transformed canvas -->
	<div class="trg-overlay" bind:this={overlay}></div>

	{#if interactive}
	<div class="controls" role="toolbar" aria-label={L.controls}>
		<Button variant="minimal" intent="neutral" size="sm" icon="plus" aria-label={L.zoomIn} onclick={() => zoomCenter(1.2)} />
		<Button variant="minimal" intent="neutral" size="sm" icon="minus" aria-label={L.zoomOut} onclick={() => zoomCenter(1 / 1.2)} />
		<Button variant="minimal" intent="neutral" size="sm" icon="expand" aria-label={L.fitToView} onclick={() => fit()} />
		{#if edit}<Button variant="minimal" intent="neutral" size="sm" icon="refresh" aria-label={L.autoLayout} onclick={() => layout()} />{/if}
	</div>
	{/if}
</div>

<style>
	.trg {
		--grid: 24px;
		position: relative; overflow: hidden; outline: none; cursor: grab; user-select: none; touch-action: none;
		/* the legend folds on a narrow graph: a container query on the graph's own width, not the viewport's (#420) */
		container: trg / inline-size;
		/* height of the folded legend's button, which the open legend sits below */
		--trg-lg-h: 28px;
		background-color: var(--tr-surface);
		background-image: radial-gradient(circle, var(--tr-outline-variant) 1px, transparent 1.4px);
		background-size: calc(var(--grid) * var(--k)) calc(var(--grid) * var(--k));
		background-position: var(--tx) var(--ty);
		border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md);
		--trg-s1: var(--trc-s1, #2a78d6); --trg-s2: var(--trc-s2, #eb6834); --trg-s3: var(--trc-s3, #1baf7a); --trg-s4: var(--trc-s4, #eda100);
		--trg-s5: var(--trc-s5, #e87ba4); --trg-s6: var(--trc-s6, #008300); --trg-s7: var(--trc-s7, #6250d6); --trg-s8: var(--trc-s8, #e34948);
	}
	@media (prefers-color-scheme: dark) {
		:global(:root:not([data-theme='light'])) .trg {
			--trg-s1: var(--trc-s1, #3987e5); --trg-s2: var(--trc-s2, #d95926); --trg-s3: var(--trc-s3, #199e70); --trg-s4: var(--trc-s4, #c98500);
			--trg-s5: var(--trc-s5, #d55181); --trg-s6: var(--trc-s6, #008300); --trg-s7: var(--trc-s7, #9085e9); --trg-s8: var(--trc-s8, #e66767);
		}
	}
	:global(:root[data-theme='dark']) .trg {
		--trg-s1: var(--trc-s1, #3987e5); --trg-s2: var(--trc-s2, #d95926); --trg-s3: var(--trc-s3, #199e70); --trg-s4: var(--trc-s4, #c98500);
		--trg-s5: var(--trc-s5, #d55181); --trg-s6: var(--trc-s6, #008300); --trg-s7: var(--trc-s7, #9085e9); --trg-s8: var(--trc-s8, #e66767);
	}
	@media (pointer: coarse) { .trg { --trg-lg-h: 44px; } }
	.trg-overlay { position: absolute; left: 0; top: 0; width: 0; height: 0; }
	.trg[data-panning='true'] { cursor: grabbing; }
	/* static: touches and wheels belong to the page, which scrolls through the graph */
	.trg[data-static='true'] { touch-action: auto; cursor: default; }
	.trg:focus-visible { box-shadow: var(--tr-focus-ring); border-color: var(--tr-primary); }
	.viewport { position: absolute; left: 0; top: 0; transform-origin: 0 0; }
	.edges { position: absolute; left: 0; top: 0; overflow: visible; pointer-events: none; }

	.edge { --c: var(--tr-outline); color: var(--c); }
	.edge[data-kind='primary'] { --c: var(--tr-primary); }
	.edge[data-kind='success'] { --c: var(--tr-success); }
	.edge[data-kind='warning'] { --c: var(--tr-warning); }
	.edge[data-kind='danger'] { --c: var(--tr-danger); }
	.line { fill: none; stroke: var(--c); stroke-width: 1.75; stroke-linejoin: round; }
	.line.temp { stroke: var(--tr-primary); stroke-dasharray: 5 4; color: var(--tr-primary); }
	.edge[data-animated='true'] .line { stroke-dasharray: 6 5; animation: flow 0.9s linear infinite; }
	@keyframes flow { to { stroke-dashoffset: -11; } }
	@media (prefers-reduced-motion: reduce) { .edge[data-animated='true'] .line { animation: none; } }
	.edge[data-selected='true'] .line { stroke-width: 3; }
	.edge-hit { fill: none; stroke: transparent; stroke-width: 14; pointer-events: stroke; cursor: pointer; }
	.edge:hover .line { stroke-width: 2.75; }
	.lbl-bg { fill: var(--tr-surface-container-highest); stroke: var(--tr-outline-variant); }
	.lbl { fill: var(--tr-on-surface); font-size: 11px; font-weight: 600; pointer-events: none; }
	.elabel { overflow: visible; pointer-events: none; }
	.elabel-in { display: flex; justify-content: center; align-items: center; width: 100%; height: 100%; pointer-events: auto; color: var(--tr-on-surface); font: 600 11px var(--tr-font-sans); }

	.node {
		--c: var(--tr-outline);
		position: absolute; display: flex; align-items: center; box-sizing: border-box; cursor: default;
		background: var(--tr-surface-container-low); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md);
		box-shadow: var(--tr-elevation-1); outline: none;
		transition: box-shadow var(--tr-dur) var(--tr-ease), border-color var(--tr-dur) var(--tr-ease);
	}
	.node::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 4px; border-radius: var(--tr-radius-md) 0 0 var(--tr-radius-md); background: var(--c); }
	.node[data-kind='primary'] { --c: var(--tr-primary); }
	.node[data-kind='success'] { --c: var(--tr-success); }
	.node[data-kind='warning'] { --c: var(--tr-warning); }
	.node[data-kind='danger'] { --c: var(--tr-danger); }
	.node:hover { border-color: var(--tr-outline); }
	.node[data-selected='true'] { border-color: var(--tr-primary); box-shadow: var(--tr-focus-ring), var(--tr-elevation-2); background: color-mix(in srgb, var(--tr-primary-container) 40%, var(--tr-surface-container-low)); }
	.node:focus-visible { box-shadow: var(--tr-focus-ring); }
	.node[data-dragging='true'] { box-shadow: var(--tr-elevation-3); z-index: 2; cursor: grabbing; }
	/* Bare nodes: a custom component draws everything; we only add a selection outline */
	.node[data-bare='true'] { background: none; border: 0; box-shadow: none; border-radius: 0; }
	.node[data-bare='true']::before { display: none; }
	.node[data-bare='true'][data-selected='true'] { background: none; outline: 2px solid var(--tr-primary); outline-offset: 3px; border-radius: var(--tr-radius-sm); box-shadow: none; }
	.node[data-bare='true']:focus-visible { outline: 2px solid var(--tr-primary); outline-offset: 3px; box-shadow: none; }
	.node { transition: box-shadow var(--tr-dur) var(--tr-ease), border-color var(--tr-dur) var(--tr-ease), opacity var(--tr-dur) var(--tr-ease); }
	.node[data-dim='true'] { opacity: 0.22; }
	.edge[data-dim='true'] { opacity: 0.12; }
	/* shapes: circle and diamond centre their text; ports sit on the bounding box, which touches both outlines */
	.node[data-shape] .content { padding: 0 14%; text-align: center; position: relative; z-index: 1; }
	.node[data-shape]::before { display: none; }
	.node[data-shape='circle'] { border-radius: 50%; border: 2px solid var(--c); }
	.node[data-shape='circle'][data-selected='true'] { border-color: var(--tr-primary); }
	.node[data-shape='diamond'] { background: none; border: 0; box-shadow: none; }
	.node[data-shape='diamond']::before, .node[data-shape='diamond']::after { display: block; content: ''; position: absolute; inset: 0; width: auto; border-radius: 0; background: var(--c); clip-path: polygon(50% 0, 100% 50%, 50% 100%, 0 50%); }
	.node[data-shape='diamond']::after { inset: 2px; background: var(--tr-surface-container-low); }
	.node[data-shape='diamond'][data-selected='true']::before, .node[data-shape='diamond']:focus-visible::before { background: var(--tr-primary); }
	.node[data-shape='diamond'][data-selected='true']::after { background: color-mix(in srgb, var(--tr-primary-container) 40%, var(--tr-surface-container-low)); }
	.node[data-shape='diamond'][data-selected='true'], .node[data-shape='diamond']:focus-visible { box-shadow: none; background: none; }
	.expander { position: absolute; right: -10px; top: -10px; z-index: 4; min-width: 22px; height: 22px; padding: 0 6px; box-sizing: border-box; border-radius: var(--tr-radius-pill); border: 1px solid var(--tr-outline); background: var(--tr-surface-container-highest); color: var(--tr-on-surface); font: 600 11px var(--tr-font-sans); cursor: pointer; }
	.expander:hover { border-color: var(--tr-primary); }
	.expander:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }

	.legend { position: absolute; left: 8px; top: 8px; z-index: 4; display: flex; flex-wrap: wrap; gap: 4px 12px; max-width: calc(100% - 200px); padding: 6px 10px; background: var(--tr-surface-container-highest); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); box-shadow: var(--tr-elevation-2); cursor: default; font: 500 var(--tr-text-sm) var(--tr-font-sans); color: var(--tr-on-surface); }
	.lg-item { --c: var(--tr-outline); display: inline-flex; align-items: center; gap: 6px; }
	[data-kind='primary'] { --c: var(--tr-primary); }
	[data-kind='success'] { --c: var(--tr-success); }
	[data-kind='warning'] { --c: var(--tr-warning); }
	[data-kind='danger'] { --c: var(--tr-danger); }
	.lg-node { width: 12px; height: 12px; border-radius: 3px; background: var(--c); }
	.lg-line { width: 18px; height: 0; border-top: 3px solid var(--c); border-radius: 2px; }
	/* 24px tall: rows that wrap onto several lines (a narrow graph, many categories) keep the WCAG 2.5.8 target size */
	.lg-edge, .lg-cat { min-height: 24px; background: none; border: 0; padding: 0; margin: 0; font: inherit; color: inherit; cursor: pointer; border-radius: var(--tr-radius-sm); }
	/* off: the text stays readable (4.5:1, not faded), struck through, and only the swatch fades */
	.lg-edge[aria-pressed='false'], .lg-cat[aria-pressed='false'] { color: var(--tr-on-surface-variant); text-decoration: line-through; }
	.lg-edge[aria-pressed='false'] .lg-line, .lg-cat[aria-pressed='false'] .lg-node { opacity: 0.35; }
	.lg-edge:focus-visible, .lg-cat:focus-visible, .lg-toggle:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	/* shown only on a narrow graph (#420): there the legend would cover the top-left of the canvas, so it folds behind this button and opens below it */
	.lg-toggle { display: none; position: absolute; left: 8px; top: 8px; z-index: 4; height: var(--trg-lg-h); padding: 0 12px; background: var(--tr-surface-container-highest); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-pill); box-shadow: var(--tr-elevation-2); cursor: pointer; font: 500 var(--tr-text-sm) var(--tr-font-sans); color: var(--tr-on-surface); }
	@container trg (max-width: 479.98px) {
		.lg-toggle { display: block; }
		.legend { display: none; top: calc(16px + var(--trg-lg-h)); max-width: calc(100% - 16px); box-sizing: border-box; }
		.legend[data-open='true'] { display: flex; }
	}
	.custom { width: 100%; min-width: 0; }
	.custom.fill { height: 100%; }
	.content { flex: 1; min-width: 0; padding: 0 12px 0 16px; line-height: 1.25; }
	.label, .subtitle { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: var(--trg-lines, 2); line-clamp: var(--trg-lines, 2); overflow: hidden; overflow-wrap: anywhere; }
	.label { font-weight: 600; color: var(--tr-on-surface); }
	.subtitle { font-size: var(--tr-text-sm); color: var(--tr-on-surface-variant); }

	.port { position: absolute; z-index: 3; width: 12px; height: 12px; margin: -6px 0 0 -6px; border-radius: 50%; background: var(--tr-surface-container-highest); border: 2px solid var(--tr-outline); box-sizing: border-box; transition: transform var(--tr-dur-move-fast) var(--tr-ease); }
	.port[data-connectable='true'] { cursor: crosshair; }
	.port[data-connectable='true']:hover, .port[data-hot='true'] { background: var(--tr-primary); border-color: var(--tr-primary); transform: scale(calc(1 + 0.35 * var(--tr-motion-distance))); }
	/* larger invisible hit area for ports */
	.port::after { content: ''; position: absolute; inset: -6px; }
	.plabel { position: absolute; z-index: 3; pointer-events: none; font: 600 10px var(--tr-font-sans); color: var(--tr-on-surface-variant); white-space: nowrap; }
	.plabel[data-side='right'] { transform: translate(-100%, -50%); margin-left: -12px; }
	.plabel[data-side='left'] { transform: translate(0, -50%); margin-left: 12px; }
	.plabel[data-side='top'] { transform: translate(-50%, 0); margin-top: 8px; }
	.plabel[data-side='bottom'] { transform: translate(-50%, -100%); margin-top: -8px; }

	.minimap { position: absolute; bottom: 8px; z-index: 4; display: grid; place-items: center; background: var(--tr-surface-container-highest); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); box-shadow: var(--tr-elevation-2); overflow: hidden; cursor: default; }
	.minimap[data-pos='bottom-right'] { right: 8px; }
	.minimap[data-pos='bottom-left'] { left: 8px; }
	.minimap svg { display: block; cursor: grab; touch-action: none; }
	.mme { stroke: var(--tr-outline); stroke-width: 1; stroke-opacity: 0.6; }
	.mmn { fill: var(--tr-outline); }
	.mmn[data-kind='primary'] { fill: var(--tr-primary); }
	.mmn[data-kind='success'] { fill: var(--tr-success); }
	.mmn[data-kind='warning'] { fill: var(--tr-warning); }
	.mmn[data-kind='danger'] { fill: var(--tr-danger); }
	.mmn[data-selected='true'] { stroke: var(--tr-on-surface); stroke-width: 1.5; }
	.mmv { fill: var(--tr-primary); fill-opacity: 0.12; stroke: var(--tr-primary); stroke-width: 1.5; pointer-events: none; }
	/* the buttons sit at least 24px apart centre to centre (WCAG 2.5.8 spacing): 2px apart, 4px once compact makes them 20px (#292) */
	.controls { position: absolute; right: 8px; top: 8px; display: flex; gap: max(2px, calc(24px - var(--tr-control-h-sm))); padding: 2px; background: var(--tr-surface-container-highest); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-pill); box-shadow: var(--tr-elevation-2); cursor: default; }
</style>
