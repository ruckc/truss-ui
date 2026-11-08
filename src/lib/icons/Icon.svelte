<script lang="ts">
	import type { Snippet } from 'svelte';
	import { icons, type IconName, type IconDef } from './paths.js';

	let {
		name,
		size = 16,
		spin = false,
		title,
		children
	}: {
		/**
		 * A built-in glyph name, a custom `{ path, viewBox? }` definition (inner SVG markup; rendered with `{@html}`,
		 * so sanitising untrusted strings is up to the caller) or a snippet that renders your own icon element.
		 */
		name?: IconName | IconDef | Snippet;
		/**
		 * Icon size in px: any positive number (16 and 20 are the usual sizes; 12, 14, 18, 24 and 32 work too). Zero,
		 * negative or non-numeric values fall back to 16. Strokes stay a crisp 1.5px at 16px and grow gently with the
		 * size (never below 1.25px or above 2.5px) instead of scaling with the 16-unit viewBox.
		 */
		size?: number;
		/** Rotates the icon continuously (a loading glyph). Disabled under `prefers-reduced-motion`. */
		spin?: boolean;
		title?: string;
		/** Custom icon markup (e.g. your own `<svg>`); used when `name` is not given. */
		children?: Snippet;
	} = $props();

	const custom = $derived(typeof name === 'function' ? name : name === undefined ? children : undefined);
	const def = $derived(typeof name === 'string' ? { path: icons[name] } : typeof name === 'object' ? name : undefined);
	const px = $derived(size > 0 ? size : 16);
	const sizePx = $derived(`${px}px`);
	const stroke = $derived(Math.min(2.5, Math.max(1.25, (px * 1.5) / 16)));
</script>

{#if custom}
	<span class="tr-icon tr-icon-custom" class:tr-spin={spin} style:width={sizePx} style:height={sizePx} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : 'true'}>{@render custom()}</span>
{:else if def}
	<svg
		class="tr-icon"
		class:tr-spin={spin}
		width={px}
		height={px}
		viewBox={def.viewBox ?? '0 0 16 16'}
		fill="none"
		stroke="currentColor"
		stroke-width={stroke}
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
	/* the viewBox is 16 units: keep the stroke in screen px so it stays crisp at any size */
	.tr-icon :global(*) {
		vector-effect: non-scaling-stroke;
	}
	.tr-spin {
		animation: tr-icon-spin 1s linear infinite;
	}
	@keyframes tr-icon-spin {
		to {
			transform: rotate(360deg);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.tr-spin {
			animation: none;
		}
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
