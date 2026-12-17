<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAnchorAttributes } from 'svelte/elements';
	import Icon from '../icons/Icon.svelte';
	import { attachTip } from '../tip.js';
	import type { IconSource } from '../types.js';

	let {
		href,
		current = false,
		variant = 'default',
		icon,
		children,
		class: klass,
		...rest
	}: {
		href: string;
		/** Marks the link for the page being viewed: sets `aria-current="page"` and the active style. */
		current?: boolean;
		/**
		 * `inline` drops the padding and minimum height (hover shows an underline), for compact link groups such as a footer's `links`.
		 * `tab` looks like a tab of `Tabs` (an underline under the current page, in every theme), for an app's main sections in a `NavList variant="tab"`. It is still a link with `aria-current="page"`: `Tabs` is for panels of one page, not for pages.
		 */
		variant?: 'default' | 'inline' | 'tab';
		/** An icon before the label. `NavList`'s `collapseLabelBelow` can leave only the icon on narrow screens. */
		icon?: IconSource;
		children: Snippet;
		class?: string;
	} & Omit<HTMLAnchorAttributes, 'href' | 'children' | 'class'> = $props();

	const uid = $props.id();
	let el = $state<HTMLAnchorElement>();
	let label = $state<HTMLElement>();
	// a label that NavList collapsed (a 1px clip box) still names the link; show it to everyone else as a tooltip
	$effect(() => {
		if (!el || !label || rest.title) return;
		return attachTip(el, { id: uid, text: () => label!.textContent!.trim(), duplicatesName: true, keepEscape: true, when: () => label!.clientWidth <= 1 });
	});
</script>

<!-- A plain anchor, so client-side routers (e.g. SvelteKit) intercept it. -->
<a bind:this={el} {...rest} class={['nl', klass]} {href} aria-current={current ? 'page' : undefined} data-variant={variant === 'default' ? undefined : variant} data-icon={icon ? '' : undefined}>{#if icon}<Icon name={icon} /><span class="lbl" bind:this={label}>{@render children()}</span>{:else}{@render children()}{/if}</a>

<style>
	.nl { display: inline-flex; align-items: center; gap: 6px; min-height: var(--tr-control-h); padding: 0 12px; border-radius: var(--tr-radius-nav-link, var(--tr-radius-md)); color: var(--tr-on-surface-variant); font-family: var(--tr-nav-link-font, var(--tr-font-display, var(--tr-font-sans))); letter-spacing: var(--tr-nav-link-tracking, var(--tr-display-tracking, normal)); text-transform: var(--tr-nav-link-transform, var(--tr-display-transform, none)); font-weight: 500; text-decoration: none; white-space: nowrap; transition: background-color var(--tr-dur) var(--tr-ease), color var(--tr-dur) var(--tr-ease); }
	.nl:hover { background: var(--tr-surface-container-high); color: var(--tr-on-surface); }
	.nl:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	.nl[aria-current='page'] { color: var(--tr-primary-text, var(--tr-primary)); font-weight: var(--tr-nav-current-weight, 700); background: var(--tr-nav-link-current-bg, color-mix(in srgb, var(--tr-primary) 12%, transparent)); }
	.nl[aria-current='page']:not(:focus-visible) { box-shadow: var(--tr-nav-link-current-shadow, none); }
	.nl[data-variant='inline'] { padding: 0; min-height: 0; border-radius: var(--tr-radius-sm, 2px); }
	.nl[data-variant='inline']:hover { background: none; text-decoration: underline; text-underline-offset: 3px; }
	.nl[data-variant='inline'][aria-current='page'] { background: none; }
	/* tab: the same tokens as the Tabs component's line variant, so each theme's selected tab (an underline, a raised chip) is also its current section */
	.nl[data-variant='tab'] { position: relative; min-height: var(--tr-tab-h); padding: 0 14px; border-radius: var(--tr-radius-tab, var(--tr-radius-sm) var(--tr-radius-sm) 0 0); font: 600 var(--tr-text-md) var(--tr-font-sans); letter-spacing: normal; text-transform: none; }
	.nl[data-variant='tab']:hover { background: var(--tr-tab-hover-bg, var(--tr-surface-container-high)); }
	.nl[data-variant='tab'][aria-current='page'] { color: var(--tr-tab-selected-color, var(--tr-primary-text, var(--tr-primary))); background: var(--tr-tab-selected-bg, none); }
	.nl[data-variant='tab'][aria-current='page']:not(:focus-visible) { box-shadow: var(--tr-tab-selected-shadow, none); }
	/* inset: the row scrolls sideways, and would clip a ring outside the link */
	.nl[data-variant='tab']:focus-visible { box-shadow: inset 0 0 0 2px var(--tr-primary); }
	.nl[data-variant='tab'][aria-current='page']::after { content: ''; position: absolute; inset-inline: 8px; bottom: 0; height: var(--tr-tab-indicator-height, 3px); border-radius: 3px 3px 0 0; background: var(--tr-tab-indicator-color, var(--tr-primary)); }
	@media (forced-colors: active) { .nl[data-variant='tab'][aria-current='page']::after { background: Highlight; } }
</style>
