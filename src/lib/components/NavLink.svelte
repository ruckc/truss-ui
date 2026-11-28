<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAnchorAttributes } from 'svelte/elements';

	let {
		href,
		current = false,
		variant = 'default',
		children,
		class: klass,
		...rest
	}: {
		href: string;
		/** Marks the link for the page being viewed: sets `aria-current="page"` and the active style. */
		current?: boolean;
		/** `inline` drops the padding and minimum height (hover shows an underline), for compact link groups such as a footer's `links`. */
		variant?: 'default' | 'inline';
		children: Snippet;
		class?: string;
	} & Omit<HTMLAnchorAttributes, 'href' | 'children' | 'class'> = $props();
</script>

<!-- A plain anchor, so client-side routers (e.g. SvelteKit) intercept it. -->
<a {...rest} class={['nl', klass]} {href} aria-current={current ? 'page' : undefined} data-variant={variant === 'inline' ? 'inline' : undefined}>{@render children()}</a>

<style>
	.nl { display: inline-flex; align-items: center; gap: 6px; min-height: var(--tr-control-h); padding: 0 12px; border-radius: var(--tr-radius-nav-link, var(--tr-radius-md)); color: var(--tr-on-surface-variant); font-family: var(--tr-nav-link-font, var(--tr-font-display, var(--tr-font-sans))); letter-spacing: var(--tr-nav-link-tracking, var(--tr-display-tracking, normal)); text-transform: var(--tr-nav-link-transform, var(--tr-display-transform, none)); font-weight: 500; text-decoration: none; white-space: nowrap; transition: background-color var(--tr-dur) var(--tr-ease), color var(--tr-dur) var(--tr-ease); }
	.nl:hover { background: var(--tr-surface-container-high); color: var(--tr-on-surface); }
	.nl:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	.nl[aria-current='page'] { color: var(--tr-primary-text, var(--tr-primary)); font-weight: var(--tr-nav-current-weight, 700); background: var(--tr-nav-link-current-bg, color-mix(in srgb, var(--tr-primary) 12%, transparent)); }
	.nl[aria-current='page']:not(:focus-visible) { box-shadow: var(--tr-nav-link-current-shadow, none); }
	.nl[data-variant='inline'] { padding: 0; min-height: 0; border-radius: var(--tr-radius-sm, 2px); }
	.nl[data-variant='inline']:hover { background: none; text-decoration: underline; text-underline-offset: 3px; }
	.nl[data-variant='inline'][aria-current='page'] { background: none; }
</style>
