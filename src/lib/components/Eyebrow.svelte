<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	let {
		as = 'p',
		tone = 'primary',
		class: klass = '',
		children,
		...rest
	}: { as?: string; tone?: 'primary' | 'muted' | 'default'; class?: string; children?: Snippet } & HTMLAttributes<HTMLElement> = $props();
</script>

<svelte:element this={as} class="eb {klass}" data-tone={tone} {...rest}>{@render children?.()}</svelte:element>

<style>
	.eb { margin: 0; font-family: var(--tr-eyebrow-font, var(--tr-font-display, var(--tr-font-sans))); font-size: var(--tr-text-sm); font-weight: 700; line-height: 1.3; letter-spacing: 0.08em; text-transform: uppercase; color: var(--tr-primary-text, var(--tr-primary)); }
	.eb[data-tone='muted'] { color: var(--tr-on-surface-variant); }
	.eb[data-tone='default'] { color: var(--tr-on-surface); }
</style>
