<script lang="ts">
	import Icon from '../icons/Icon.svelte';
	import type { IconSource } from '../types.js';
	import type { HTMLAttributes } from 'svelte/elements';

	/**
	 * A rounded tonal square holding an icon: the lead of a page header or a side panel's title.
	 * Decorative (`aria-hidden`); the title next to it names the content.
	 */
	let {
		icon,
		size = 'md',
		class: klass = '',
		...rest
	}: {
		icon: IconSource;
		/** `md` is a 36px tile, `sm` a 28px one. */
		size?: 'sm' | 'md';
		class?: string;
	} & Omit<HTMLAttributes<HTMLSpanElement>, 'children'> = $props();
</script>

<span class="tile {klass}" data-size={size} aria-hidden="true" {...rest}><Icon name={icon} size={size === 'sm' ? 16 : 20} /></span>

<style>
	.tile { flex: none; display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box; width: 36px; height: 36px; border-radius: var(--tr-radius-md); background: var(--tr-primary-container); color: var(--tr-on-primary-container); }
	.tile[data-size='sm'] { width: 28px; height: 28px; border-radius: var(--tr-radius-sm); }
</style>
