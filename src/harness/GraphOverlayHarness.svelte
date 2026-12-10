<script lang="ts">
	import { Graph, type NodeCtx } from '@ruckc/truss-graph';
	import { HoverCard } from '#lib';

	/** A graph whose custom node hosts a HoverCard (a `fixed` Popover), to check overlays survive the transformed canvas. */
	// closeDelay: unset keeps the HoverCard default
	let { closeDelay }: { closeDelay?: number } = $props();
	let g: { zoomTo: (id: string, o?: { scale?: number }) => boolean; fit: () => void };
	let nodes = $state([
		{ id: 'a', label: 'Alpha', x: 0, y: 0, type: 'card' },
		{ id: 'b', label: 'Bravo', x: 320, y: 120, type: 'card' }
	]);
	export function zoomTo(id: string, o?: { scale?: number }) { return g.zoomTo(id, o); }
	export function fit() { g.fit(); }
</script>

{#snippet card(ctx: NodeCtx)}
	<div style="padding:8px;border:1px solid var(--tr-outline-variant);background:var(--tr-surface-container-low);color:var(--tr-on-surface);width:100%;height:100%;box-sizing:border-box">
		<HoverCard label="Preview" openDelay={20} {closeDelay}>
			{#snippet trigger()}<a href="#x" data-testid={`ov-trigger-${ctx.node.id}`}>{ctx.node.label}</a>{/snippet}
			{#snippet children()}<span data-testid="ov-body" style="display:block;width:140px;height:50px;padding:6px">Preview card</span>{/snippet}
		</HoverCard>
	</div>
{/snippet}

<Graph bind:this={g} bind:nodes edges={[]} nodeTypes={{ card }} height={360} fitOnMount={false} />
