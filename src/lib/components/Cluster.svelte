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

<svelte:element this={as} class="tr-cluster {klass}" data-align={align} data-justify={justify} data-gap={gap} style={style || undefined} {...rest}>{@render children?.()}</svelte:element>

<style>
	.tr-cluster[data-gap='1'] { --_gap: var(--tr-space-1); }
	.tr-cluster[data-gap='2'] { --_gap: var(--tr-space-2); }
	.tr-cluster[data-gap='3'] { --_gap: var(--tr-space-3); }
	.tr-cluster[data-gap='4'] { --_gap: var(--tr-space-4); }
	.tr-cluster[data-gap='5'] { --_gap: var(--tr-space-5); }
	.tr-cluster[data-gap='6'] { --_gap: var(--tr-space-6); }
	.tr-cluster[data-gap='7'] { --_gap: var(--tr-space-7); }
	.tr-cluster[data-gap='8'] { --_gap: var(--tr-space-8); }
	.tr-cluster[data-gap='9'] { --_gap: var(--tr-space-9); }
	.tr-cluster[data-gap='10'] { --_gap: var(--tr-space-10); }
	.tr-cluster[data-gap='11'] { --_gap: var(--tr-space-11); }
	.tr-cluster[data-gap='12'] { --_gap: var(--tr-space-12); }
	.tr-cluster { display: flex; flex-wrap: wrap; gap: var(--_gap); align-items: center; justify-content: flex-start; }
	.tr-cluster[data-align='start'] { align-items: flex-start; }
	.tr-cluster[data-align='end'] { align-items: flex-end; }
	.tr-cluster[data-align='baseline'] { align-items: baseline; }
	.tr-cluster[data-align='stretch'] { align-items: stretch; }
	.tr-cluster[data-justify='center'] { justify-content: center; }
	.tr-cluster[data-justify='end'] { justify-content: flex-end; }
	.tr-cluster[data-justify='between'] { justify-content: space-between; }
</style>
