<script lang="ts">
	import { cssvars } from '../cssvars.js';
	import type { Snippet } from 'svelte';
	import type { IconName, IconDef, IconText } from './paths.js';
	import { resolveIcon } from './registry.svelte.js';

	let {
		name,
		size = 16,
		strokeWidth,
		spin = false,
		title,
		children
	}: {
		/**
		 * A built-in glyph name, a name added with `registerIcons`, a custom `{ path, viewBox?, strokeWidth? }` definition (inner SVG markup; rendered with `{@html}`,
		 * so sanitising untrusted strings is up to the caller), a text glyph such as an emoji (`{ text: '📜' }`: drawn centred in the icon's box and sized from it,
		 * in `currentColor` for letters; the text is escaped, so user-chosen glyphs are safe) or a snippet that renders your own icon element.
		 */
		name?: IconName | (string & {}) | IconDef | IconText | Snippet;
		/**
		 * Icon size in px: any positive number (16 and 20 are the usual sizes; 12, 14, 18, 24 and 32 work too). Zero,
		 * negative or non-numeric values fall back to 16. Strokes stay a crisp 1.5px at 16px and grow gently with the
		 * size (never below 1.25px or above 2.5px) instead of scaling with the 16-unit viewBox.
		 */
		size?: number;
		/**
		 * Stroke width in viewBox units; overrides `IconDef.strokeWidth` and the default. It scales with `size` relative to
		 * the viewBox width: in a 16-unit viewBox, 1.5 renders 1.5px at size 16 and 3px at size 32. Custom values are not
		 * clamped above; the rendered width has a 0.75px floor (hairlines blur). Unset, the default stroke applies
		 * (1.5px at 16, clamped 1.25-2.5px). Non-positive or non-numeric values are ignored.
		 *
		 * `'match'` gives the same on-screen width as the built-in glyphs at that size (the default rule), whatever the
		 * viewBox. Recommended: 16-unit sets keep the default or a number such as 1.5; 24-unit sets (Lucide, Feather) use
		 * `'match'`, or about 2.25 for a 16px look (2 renders about 1.33px at 16px).
		 */
		strokeWidth?: number | 'match';
		/** Rotates the icon continuously (a loading glyph). Disabled under `prefers-reduced-motion`. */
		spin?: boolean;
		title?: string;
		/** Custom icon markup (e.g. your own `<svg>`); used when `name` is not given. */
		children?: Snippet;
	} = $props();

	const custom = $derived(typeof name === 'function' ? name : name === undefined ? children : undefined);
	const text = $derived(typeof name === 'object' && name !== null && 'text' in name && typeof name.text === 'string' ? name.text : undefined);
	const def = $derived(typeof name === 'string' ? resolveIcon(name) : typeof name === 'object' && text === undefined ? (name as IconDef) : undefined);
	const px = $derived(size > 0 ? size : 16);
	const sizePx = $derived(`${px}px`);
	const widthOf = (vb: string) => Number(vb.trim().split(/[\s,]+/)[2]);
	// a viewBox must be four numbers with a positive width and height; anything else falls back to the 16-unit box rather
	// than reaching the browser, which rejects it with a console error
	const viewBoxOf = (vb: string | undefined) => {
		const n = vb?.trim().split(/[\s,]+/).map(Number);
		return n?.length === 4 && n.every(Number.isFinite) && n[2] > 0 && n[3] > 0 ? vb! : '0 0 16 16';
	};
	// screen px (the strokes are non-scaling): the default is clamped, a custom width scales with size / viewBox width
	const strokeFor = (d: IconDef, vb: string) => {
		const w = [strokeWidth, d.strokeWidth].find((v) => v === 'match' || (typeof v === 'number' && v > 0));
		return w === undefined || w === 'match' ? Math.min(2.5, Math.max(1.25, (px * 1.5) / 16)) : Math.max(0.75, (w * px) / (widthOf(vb) > 0 ? widthOf(vb) : 16));
	};
</script>

{#if custom}
	<span class={['tr-icon tr-icon-custom', { 'tr-spin': spin }]} {@attach cssvars(() => ({ 'width': sizePx }))} {@attach cssvars(() => ({ 'height': sizePx }))} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : 'true'}>{@render custom()}</span>
{:else if text !== undefined}
	<!-- an SVG box like the drawn icons, so the size is right in the server render and the glyph lines up with them; the text is centred on the 16-unit grid -->
	<svg class={['tr-icon tr-icon-text', { 'tr-spin': spin }]} width={px} height={px} viewBox="0 0 16 16" role={title ? 'img' : undefined} aria-hidden={title ? undefined : 'true'} focusable="false">
		{#if title}<title>{title}</title>{/if}
		<text x="8" y="8" text-anchor="middle" dominant-baseline="central" font-size="14" fill="currentColor" stroke="none">{text}</text>
	</svg>
{:else if def}
	{const vb = $derived(viewBoxOf(def.viewBox))}
	<svg
		class={['tr-icon', { 'tr-spin': spin }]}
		width={px}
		height={px}
		viewBox={vb}
		fill="none"
		stroke="currentColor"
		stroke-width={strokeFor(def, vb)}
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
		animation: tr-icon-spin calc(1s * var(--tr-spin-factor)) linear infinite;
	}
	@keyframes tr-icon-spin {
		to {
			transform: rotate(360deg);
		}
	}
	.tr-icon-text {
		-webkit-user-select: none;
		user-select: none;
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
