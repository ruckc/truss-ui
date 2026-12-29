<script lang="ts">
	import { ResponsivePanel } from '#lib';
	import type { ComponentProps } from 'svelte';
	import { fn } from './kit';

	/**
	 * #304: a full-bleed app row (panel + map); the map stays interactive behind the sheet.
	 * #437: `appDir` and `appWidth` set the row's direction and width (for the resize separator); `pair` docks a second, right-hand panel ("Layers",
	 * its own `persist2` key and bindable `width2`) after the map, the first one then being a left "Tools" panel.
	 */
	let {
		snap = $bindable(0),
		sheet = $bindable(false),
		height = $bindable(0),
		inset = $bindable(0),
		width = $bindable(),
		width2 = $bindable('300px'),
		appDir,
		appWidth,
		pair = false,
		persist2,
		...rest
	}: Omit<ComponentProps<typeof ResponsivePanel>, 'children'> & { appDir?: 'ltr' | 'rtl'; appWidth?: number; pair?: boolean; persist2?: string; width2?: string | number } = $props();
	const behind = fn('behind');
</script>

{#snippet map()}<div data-testid="map" style="flex:1;min-width:0;background:#cde;color:#123"><button type="button" data-testid="behind" onclick={() => behind()}>Map control</button></div>{/snippet}
<div data-testid="app" dir={appDir} style="position:relative;display:flex;height:600px{appWidth ? `;width:${appWidth}px` : ''}">
	{#if pair}
		<ResponsivePanel bind:width {...rest} side="left" label="Tools" handleLabel="Resize tools"><p>Tools</p></ResponsivePanel>
		{@render map()}
		<ResponsivePanel bind:width={width2} resizable={rest.resizable} persist={persist2} side="right" label="Layers" handleLabel="Resize layers"><p>Layers</p></ResponsivePanel>
	{:else}
		{#if rest.side === 'right'}{@render map()}{/if}
		<ResponsivePanel bind:snap bind:sheet bind:height bind:inset bind:width {...rest}>
			<p>Layers</p>
			<button type="button" data-testid="inside">Inside</button>
			<ul style="margin:0;padding:0;list-style:none">{#each Array.from({ length: 30 }, (_, i) => i) as i (i)}<li style="height:28px">Layer {i}</li>{/each}</ul>
		</ResponsivePanel>
		{#if rest.side !== 'right'}{@render map()}{/if}
	{/if}
</div>
