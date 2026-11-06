<script lang="ts">
	import { icons, type IconName } from './paths.js';

	let { name, size = 16, title }: { name: IconName; size?: 16 | 20; title?: string } = $props();
</script>

<svg
	class="tr-icon"
	width={size}
	height={size}
	viewBox="0 0 16 16"
	fill="none"
	stroke="currentColor"
	stroke-width="1.5"
	stroke-linecap="square"
	stroke-linejoin="miter"
	role={title ? 'img' : undefined}
	aria-hidden={title ? undefined : 'true'}
	focusable="false"
>
	{#if title}<title>{title}</title>{/if}
	{@html icons[name]}
</svg>

<style>
	.tr-icon {
		flex: none;
		display: inline-block;
	}
</style>
