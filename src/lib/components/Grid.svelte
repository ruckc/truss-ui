<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	type Props = Omit<HTMLAttributes<HTMLElement>, 'children'> & {
		/** Minimum column width (any CSS length). Columns are added as space allows, with no media queries. */
		min?: string;
		/** Space between cells: a spacing token step, 1 to 12 (`--tr-space-N`). */
		gap?: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;
		/** The element to render. */
		as?: string;
		children?: Snippet;
	};

	let { min = '16rem', gap = 4, as = 'div', class: klass = '', style = '', children, ...rest }: Props = $props();
</script>

<svelte:element this={as} class="tr-grid {klass}" style="--_min: {min}; --_gap: var(--tr-space-{gap}); {style}" {...rest}>{@render children?.()}</svelte:element>

<style>
	/* min(100%, …) lets a single column shrink below the minimum on narrow screens instead of overflowing */
	.tr-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, var(--_min)), 1fr)); gap: var(--_gap); }
</style>
