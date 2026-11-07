<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAnchorAttributes } from 'svelte/elements';

	let {
		href = '#main',
		children,
		class: klass,
		...rest
	}: {
		/** Fragment of the main landmark. The target element needs `tabindex="-1"` so activating the link moves focus to it. */
		href?: string;
		/** Link text. Defaults to “Skip to content”. */
		children?: Snippet;
		class?: string;
	} & Omit<HTMLAnchorAttributes, 'href' | 'children' | 'class'> = $props();
</script>

<a {...rest} class={['skip', klass]} {href}>{#if children}{@render children()}{:else}Skip to content{/if}</a>

<style>
	.skip { position: absolute; z-index: 400; left: 8px; top: -48px; padding: 8px 14px; border-radius: var(--tr-radius-md); background: var(--tr-primary); color: var(--tr-on-primary); font-weight: 600; text-decoration: none; transition: top var(--tr-dur) var(--tr-ease); }
	.skip:focus { top: 8px; outline: none; box-shadow: var(--tr-focus-ring); }
</style>
