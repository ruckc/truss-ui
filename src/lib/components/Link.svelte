<script module lang="ts">
	export type LinkLabels = {
		/** Screen-reader hint added to a link that opens in a new tab. Keep the leading space out: it is added for you. */
		newTab: string;
	};
	const DEFAULTS: LinkLabels = { newTab: '(opens in new tab)' };
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import type { Snippet } from 'svelte';
	import type { HTMLAnchorAttributes } from 'svelte/elements';
	import Icon from '../icons/Icon.svelte';

	let {
		href,
		external,
		class: klass = '',
		labels,
		children,
		...rest
	}: {
		href?: string;
		/** Force (or, with `false`, suppress) new-tab behaviour; by default a different origin counts as external. */
		external?: boolean;
		class?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<LinkLabels>;
		children?: Snippet;
	} & Omit<HTMLAnchorAttributes, 'href'> = $props();
	const L = useLabels('Link', DEFAULTS, () => labels);

	// Server render (no location): any absolute http(s) URL counts as external; the browser compares origins.
	function detect(h?: string): boolean {
		if (!h || !/^(https?:)?\/\//i.test(h)) return false;
		if (typeof location === 'undefined') return true;
		try { return new URL(h, location.href).origin !== location.origin; } catch { return false; }
	}
	const isExternal = $derived(external ?? detect(href));
</script>

<a class="ln {klass}" {href} data-external={isExternal} target={isExternal ? '_blank' : undefined} rel={isExternal ? 'noopener noreferrer' : undefined} {...rest}>
	{@render children?.()}{#if isExternal}<span class="ic"><Icon name="external-link" /></span><span class="tr-visually-hidden"> {L.newTab}</span>{/if}
</a>

<style>
	.ln { color: var(--tr-primary-text, var(--tr-primary)); text-decoration: underline; text-underline-offset: 2px; text-decoration-thickness: 1px; border-radius: var(--tr-radius-sm); }
	.ln:hover { text-decoration-thickness: 2px; }
	.ln:focus-visible { outline: 2px solid var(--tr-primary); outline-offset: 2px; }
	.ic { display: inline-flex; vertical-align: -0.15em; margin-left: 0.2em; }
</style>
