<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon from '../icons/Icon.svelte';
	import type { IconSource } from '../types.js';

	let {
		title,
		subtitle,
		icon,
		collapsible = false,
		open = $bindable(true),
		actions,
		children
	}: {
		title: string;
		subtitle?: string;
		icon?: IconSource;
		collapsible?: boolean;
		open?: boolean;
		/** Right-aligned header controls. */
		actions?: Snippet;
		children: Snippet;
	} = $props();
	const id = $props.id();
</script>

<section class="pnl" aria-labelledby="{id}-t">
	<header>
		{#if collapsible}
			<button type="button" class="tog" aria-expanded={open} aria-controls="{id}-b" onclick={() => (open = !open)}>
				<Icon name="chevron-right" />
				<span class="tx"><span class="t" id="{id}-t">{title}</span>{#if subtitle}<span class="s">{subtitle}</span>{/if}</span>
			</button>
		{:else}
			{#if icon}<Icon name={icon} size={20} />{/if}
			<span class="tx"><span class="t" id="{id}-t">{title}</span>{#if subtitle}<span class="s">{subtitle}</span>{/if}</span>
		{/if}
		{#if actions}<div class="act">{@render actions()}</div>{/if}
	</header>
	{#if open}<div class="body" id="{id}-b">{@render children()}</div>{/if}
</section>

<style>
	.pnl { background: var(--tr-card-bg, var(--tr-surface-container-low)); border: 1px solid var(--tr-card-border-color, var(--tr-outline-variant)); border-radius: var(--tr-radius-card, var(--tr-radius-md)); box-shadow: var(--tr-elevation-1); overflow: hidden; flex-shrink: 0; }
	header { display: flex; align-items: center; gap: 8px; min-height: calc(var(--tr-control-h) + 8px); padding: 0 8px 0 12px; background: var(--tr-card-header-bg, var(--tr-surface-container)); }
	.pnl:has(.body) header { border-bottom: 1px solid var(--tr-outline-variant); }
	.tog { display: flex; align-items: center; gap: 8px; flex: 1; min-height: calc(var(--tr-control-h) + 8px); margin-left: -4px; padding: 0 4px; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
	.tog:focus-visible { outline: none; box-shadow: inset 0 0 0 2px var(--tr-primary); }
	.tog :global(svg) { transition: transform var(--tr-dur-move) var(--tr-ease); }
	.tog[aria-expanded='true'] :global(svg) { transform: rotate(90deg); }
	.tx { display: flex; flex-direction: column; flex: 1; line-height: 1.25; }
	.t { font-weight: 700; }
	.s { font-size: var(--tr-text-sm); color: var(--tr-on-surface-variant); }
	.act { display: flex; gap: 4px; margin-left: auto; }
	.body { padding: 16px; }
</style>
