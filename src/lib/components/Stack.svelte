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

<svelte:element this={as} class="tr-stack {klass}" data-align={align} data-gap={gap} style={style || undefined} {...rest}>{@render children?.()}</svelte:element>

<style>
	.tr-stack[data-gap='1'] { --_gap: var(--tr-space-1); }
	.tr-stack[data-gap='2'] { --_gap: var(--tr-space-2); }
	.tr-stack[data-gap='3'] { --_gap: var(--tr-space-3); }
	.tr-stack[data-gap='4'] { --_gap: var(--tr-space-4); }
	.tr-stack[data-gap='5'] { --_gap: var(--tr-space-5); }
	.tr-stack[data-gap='6'] { --_gap: var(--tr-space-6); }
	.tr-stack[data-gap='7'] { --_gap: var(--tr-space-7); }
	.tr-stack[data-gap='8'] { --_gap: var(--tr-space-8); }
	.tr-stack[data-gap='9'] { --_gap: var(--tr-space-9); }
	.tr-stack[data-gap='10'] { --_gap: var(--tr-space-10); }
	.tr-stack[data-gap='11'] { --_gap: var(--tr-space-11); }
	.tr-stack[data-gap='12'] { --_gap: var(--tr-space-12); }
	.tr-stack { display: flex; flex-direction: column; gap: var(--_gap); align-items: stretch; }
	.tr-stack[data-align='start'] { align-items: flex-start; }
	.tr-stack[data-align='center'] { align-items: center; }
	.tr-stack[data-align='end'] { align-items: flex-end; }
</style>
