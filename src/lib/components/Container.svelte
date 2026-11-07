<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	type Props = Omit<HTMLAttributes<HTMLElement>, 'children'> & {
		/** Width cap: `sm` 40rem, `md` 56rem, `lg` the container token (72rem by default), `full` none. */
		size?: 'sm' | 'md' | 'lg' | 'full';
		/** The element to render. */
		as?: string;
		children?: Snippet;
	};

	let { size = 'lg', as = 'div', class: klass = '', children, ...rest }: Props = $props();
</script>

<svelte:element this={as} class="tr-container {klass}" data-size={size} {...rest}>{@render children?.()}</svelte:element>

<style>
	.tr-container { box-sizing: border-box; width: 100%; max-width: var(--tr-container-max); margin-inline: auto; padding-inline: var(--tr-gutter); }
	.tr-container[data-size='sm'] { max-width: 40rem; }
	.tr-container[data-size='md'] { max-width: 56rem; }
	.tr-container[data-size='full'] { max-width: none; }
</style>
