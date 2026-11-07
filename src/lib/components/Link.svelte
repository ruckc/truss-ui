<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAnchorAttributes } from 'svelte/elements';
	import Icon from '../icons/Icon.svelte';

	let {
		href,
		external,
		class: klass = '',
		children,
		...rest
	}: {
		href?: string;
		/** Force (or, with `false`, suppress) new-tab behaviour; by default a different origin counts as external. */
		external?: boolean;
		class?: string;
		children?: Snippet;
	} & Omit<HTMLAnchorAttributes, 'href'> = $props();

	// Server render (no location): any absolute http(s) URL counts as external; the browser compares origins.
	function detect(h?: string): boolean {
		if (!h || !/^(https?:)?\/\//i.test(h)) return false;
		if (typeof location === 'undefined') return true;
		try { return new URL(h, location.href).origin !== location.origin; } catch { return false; }
	}
	const isExternal = $derived(external ?? detect(href));
</script>

<a class="ln {klass}" {href} data-external={isExternal} target={isExternal ? '_blank' : undefined} rel={isExternal ? 'noopener noreferrer' : undefined} {...rest}>
	{@render children?.()}{#if isExternal}<span class="ic"><Icon name="external-link" /></span><span class="tr-visually-hidden"> (opens in new tab)</span>{/if}
</a>

<style>
	.ln { color: var(--tr-primary-text, var(--tr-primary)); text-decoration: underline; text-underline-offset: 2px; text-decoration-thickness: 1px; border-radius: var(--tr-radius-sm); }
	.ln:hover { text-decoration-thickness: 2px; }
	.ln:focus-visible { outline: 2px solid var(--tr-primary); outline-offset: 2px; }
	.ic { display: inline-flex; vertical-align: -0.15em; margin-left: 0.2em; }
</style>
