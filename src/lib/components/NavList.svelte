<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import NavLink from './NavLink.svelte';

	let {
		label,
		orientation = 'horizontal',
		items,
		children,
		class: klass,
		...rest
	}: {
		/** Accessible name of the navigation landmark. */
		label: string;
		orientation?: 'horizontal' | 'vertical';
		/** Shorthand: one `<NavLink>` per entry. */
		items?: { label: string; href: string; current?: boolean }[];
		/** Custom list content: `<li>` elements, usually wrapping a `<NavLink>`. */
		children?: Snippet;
		class?: string;
	} & Omit<HTMLAttributes<HTMLElement>, 'children' | 'class' | 'aria-label'> = $props();
</script>

<nav {...rest} class={['nav', klass]} aria-label={label} data-orientation={orientation}>
	<ul>
		{#if items}{#each items as it (it.href)}<li><NavLink href={it.href} current={it.current}>{it.label}</NavLink></li>{/each}{/if}
		{#if children}{@render children()}{/if}
	</ul>
</nav>

<style>
	ul { display: flex; align-items: center; gap: 4px; margin: 0; padding: 0; list-style: none; }
	[data-orientation='vertical'] ul { flex-direction: column; align-items: stretch; }
	[data-orientation='vertical'] ul :global(a) { display: flex; }
</style>
