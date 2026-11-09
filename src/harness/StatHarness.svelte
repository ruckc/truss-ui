<script lang="ts">
	import { Stat } from '#lib';

	let {
		theme = 'light',
		density = 'default',
		narrow = false,
		content = 'string',
		...rest
	}: { theme?: 'light' | 'dark'; density?: 'compact' | 'default' | 'comfortable'; narrow?: boolean; content?: 'string' | 'snippet'; [k: string]: any } = $props();
</script>

<div data-theme={theme} data-density={density} style="width: {narrow ? 375 : 400}px; max-width: 100%; padding: 8px; box-sizing: border-box; background: var(--tr-surface); color: var(--tr-on-surface)">
	{#if content === 'snippet'}
		<Stat data-testid="lp" {...rest}>
			{#snippet value()}2,300<sup>+</sup>{/snippet}
			songs built in
		</Stat>
	{:else}
		<Stat data-testid="lp" value="2,300+" label="songs built in" {...rest} />
	{/if}
</div>
