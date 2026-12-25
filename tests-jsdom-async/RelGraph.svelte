<script lang="ts">
	import { Graph, radialLayout, type GraphEdge, type GraphNode } from '../packages/graph/src/lib/index.js';
	let { nodes, edges, center }: { nodes: { id: string; name: string }[]; edges: { id: string; from: string; to: string; label: string }[]; center?: string } = $props();
	const laidOut = $derived.by(() => {
		const ns: GraphNode[] = nodes.map((n) => ({ id: n.id, x: 0, y: 0, label: n.name, subtitle: '🏠 Person who lived in the old mill house', color: '#c33', kind: n.id === center ? 'primary' : 'neutral' }));
		const es: GraphEdge[] = edges.map((e) => ({ id: e.id, from: e.from, to: e.to, label: e.label }));
		return { nodes: radialLayout(ns, es, { root: center }), edges: es };
	});
</script>

<Graph nodes={laidOut.nodes} edges={laidOut.edges} height={380} edgeType="straight" fitOnMount aria-label="rel" data-testid="g" />
