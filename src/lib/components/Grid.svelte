<script lang="ts">
	import SsrStyle from './SsrStyle.svelte';
	import { cssvars } from '../cssvars.js';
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

	const uid = $props.id();
	let { min = '16rem', gap = 4, as = 'div', class: klass = '', style = '', children, ...rest }: Props = $props();
</script>

<SsrStyle {uid} rules={{ '': { '--_min': min } }} />
<svelte:element this={as} class="tr-grid {klass}" data-sv={uid} data-gap={gap} {@attach cssvars(() => ({ '--_min': min }))} style={style || undefined} {...rest}>{@render children?.()}</svelte:element>

<style>
	.tr-grid[data-gap='1'] { --_gap: var(--tr-space-1); }
	.tr-grid[data-gap='2'] { --_gap: var(--tr-space-2); }
	.tr-grid[data-gap='3'] { --_gap: var(--tr-space-3); }
	.tr-grid[data-gap='4'] { --_gap: var(--tr-space-4); }
	.tr-grid[data-gap='5'] { --_gap: var(--tr-space-5); }
	.tr-grid[data-gap='6'] { --_gap: var(--tr-space-6); }
	.tr-grid[data-gap='7'] { --_gap: var(--tr-space-7); }
	.tr-grid[data-gap='8'] { --_gap: var(--tr-space-8); }
	.tr-grid[data-gap='9'] { --_gap: var(--tr-space-9); }
	.tr-grid[data-gap='10'] { --_gap: var(--tr-space-10); }
	.tr-grid[data-gap='11'] { --_gap: var(--tr-space-11); }
	.tr-grid[data-gap='12'] { --_gap: var(--tr-space-12); }
	/* min(100%, …) lets a single column shrink below the minimum on narrow screens instead of overflowing */
	.tr-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, var(--_min)), 1fr)); gap: var(--_gap); }
</style>
