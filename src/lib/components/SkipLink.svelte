<script module lang="ts">
	export type SkipLinkLabels = {
		/** Link text when no children are given. */
		skip: string;
	};
	const DEFAULTS: SkipLinkLabels = { skip: 'Skip to content' };
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import type { Snippet } from 'svelte';
	import type { HTMLAnchorAttributes } from 'svelte/elements';

	let {
		href = '#main',
		children,
		class: klass,
		labels,
		...rest
	}: {
		/** Fragment of the main landmark. The target element needs `tabindex="-1"` so activating the link moves focus to it. */
		href?: string;
		/** Link text. Defaults to “Skip to content”. */
		children?: Snippet;
		class?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<SkipLinkLabels>;
	} & Omit<HTMLAnchorAttributes, 'href' | 'children' | 'class'> = $props();
	const L = useLabels('SkipLink', DEFAULTS, () => labels);
</script>

<a {...rest} class={['skip', klass]} {href}>{#if children}{@render children()}{:else}{L.skip}{/if}</a>

<style>
	.skip { position: absolute; z-index: 400; left: 8px; top: -48px; padding: 8px 14px; border-radius: var(--tr-radius-md); background: var(--tr-primary); color: var(--tr-on-primary); font-weight: 600; text-decoration: none; transition: top var(--tr-dur-move) var(--tr-ease); }
	.skip:focus { top: 8px; outline: none; box-shadow: var(--tr-focus-ring); }
</style>
