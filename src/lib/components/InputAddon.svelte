<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon from '../icons/Icon.svelte';
	import type { IconName } from '../icons/paths.js';

	/** Static text or an icon attached to an input inside an <InputGroup>, e.g. `https://`, `$`, `.com`, `USD`. */
	let { icon, children }: { icon?: IconName; children?: Snippet } = $props();
</script>

<span class="addon">
	{#if icon}<Icon name={icon} />{/if}{#if children}{@render children()}{/if}
</span>

<style>
	.addon {
		display: inline-flex; align-items: center; gap: 6px; box-sizing: border-box; height: var(--tr-control-h); padding: 0 10px;
		background: var(--tr-surface-container-high); color: var(--tr-on-surface-variant);
		border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-sm);
		font: 600 var(--tr-text-md) / 1 var(--tr-font-sans); white-space: nowrap; user-select: none;
	}
</style>
