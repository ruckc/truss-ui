<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	let {
		as = 'p',
		size = 'md',
		tone = 'default',
		class: klass = '',
		children,
		...rest
	}: {
		as?: string;
		size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
		tone?: 'default' | 'muted' | 'primary' | 'success' | 'warning' | 'danger';
		class?: string;
		children?: Snippet;
	} & HTMLAttributes<HTMLElement> = $props();
</script>

<svelte:element this={as} class="tx {klass}" data-size={size} data-tone={tone} {...rest}>{@render children?.()}</svelte:element>

<style>
	.tx { margin: 0; line-height: var(--tr-leading-normal, 1.5); color: var(--tr-on-surface); font-size: var(--tr-text-md); }
	.tx[data-size='xs'] { font-size: var(--tr-text-xs); }
	.tx[data-size='sm'] { font-size: var(--tr-text-sm); }
	.tx[data-size='lg'] { font-size: var(--tr-text-lg); }
	.tx[data-size='xl'] { font-size: var(--tr-text-xl); }
	.tx[data-tone='muted'] { color: var(--tr-on-surface-variant); }
	.tx[data-tone='primary'] { color: var(--tr-primary-text, var(--tr-primary)); }
	.tx[data-tone='success'] { color: var(--tr-success); }
	.tx[data-tone='warning'] { color: var(--tr-warning); }
	.tx[data-tone='danger'] { color: var(--tr-danger); }
</style>
