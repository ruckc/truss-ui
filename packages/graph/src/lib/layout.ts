import { NODE_H, NODE_W, type GraphEdge, type GraphNode } from './types.js';

/**
 * Layered (Sugiyama-lite) auto layout: longest-path layering, one barycenter sweep to
 * reduce crossings, columns centred vertically. Cycle-safe. Returns new node objects.
 */
export function autoLayout(
	nodes: GraphNode[],
	edges: GraphEdge[],
	opts: { gapX?: number; gapY?: number; direction?: 'LR' | 'TB' } = {}
): GraphNode[] {
	const { gapX = 90, gapY = 28, direction = 'LR' } = opts;
	const ids = new Set(nodes.map((n) => n.id));
	const preds = new Map<string, string[]>(nodes.map((n) => [n.id, []]));
	for (const e of edges) if (ids.has(e.from) && ids.has(e.to) && e.from !== e.to) preds.get(e.to)!.push(e.from);

	const layer = new Map<string, number>();
	const visiting = new Set<string>();
	const depth = (id: string): number => {
		if (layer.has(id)) return layer.get(id)!;
		if (visiting.has(id)) return 0; // break cycles
		visiting.add(id);
		const d = preds.get(id)!.reduce((m, p) => Math.max(m, depth(p) + 1), 0);
		visiting.delete(id);
		layer.set(id, d);
		return d;
	};
	nodes.forEach((n) => depth(n.id));

	const cols: GraphNode[][] = [];
	for (const n of nodes) (cols[layer.get(n.id)!] ??= []).push(n);

	const order = new Map<string, number>();
	cols.forEach((col, ci) => {
		if (ci > 0) {
			const bary = (n: GraphNode) => {
				const ps = preds.get(n.id)!.map((p) => order.get(p)).filter((v): v is number => v != null);
				return ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : Infinity;
			};
			col.sort((a, b) => bary(a) - bary(b));
		}
		col.forEach((n, i) => order.set(n.id, i));
	});

	const w = (n: GraphNode) => n.width ?? NODE_W;
	const h = (n: GraphNode) => n.height ?? NODE_H;
	const pos = new Map<string, { x: number; y: number }>();
	const span = (col: GraphNode[]) => col.reduce((a, n) => a + (direction === 'LR' ? h(n) : w(n)) + gapY, -gapY);
	const tallest = Math.max(0, ...cols.filter(Boolean).map(span));
	let offset = 0;
	cols.forEach((col) => {
		if (!col) return;
		const colSize = col.reduce((m, n) => Math.max(m, direction === 'LR' ? w(n) : h(n)), 0);
		let cursor = (tallest - span(col)) / 2;
		for (const n of col) {
			pos.set(n.id, direction === 'LR' ? { x: offset, y: cursor } : { x: cursor, y: offset });
			cursor += (direction === 'LR' ? h(n) : w(n)) + gapY;
		}
		offset += colSize + gapX;
	});
	return nodes.map((n) => ({ ...n, ...pos.get(n.id)! }));
}
