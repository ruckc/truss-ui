<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import Container from './Container.svelte';

	type Props = Omit<HTMLAttributes<HTMLElement>, 'children'> & {
		/** The tonal surface behind the band. `primary` flips the text to the on-primary colour. */
		background?: 'surface' | 'container' | 'primary';
		/** Vertical padding: a spacing token step (`--tr-space-N`), top and bottom. */
		padding?: 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;
		/** Width cap of the inner Container. */
		size?: 'sm' | 'md' | 'lg' | 'full';
		/** The element to render. */
		as?: string;
		children?: Snippet;
	};

	let { background = 'surface', padding = 10, size = 'lg', as = 'section', class: klass = '', style = '', children, ...rest }: Props = $props();
</script>

<svelte:element this={as} class="tr-band {klass}" data-bg={background} style="--_pad: var(--tr-space-{padding}); {style}" {...rest}>
	<Container {size}>{@render children?.()}</Container>
</svelte:element>

<style>
	.tr-band { padding-block: var(--_pad); color: var(--tr-on-surface); }
	.tr-band[data-bg='surface'] { background: var(--tr-surface); }
	.tr-band[data-bg='container'] { background: var(--tr-surface-container); }
	.tr-band[data-bg='primary'] { background: var(--tr-primary); color: var(--tr-on-primary); }
</style>
