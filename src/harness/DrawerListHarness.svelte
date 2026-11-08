<script lang="ts">
	import { Drawer } from '#lib';

	/** A docked Drawer in a fixed-height column flex parent, holding a long list (the bottom-sheet shape of an app shell). */
	let {
		open = $bindable(true),
		height = '42%',
		parentHeight = 500,
		items = 60,
		...rest
	}: { open?: boolean; height?: string; parentHeight?: number; items?: number; [k: string]: any } = $props();
</script>

<div data-testid="parent" style="display:flex;flex-direction:column;height:{parentHeight}px;width:400px">
	<div data-testid="main" style="flex:1;min-height:0">Main</div>
	<Drawer bind:open modal={false} position="right" bottomBelow={760} {height} title="Layers" {...rest}>
		<ul data-testid="list" style="margin:0;padding:0;list-style:none">
			{#each Array.from({ length: items }, (_, i) => i) as i (i)}<li style="height:28px">Item {i}</li>{/each}
		</ul>
	</Drawer>
</div>
