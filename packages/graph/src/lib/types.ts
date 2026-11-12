import type { Snippet } from 'svelte';

export type NodeKind = 'neutral' | 'primary' | 'success' | 'warning' | 'danger';
export type Side = 'left' | 'right' | 'top' | 'bottom';
export type NodeShape = 'rect' | 'circle' | 'diamond';
export type GraphLayout = 'layered' | 'force' | 'radial';
export type HighlightDirection = 'up' | 'down' | 'both';
/** Legend labels per node kind and edge kind. `legend` on <Graph> may also be `true` to derive them from the kinds in use. */
export type GraphLegend = {
	nodes?: Partial<Record<NodeKind, string>>;
	edges?: Partial<Record<NodeKind, string>>;
	/** Show a row per `category` in use (default true). Names come from the `categories` prop on <Graph>. */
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
	/** Any CSS colour for the node's accent (card stripe, circle outline, diamond, minimap tile). Wins over `category` and `kind`. */
	color?: string;
	/** Index (from 0) into the chart categorical palette (8 slots, wrapping). Wins over `kind`; named by the `categories` prop and listed in the legend. */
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
	kind?: NodeKind;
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
