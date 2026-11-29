<script lang="ts">
	import { ResponsivePanel } from '#lib';
	import type { ComponentProps } from 'svelte';
	import { fn } from './kit';

	/** #304: a full-bleed app row (panel + map); the map stays interactive behind the sheet. */
	let {
		snap = $bindable(0),
		sheet = $bindable(false),
		height = $bindable(0),
		inset = $bindable(0),
		...rest
	}: Omit<ComponentProps<typeof ResponsivePanel>, 'children'> = $props();
	const behind = fn('behind');
</script>

{#snippet map()}<div data-testid="map" style="flex:1;min-width:0;background:#cde;color:#123"><button type="button" data-testid="behind" onclick={() => behind()}>Map control</button></div>{/snippet}
<div data-testid="app" style="position:relative;display:flex;height:600px">
	{#if rest.side === 'right'}{@render map()}{/if}
	<ResponsivePanel bind:snap bind:sheet bind:height bind:inset {...rest}>
		<p>Layers</p>
		<button type="button" data-testid="inside">Inside</button>
		<ul style="margin:0;padding:0;list-style:none">{#each Array.from({ length: 30 }, (_, i) => i) as i (i)}<li style="height:28px">Layer {i}</li>{/each}</ul>
	</ResponsivePanel>
	{#if rest.side !== 'right'}{@render map()}{/if}
</div>
