<script lang="ts">
	import type { Snippet } from 'svelte';
	import { icons, type IconName, type IconDef } from './paths.js';

	let {
		name,
		size = 16,
		title,
		children
	}: {
		/**
		 * A built-in glyph name, a custom `{ path, viewBox? }` definition (inner SVG markup; rendered with `{@html}`,
		 * so sanitising untrusted strings is up to the caller) or a snippet that renders your own icon element.
		 */
		name?: IconName | IconDef | Snippet;
		size?: 16 | 20;
		title?: string;
		/** Custom icon markup (e.g. your own `<svg>`); used when `name` is not given. */
		children?: Snippet;
	} = $props();

	const custom = $derived(typeof name === 'function' ? name : name === undefined ? children : undefined);
	const def = $derived(typeof name === 'string' ? { path: icons[name] } : typeof name === 'object' ? name : undefined);
	const sizePx = $derived(`${size}px`);
</script>

{#if custom}
	<span class="tr-icon tr-icon-custom" style:width={sizePx} style:height={sizePx} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : 'true'}>{@render custom()}</span>
{:else if def}
	<svg
		class="tr-icon"
		width={size}
		height={size}
		viewBox={def.viewBox ?? '0 0 16 16'}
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
		{@html def.path}
	</svg>
{/if}

<style>
	.tr-icon {
		flex: none;
		display: inline-block;
	}
	.tr-icon-custom {
		display: inline-flex;
		align-items: center;
		justify-content: center;
	}
	.tr-icon-custom :global(svg),
	.tr-icon-custom :global(img) {
		width: 100%;
		height: 100%;
	}
</style>
