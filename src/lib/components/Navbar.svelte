<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	let {
		start,
		center,
		end,
		sticky = true,
		variant = 'solid',
		elevated = true,
		class: klass,
		...rest
	}: {
		start?: Snippet;
		center?: Snippet;
		end?: Snippet;
		sticky?: boolean;
		/** `translucent` blends the surface with the content scrolling beneath it (blurred where supported; solid under reduced transparency). */
		variant?: 'solid' | 'translucent';
		/** Drop the shadow and keep only the bottom border. */
		elevated?: boolean;
		class?: string;
	} & Omit<HTMLAttributes<HTMLElement>, 'children' | 'class'> = $props();
</script>

<header {...rest} class={['nb', klass]} data-sticky={sticky} data-variant={variant} data-elevated={elevated}>
	<div class="s">{#if start}{@render start()}{/if}</div>
	<div class="c">{#if center}{@render center()}{/if}</div>
	<div class="e">{#if end}{@render end()}{/if}</div>
</header>

<style>
	.nb { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 12px; height: var(--tr-navbar-h, 48px); padding: 0 12px; background: var(--tr-surface-container-low); border-bottom: 1px solid var(--tr-outline-variant); box-shadow: var(--tr-elevation-1); z-index: 20; font-family: var(--tr-font-display, var(--tr-font-sans)); letter-spacing: var(--tr-display-tracking, normal); text-transform: var(--tr-display-transform, none); }
	.nb[data-sticky='true'] { position: sticky; top: 0; }
	.nb[data-elevated='false'] { box-shadow: none; }
	/* Without backdrop-filter the surface stays nearly opaque so content beneath cannot hurt legibility. */
	.nb[data-variant='translucent'] { background: color-mix(in srgb, var(--tr-surface-container-low) 94%, transparent); }
	@supports ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
		.nb[data-variant='translucent'] { background: color-mix(in srgb, var(--tr-surface-container-low) 72%, transparent); -webkit-backdrop-filter: saturate(1.4) blur(12px); backdrop-filter: saturate(1.4) blur(12px); }
	}
	@media (prefers-reduced-transparency: reduce) {
		.nb[data-variant='translucent'] { background: var(--tr-surface-container-low); -webkit-backdrop-filter: none; backdrop-filter: none; }
	}
	.s, .c, .e { display: flex; align-items: center; gap: 8px; min-width: 0; }
	.e { justify-content: flex-end; }
</style>
