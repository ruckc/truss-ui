<script lang="ts">
	import { tick } from 'svelte';
	import { Graph, autoLayout, type GraphNode, type GraphEdge, type EdgeType, type NodeCtx } from '@ruckc/truss-graph';
	import { Badge, Button, SegmentedControl, Slider, Switch, Tag } from '@ruckc/truss-ui';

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

	// ---- explorer: a read-only lineage graph
	const shapes = ['rect', 'circle', 'diamond'] as const;
	const kinds = ['primary', 'success', 'warning', 'danger', 'neutral'] as const;
	const lineage = Array.from({ length: 40 }, (_, i) => i);
	let exNodes = $state<GraphNode[]>(lineage.map((i) => ({
		id: `t${i}`, label: i === 0 ? 'orders' : `table_${i}`, x: 0, y: 0, category: i % 4,
		shape: shapes[i % 3], ...(i % 3 ? { width: 96, height: 96 } : {})
	})));
	let exEdges = $state<GraphEdge[]>([
		...lineage.slice(1).map((i): GraphEdge => ({ id: `l${i}`, from: `t${Math.floor((i - 1) / 2)}`, to: `t${i}`, kind: kinds[i % 3] })),
		...lineage.filter((i) => i > 8 && i % 7 === 0).map((i): GraphEdge => ({ id: `x${i}`, from: `t${i - 5}`, to: `t${i}`, kind: 'danger' }))
	]);
	let exLayout = $state<'layered' | 'force' | 'radial'>('radial');
	let exSelected = $state<string[]>([]);
	let exCollapsed = $state<string[]>([]);
	let exHidden = $state<string[]>([]);
	let explorer = $state<ReturnType<typeof Graph>>();
	const categories = ['Table', 'View', 'Job', 'Dashboard'];
	let hovered = $state<string | null>(null);
	let menuFor = $state<string>();
	let grown = 0;
	// "expand neighbours": add two nodes next to the one that was double-clicked, then place only the new ones
	async function expandNeighbours(n: GraphNode) {
		const pin = exNodes.map((x) => x.id);
		const fresh = [0, 1].map((i): GraphNode => ({ id: `g${++grown}`, label: `${n.label}_${i ? 'out' : 'in'}`, x: n.x, y: n.y, category: (n.category ?? 0) + 1 }));
		exNodes = [...exNodes, ...fresh];
		exEdges = [...exEdges, ...fresh.map((f): GraphEdge => ({ id: `${n.id}>${f.id}`, from: n.id, to: f.id }))];
		await tick();
		explorer?.layout({ pin });
	}
	const exCurrent = $derived(exSelected[0]);

	// ---- relationships: edge kinds of your own (#409), labelled and coloured by `edgeKinds`, and categories with their own colours
	const people = [{ label: 'Person', color: '#b5475a' }, { label: 'Place' }, { label: 'Business' }];
	const relKinds = { parent_of: { label: 'Parent of' }, married_to: { label: 'Married to', color: 'var(--tr-danger)' }, lived_in: { label: 'Lived in' }, owned: { label: 'Owned' } };
	const relRaw: GraphNode[] = [
		{ id: 'ann', label: 'Ann Whitfield', subtitle: '1851–1923', category: 0, x: 0, y: 0 },
		{ id: 'tom', label: 'Thomas Whitfield', subtitle: '1848–1910', category: 0, x: 0, y: 0 },
		{ id: 'mary', label: 'Mary Whitfield', subtitle: '1875–1950', category: 0, x: 0, y: 0 },
		{ id: 'mill', label: 'Lower Mill', subtitle: 'Dunsford', category: 1, x: 0, y: 0 },
		{ id: 'shop', label: 'Whitfield & Sons', subtitle: 'drapers', category: 2, x: 0, y: 0 }
	];
	const relEdges: GraphEdge[] = [
		{ id: 'r1', from: 'ann', to: 'tom', kind: 'married_to' },
		{ id: 'r2', from: 'ann', to: 'mary', kind: 'parent_of' },
		{ id: 'r3', from: 'tom', to: 'mary', kind: 'parent_of' },
		{ id: 'r4', from: 'ann', to: 'mill', kind: 'lived_in' },
		{ id: 'r5', from: 'tom', to: 'shop', kind: 'owned' },
		{ id: 'r6', from: 'mary', to: 'shop', kind: 'worked_at' }
	];
	const relNodes = autoLayout(relRaw, relEdges, { labelLines: 2 });
	let relHidden = $state<string[]>([]);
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

	<header class="ex"><h2 class="big">Explorer</h2></header>
	<p class="note">Read-only: nothing can be moved or deleted. Focus a node and use the arrow keys to hop between neighbours, <kbd>Enter</kbd> collapses or expands it (and reports a click). Nodes are coloured by category; the legend names them and its edge entries filter edges by kind. Double-click a node to add neighbours without moving the rest, or right-click (<kbd>Shift</kbd>+<kbd>F10</kbd> from the keyboard) for a menu callback.</p>
	<div class="bar">
		<span class="lbl">Layout</span>
		{#key exLayout}
			<SegmentedControl size="sm" label="Layout" bind:value={exLayout as string}
				options={[{ value: 'layered', label: 'Layered' }, { value: 'force', label: 'Force' }, { value: 'radial', label: 'Radial' }]} />
		{/key}
		<Button size="sm" variant="outlined" intent="neutral" disabled={!exCurrent} onclick={() => exCurrent && explorer?.zoomTo(exCurrent)}>Zoom to selected</Button>
		<Button size="sm" variant="outlined" intent="neutral" disabled={!exCurrent} onclick={() => exCurrent && explorer?.highlight(exCurrent, 'up')}>Upstream</Button>
		<Button size="sm" variant="outlined" intent="neutral" disabled={!exCurrent} onclick={() => exCurrent && explorer?.highlight(exCurrent, 'down')}>Downstream</Button>
		<Button size="sm" variant="minimal" intent="neutral" onclick={() => explorer?.clearHighlight()}>Clear</Button>
		<Button size="sm" variant="minimal" intent="neutral" onclick={() => explorer?.center()}>Center</Button>
	</div>
	{#key exLayout}
		<Graph bind:this={explorer} bind:nodes={exNodes} bind:edges={exEdges} bind:selected={exSelected} bind:collapsed={exCollapsed} bind:hiddenEdgeKinds={exHidden}
			editable={false} layout={exLayout} legend {categories} minimap height={520}
			onnodehover={(n) => (hovered = n?.label ?? null)} onnodedblclick={(n) => expandNeighbours(n)} onnodecontextmenu={(n) => (menuFor = n.label)} />
	{/key}
	<p class="muted">Hovering: {hovered ?? 'nothing'} · Last context menu: {menuFor ?? 'none'}</p>

	<header class="ex"><h2 class="big">Relationship kinds</h2></header>
	<p class="note">Edge kinds can be any string: <code>edgeKinds</code> names and colours them, and a kind it does not list (<em>worked_at</em> here) takes the next colour of the categorical palette. The legend lists the kinds in use; each entry shows or hides its edges through <code>hiddenEdgeKinds</code>. Categories can carry their own colour (<em>Person</em>), and the legend shows each category in the colour its nodes are drawn in.</p>
	<Graph nodes={relNodes} edges={relEdges} bind:hiddenEdgeKinds={relHidden} edgeKinds={relKinds} categories={people} legend editable={false} height={360} />
	<p class="muted">Hidden kinds: {relHidden.length ? relHidden.join(', ') : 'none'}</p>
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
	.ex { margin-top: 32px; }
	.big { font-size: var(--tr-text-lg); text-transform: none; letter-spacing: 0; color: var(--tr-on-surface); }
	.mono { font: var(--tr-text-sm) var(--tr-font-mono); }
	@media (max-width: 800px) { .layout { grid-template-columns: 1fr; } }
	.dia { display: block; width: 100%; height: 100%; }
	.dia polygon { fill: var(--tr-warning-container); stroke: var(--tr-warning); stroke-width: 2; }
	.dia polygon[data-sel='true'] { fill: color-mix(in srgb, var(--tr-warning-container) 70%, var(--tr-primary-container)); }
	.dia text { fill: var(--tr-on-warning-container); font: 700 12px var(--tr-font-sans); }
	.param { width: 100%; padding: 10px 12px; box-sizing: border-box; background: var(--tr-surface-container-low); border: 1px solid var(--tr-primary); border-radius: var(--tr-radius-md); box-shadow: var(--tr-elevation-1); }
	.ph { display: flex; justify-content: space-between; align-items: center; margin-bottom: 2px; }
</style>
