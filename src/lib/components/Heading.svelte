<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	type Size = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl';
	/** Levels 1 and 2 are display sizes; 3 to 6 step down through the body scale so a section heading is compact. `size` overrides this for any level. */
	const byLevel: Size[] = ['4xl', '3xl', 'xl', 'lg', 'md', 'sm'];

	let {
		level = 2,
		size,
		class: klass = '',
		children,
		...rest
	}: { level?: 1 | 2 | 3 | 4 | 5 | 6; size?: Size; class?: string; children?: Snippet } & HTMLAttributes<HTMLHeadingElement> = $props();
</script>

<svelte:element this={`h${level}`} class="hd {klass}" data-size={size ?? byLevel[level - 1]} {...rest}>{@render children?.()}</svelte:element>

<style>
	.hd { margin: 0; font-family: var(--tr-font-display, var(--tr-font-sans)); font-weight: var(--tr-display-weight, 700); font-variation-settings: var(--tr-display-axes, normal); line-height: var(--tr-leading-tight, 1.2); color: var(--tr-on-surface); text-wrap: balance; }
	.hd[data-size='xs'] { font-size: var(--tr-text-xs); }
	.hd[data-size='sm'] { font-size: var(--tr-text-sm); }
	.hd[data-size='md'] { font-size: var(--tr-text-md); }
	.hd[data-size='lg'] { font-size: var(--tr-text-lg); }
	.hd[data-size='xl'] { font-size: var(--tr-text-xl); }
	.hd[data-size='2xl'] { font-size: var(--tr-text-2xl, clamp(1.5rem, 1.3rem + 0.8vw, 1.75rem)); }
	.hd[data-size='3xl'] { font-size: var(--tr-text-3xl, clamp(1.75rem, 1.4rem + 1.4vw, 2.25rem)); }
	.hd[data-size='4xl'] { font-size: var(--tr-text-4xl, clamp(2rem, 1.5rem + 2.2vw, 3rem)); }
</style>
