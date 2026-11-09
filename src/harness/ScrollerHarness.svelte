<script lang="ts">
	import { Scroller } from '#lib';

	let {
		theme = 'light',
		density = 'default',
		narrow = false,
		count = 5,
		wrapped = false,
		empty = false,
		...rest
	}: { empty?: boolean; theme?: 'light' | 'dark'; density?: 'compact' | 'default' | 'comfortable'; narrow?: boolean; count?: number; wrapped?: boolean; [k: string]: any } = $props();

	const shot = (n: number) =>
		`data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="260" height="460" viewBox="0 0 260 460"><rect width="260" height="460" fill="hsl(${n * 60} 55% 45%)"/></svg>`)}`;
	const items = $derived(Array.from({ length: count }, (_, i) => i + 1));
</script>

<div data-theme={theme} data-density={density} style="width: {narrow ? 375 : 700}px; max-width: 100%; padding: 8px; box-sizing: border-box; background: var(--tr-surface); color: var(--tr-on-surface)">
	{#if empty}
		<Scroller label="Screenshots" data-testid="lp" {...rest} />
	{:else}
	<Scroller label="Screenshots" data-testid="lp" {...rest}>
		{#each items as n (n)}
			{#if wrapped}<figure data-shot style="margin: 0"><img src={shot(n)} alt="Screen {n}" /></figure>{:else}<img data-shot src={shot(n)} alt="Screen {n}" />{/if}
		{/each}
	</Scroller>
	{/if}
</div>
