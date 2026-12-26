import type { Snippet } from 'svelte';

export type NodeKind = 'neutral' | 'primary' | 'success' | 'warning' | 'danger';
/**
 * The kind of an edge: one of the five intents (coloured by the theme's intent tokens, as before), or any string of your own, such as
 * `'parent_of'` or `'owns'`. Give your kinds a label and a colour with the `edgeKinds` prop on <Graph>; a kind without a colour there takes one
 * from the chart categorical palette.
 *
 * Since 1.85.0: `GraphEdge.kind`, `hiddenEdgeKinds` and `GraphLegend.edges` were `NodeKind` (the five intents) before and now take any string;
 * code that switches exhaustively over an edge's kind needs a default branch.
 */
export type EdgeKind = NodeKind | (string & {});
/** A label and a colour, for one edge kind (`edgeKinds` on <Graph>) or one node category (`categories`). */
export type GraphKindStyle = {
	/** The name in the legend (and in the tooltip of an edge kind's show/hide toggle). */
	label?: string;
	/**
	 * A CSS colour, e.g. `#2a78d6` or `var(--my-colour)`. Lines and swatches need at least 3:1 contrast against `--tr-surface`, in light and dark.
	 * It goes into the server-rendered stylesheet, so it must pass `safeColor` (from `@ruckc/truss-ui`): anything else is ignored, as if not given.
	 */
	color?: string;
};
export type Side = 'left' | 'right' | 'top' | 'bottom';
export type NodeShape = 'rect' | 'circle' | 'diamond';
export type GraphLayout = 'layered' | 'force' | 'radial';
export type HighlightDirection = 'up' | 'down' | 'both';
/** Legend labels per node kind and edge kind. `legend` on <Graph> may also be `true` to derive them from the kinds in use. */
export type GraphLegend = {
	nodes?: Partial<Record<NodeKind, string>>;
	/** A row, which shows and hides those edges, per edge kind listed here (any kind, not only the intents); the label wins over the one in `edgeKinds`. */
	edges?: Partial<Record<EdgeKind, string>>;
	/**
	 * Show a row per `category` in use (default true), in the colour its nodes are drawn in. Names and colours come from the `categories` prop on <Graph>.
	 * Each row is a toggle button that hides and shows the category's nodes (`hiddenCategories`).
	 */
	categories?: boolean;
};
/** Options of `layout()` on <Graph>. */
export type GraphLayoutOptions = {
	/** Ids that keep their position; every other node is placed near its neighbours. No fit-to-view afterwards, so the viewport stays put. */
	pin?: string[];
	/** Minimum space between layers for the layered layout (default 90); a layer gap still grows to fit the edge labels crossing it. */
	gapX?: number;
	/** Space between nodes inside a layer for the layered layout (default 28). */
	gapY?: number;
};
export type EdgeType ='bezier' | 'straight' | 'step' | 'smoothstep' | 'avoid';

export type GraphPort = {
	id: string;
	side: Side;
	/** `out` ports start connections, `in` ports receive them. */
	kind: 'in' | 'out';
	label?: string;
};

export type GraphNode = {
	id: string;
	x: number;
	y: number;
	label: string;
	subtitle?: string;
	kind?: NodeKind;
	/**
	 * A CSS colour for the node's accent (card stripe, circle outline, diamond, minimap tile). Wins over `category` and `kind`. It must pass
	 * `safeColor` (from `@ruckc/truss-ui`: hex, names, colour functions, `var()`); anything else is ignored, as if not given.
	 */
	color?: string;
	/**
	 * Index (from 0) of the node's category. `categories[category]` on <Graph> names it and may give it a colour; without one, the category takes
	 * that slot of the chart categorical palette (8 slots, wrapping). Wins over `kind`, except `primary`, whose accent wins (since 1.86.0); listed in
	 * the legend, where the row hides and shows the category (`hiddenCategories` on <Graph>).
	 */
	category?: number;
	/** Outline of the default card (default `rect`). Circle and diamond centre their text, so give them a fitting width and height. */
	shape?: NodeShape;
	/** Picks a renderer from the `nodeTypes` registry on <Graph>. */
	type?: string;
	/** Fixed size in graph units (edge math relies on it). Defaults 180×56. */
	width?: number;
	height?: number;
	/** Shorthand: set false to hide the default input / output port. Ignored when `ports` is set. */
	input?: boolean;
	output?: boolean;
	/** Explicit ports on any side; several per side are spread evenly. */
	ports?: GraphPort[];
	/** Draw the default card around a custom renderer too. By default custom renderers are bare (they draw everything). */
	chrome?: boolean;
	/** Free-form payload for custom node components. */
	data?: Record<string, any>;
};

export type GraphEdge = {
	id: string;
	from: string;
	to: string;
	/** Port ids; default to the first `out` port of `from` and first `in` port of `to`. */
	fromPort?: string;
	toPort?: string;
	label?: string;
	/**
	 * One of the five intents or any string of your own (default `neutral`). `edgeKinds` on <Graph> labels and colours it; `hiddenEdgeKinds` filters by it.
	 * Any string since 1.85.0 (the five intents only before; see `EdgeKind`).
	 */
	kind?: EdgeKind;
	/** Overrides the graph-wide `edgeType` for this edge. */
	type?: EdgeType;
	/** Flowing dashes, e.g. for live data. */
	animated?: boolean;
};

/** What a custom node component receives. */
export type NodeCtx = {
	node: GraphNode;
	selected: boolean;
	dragging: boolean;
	/** Patch this node (e.g. `update({ data: { ...node.data, value: 3 } })`). */
	update: (patch: Partial<GraphNode>) => void;
};

export type NodeRenderer = Snippet<[ctx: NodeCtx]>;

export const NODE_W = 180;
export const NODE_H = 56;
