<script lang="ts">
	import { Popover } from '#lib';

	/** A popover whose anchor is pinned to a chosen part of the viewport, to exercise every flip and clamp. */
	let {
		fixed = true,
		placement = undefined,
		align = 'start',
		x = 'center',
		y = 'middle',
		width = 200,
		height = 120,
		owner = undefined,
		popWidth = undefined,
		popMaxWidth = undefined
	}: { popWidth?: number | 'content'; popMaxWidth?: number | string; owner?: string; fixed?: boolean; placement?: 'top' | 'bottom' | 'left' | 'right'; align?: 'start' | 'end'; x?: 'left' | 'center' | 'right'; y?: 'top' | 'middle' | 'bottom'; width?: number; height?: number } = $props();

	let open = $state(false);
	let anchor = $state<HTMLElement>();
	const style = $derived(
		`position:fixed;${x === 'left' ? 'left:6px' : x === 'right' ? 'right:6px' : 'left:calc(50% - 40px)'};${y === 'top' ? 'top:6px' : y === 'bottom' ? 'bottom:6px' : 'top:calc(50% - 15px)'};`
	);
</script>

<div {style} class={fixed ? '' : 'tr-anchor'} bind:this={anchor}>
	<button type="button" data-testid="pop-trigger" style="width:80px;height:30px" onclick={() => (open = !open)}>Toggle</button>
	{#if !fixed}<span data-testid="pop-state">{open}</span>{/if}
	<Popover bind:open {fixed} {anchor} {placement} {align} {owner} width={popWidth} maxWidth={popMaxWidth}>
		<div data-testid="pop-body" style="width:{width}px;height:{height}px;padding:8px">Popover body</div>
	</Popover>
</div>
<span data-testid="pop-open">{open}</span>
