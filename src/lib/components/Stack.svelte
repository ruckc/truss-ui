<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	type Props = Omit<HTMLAttributes<HTMLElement>, 'children'> & {
		/** Space between children: a spacing token step, 1 to 12 (`--tr-space-N`). */
		gap?: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;
		/** Cross-axis (horizontal) alignment. */
		align?: 'start' | 'center' | 'end' | 'stretch';
		/** The element to render. */
		as?: string;
		children?: Snippet;
	};

	let { gap = 4, align = 'stretch', as = 'div', class: klass = '', style = '', children, ...rest }: Props = $props();
</script>

<svelte:element this={as} class="tr-stack {klass}" data-align={align} style="--_gap: var(--tr-space-{gap}); {style}" {...rest}>{@render children?.()}</svelte:element>

<style>
	.tr-stack { display: flex; flex-direction: column; gap: var(--_gap); align-items: stretch; }
	.tr-stack[data-align='start'] { align-items: flex-start; }
	.tr-stack[data-align='center'] { align-items: center; }
	.tr-stack[data-align='end'] { align-items: flex-end; }
</style>
