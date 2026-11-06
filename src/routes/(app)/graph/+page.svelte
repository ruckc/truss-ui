<script lang="ts">
	import { Graph, autoLayout, type GraphNode, type GraphEdge, type EdgeType, type NodeCtx } from '@ruckc/truss-graph';
	import { Badge, SegmentedControl, Slider, Switch, Tag } from '@ruckc/truss-ui';

	const raw: GraphNode[] = [
		{ id: 'src', label: 'Kafka: orders', subtitle: 'source', kind: 'primary', input: false, x: 0, y: 0 },
		{ id: 'thr', type: 'param', label: 'Threshold', output: true, input: false, width: 190, height: 84, data: { value: 70 }, x: 0, y: 0 },
		{ id: 'parse', label: 'Parse JSON', subtitle: 'transform', x: 0, y: 0 },
		{ id: 'score', label: 'Fraud score', subtitle: 'ML model', kind: 'danger', x: 0, y: 0 },
		{
			id: 'dec', type: 'decision', label: 'score > t?', width: 150, height: 96, x: 0, y: 0,
			ports: [{ id: 'in', side: 'left', kind: 'in' }, { id: 'yes', side: 'right', kind: 'out', label: 'yes' }, { id: 'no', side: 'bottom', kind: 'out', label: 'no' }]
		},
		{ id: 'alert', label: 'Alerts', subtitle: 'sink', kind: 'warning', output: false, x: 0, y: 0 },
		{ id: 'wh', label: 'Warehouse', subtitle: 'sink', kind: 'success', output: false, x: 0, y: 0 }
	];
	const e: GraphEdge[] = [
		{ id: 'e1', from: 'src', to: 'parse', animated: true },
		{ id: 'e2', from: 'parse', to: 'score', label: '12k/s' },
		{ id: 'e3', from: 'score', to: 'dec', fromPort: 'out', toPort: 'in' },
		{ id: 'e4', from: 'thr', to: 'dec', toPort: 'in', kind: 'primary' },
		{ id: 'e5', from: 'dec', to: 'alert', fromPort: 'yes', kind: 'danger', label: 'flag' },
		{ id: 'e6', from: 'dec', to: 'wh', fromPort: 'no', kind: 'success' },
		{ id: 'e7', from: 'parse', to: 'wh', label: 'raw copy' }
	];
	let nodes = $state<GraphNode[]>(autoLayout(raw, e));
	let edges = $state<GraphEdge[]>(e);
	let selected = $state<string[]>([]);
	let selectedEdge = $state<string>();
	let edgeType = $state<EdgeType>('avoid');
	let fancyLabels = $state(true);
	let minimap = $state(true);
	const current = $derived(nodes.find((n) => n.id === selected[0]));
</script>

{#snippet decision(ctx: NodeCtx)}
	<svg class="dia" viewBox="0 0 150 96" aria-hidden="true">
		<polygon points="75,3 147,48 75,93 3,48" data-sel={ctx.selected} />
		<text x="75" y="52" text-anchor="middle">{ctx.node.label}</text>
	</svg>
{/snippet}

{#snippet param(ctx: NodeCtx)}
	<div class="param">
		<div class="ph"><strong>{ctx.node.label}</strong><Tag intent="primary" size="sm">{ctx.node.data?.value ?? 0}%</Tag></div>
		<!-- nodrag: interacting with the slider must not drag the node -->
		<div class="nodrag">
			<Slider ariaLabel="Threshold" min={0} max={100} step={5}
				bind:value={() => ctx.node.data?.value ?? 0, (v) => ctx.update({ data: { ...ctx.node.data, value: v as number } })} />
		</div>
	</div>
{/snippet}

{#snippet edgeLabel(ed: GraphEdge)}
	{#if ed.label}<Badge intent={ed.kind === 'danger' ? 'danger' : ed.kind === 'success' ? 'success' : 'neutral'} dot={false}>{ed.label}</Badge>{/if}
{/snippet}

<div class="pg">
	<header><h1>Graph editor</h1></header>
	<p class="note">Custom node components (diamond decision with <em>yes/no</em> ports, an embedded slider), custom edge labels, and several edge routers. Drag nodes, drag from a right-hand port to a left-hand port to connect, click an edge then Delete, <kbd>0</kbd> fits.</p>
	<div class="bar">
		<span class="lbl">Edge routing</span>
		<SegmentedControl size="sm" label="Edge routing" bind:value={edgeType as string}
			options={[{ value: 'bezier', label: 'Bezier' }, { value: 'straight', label: 'Straight' }, { value: 'step', label: 'Step' }, { value: 'smoothstep', label: 'Smooth step' }, { value: 'avoid', label: 'Avoid nodes' }]} />
		<Switch bind:checked={fancyLabels}>Custom labels</Switch>
		<Switch bind:checked={minimap}>Minimap</Switch>
	</div>
	<div class="layout">
		<Graph bind:nodes bind:edges bind:selected bind:selectedEdge {edgeType} {minimap} nodeTypes={{ decision, param }} edgeLabel={fancyLabels ? edgeLabel : undefined} height={560} />
		<aside>
			<h2>Selection</h2>
			{#if current}
				<p><strong>{current.label}</strong></p>
				<p class="mono">{current.type ?? 'card'} · x {Math.round(current.x)}, y {Math.round(current.y)}</p>
			{:else if selectedEdge}<p class="mono">edge {selectedEdge}</p>
			{:else}<p class="muted">Nothing selected</p>{/if}
			<p class="muted">{nodes.length} nodes · {edges.length} edges</p>
			<p class="muted">Threshold: <strong>{nodes.find((n) => n.id === 'thr')?.data?.value}%</strong></p>
		</aside>
	</div>
</div>

<style>
	.pg { max-width: 1200px; margin: 0 auto; padding: 24px 16px 80px; }
	h1 { font-size: var(--tr-text-xl); }
	h2 { font-size: var(--tr-text-sm); text-transform: uppercase; letter-spacing: 0.06em; color: var(--tr-on-surface-variant); margin: 0 0 8px; }
	.note, .muted { color: var(--tr-on-surface-variant); }
	kbd { padding: 1px 5px; border: 1px solid var(--tr-outline-variant); border-radius: 4px; font: var(--tr-text-sm) var(--tr-font-mono); }
	.bar { display: flex; align-items: center; gap: 14px; margin: 8px 0 12px; flex-wrap: wrap; }
	.lbl { font-size: var(--tr-text-sm); font-weight: 600; color: var(--tr-on-surface-variant); }
	.layout { display: grid; grid-template-columns: 1fr 220px; gap: 16px; align-items: start; }
	aside { padding: 12px; background: var(--tr-surface-container-low); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
	aside p { margin: 4px 0; }
	.mono { font: var(--tr-text-sm) var(--tr-font-mono); }
	@media (max-width: 800px) { .layout { grid-template-columns: 1fr; } }
	.dia { display: block; width: 100%; height: 100%; }
	.dia polygon { fill: var(--tr-warning-container); stroke: var(--tr-warning); stroke-width: 2; }
	.dia polygon[data-sel='true'] { fill: color-mix(in srgb, var(--tr-warning-container) 70%, var(--tr-primary-container)); }
	.dia text { fill: var(--tr-on-warning-container); font: 700 12px var(--tr-font-sans); }
	.param { width: 100%; padding: 10px 12px; box-sizing: border-box; background: var(--tr-surface-container-low); border: 1px solid var(--tr-primary); border-radius: var(--tr-radius-md); box-shadow: var(--tr-elevation-1); }
	.ph { display: flex; justify-content: space-between; align-items: center; margin-bottom: 2px; }
</style>
