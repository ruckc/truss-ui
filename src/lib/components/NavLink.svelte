<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAnchorAttributes } from 'svelte/elements';

	let {
		href,
		current = false,
		children,
		class: klass,
		...rest
	}: {
		href: string;
		/** Marks the link for the page being viewed: sets `aria-current="page"` and the active style. */
		current?: boolean;
		children: Snippet;
		class?: string;
	} & Omit<HTMLAnchorAttributes, 'href' | 'children' | 'class'> = $props();
</script>

<!-- A plain anchor, so client-side routers (e.g. SvelteKit) intercept it. -->
<a {...rest} class={['nl', klass]} {href} aria-current={current ? 'page' : undefined}>{@render children()}</a>

<style>
	.nl { display: inline-flex; align-items: center; gap: 6px; min-height: var(--tr-control-h); padding: 0 12px; border-radius: var(--tr-radius-md); color: var(--tr-on-surface-variant); font-family: var(--tr-font-display, var(--tr-font-sans)); letter-spacing: var(--tr-display-tracking, normal); text-transform: var(--tr-display-transform, none); font-weight: 500; text-decoration: none; white-space: nowrap; transition: background-color var(--tr-dur) var(--tr-ease), color var(--tr-dur) var(--tr-ease); }
	.nl:hover { background: var(--tr-surface-container-high); color: var(--tr-on-surface); }
	.nl:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	.nl[aria-current='page'] { color: var(--tr-primary-text, var(--tr-primary)); font-weight: 700; background: color-mix(in srgb, var(--tr-primary) 12%, transparent); }
</style>
