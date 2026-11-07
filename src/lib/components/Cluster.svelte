<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	type Props = Omit<HTMLAttributes<HTMLElement>, 'children'> & {
		/** Space between children: a spacing token step, 1 to 12 (`--tr-space-N`). */
		gap?: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;
		/** Cross-axis (vertical) alignment. */
		align?: 'start' | 'center' | 'end' | 'baseline' | 'stretch';
		/** Main-axis (horizontal) distribution. */
		justify?: 'start' | 'center' | 'end' | 'between';
		/** The element to render. */
		as?: string;
		children?: Snippet;
	};

	let { gap = 3, align = 'center', justify = 'start', as = 'div', class: klass = '', style = '', children, ...rest }: Props = $props();
</script>

<svelte:element this={as} class="tr-cluster {klass}" data-align={align} data-justify={justify} style="--_gap: var(--tr-space-{gap}); {style}" {...rest}>{@render children?.()}</svelte:element>

<style>
	.tr-cluster { display: flex; flex-wrap: wrap; gap: var(--_gap); align-items: center; justify-content: flex-start; }
	.tr-cluster[data-align='start'] { align-items: flex-start; }
	.tr-cluster[data-align='end'] { align-items: flex-end; }
	.tr-cluster[data-align='baseline'] { align-items: baseline; }
	.tr-cluster[data-align='stretch'] { align-items: stretch; }
	.tr-cluster[data-justify='center'] { justify-content: center; }
	.tr-cluster[data-justify='end'] { justify-content: flex-end; }
	.tr-cluster[data-justify='between'] { justify-content: space-between; }
</style>
