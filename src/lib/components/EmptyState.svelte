<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon from '../icons/Icon.svelte';
	import type { IconSource } from '../types.js';
	import type { HTMLAttributes } from 'svelte/elements';

	let {
		title,
		description,
		icon = 'search',
		intent = 'neutral',
		actions,
		class: klass,
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'class' | 'title'> & {
		/** Extra class for the root element (merged with `es`). Other attributes (`data-*`, `id`, `style`, `aria-*`, ...) go to the root `<div>`. */
		class?: string;
		title: string; description?: string; icon?: IconSource; intent?: 'neutral' | 'danger'; actions?: Snippet } = $props();
</script>

<div {...rest} class={['es', klass]} data-intent={intent}>
	<span class="ic"><Icon name={icon} /></span>
	<div class="t">{title}</div>
	{#if description}<p>{description}</p>{/if}
	{#if actions}<div class="a">{@render actions()}</div>{/if}
</div>

<style>
	.es { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 32px 16px; text-align: center; color: var(--tr-on-surface-variant); }
	.ic { display: grid; place-items: center; width: 64px; height: 64px; margin-bottom: 6px; border-radius: 50%; background: var(--tr-surface-container-high); }
	.ic :global(svg) { width: 32px; height: 32px; stroke-width: 1; }
	.es[data-intent='danger'] .ic { background: var(--tr-danger-container); color: var(--tr-on-danger-container); }
	.t { font-size: var(--tr-text-lg); font-weight: 700; color: var(--tr-on-surface); }
	p { margin: 0; max-width: 360px; line-height: 1.45; }
	.a { display: flex; gap: 8px; margin-top: 10px; }
</style>
