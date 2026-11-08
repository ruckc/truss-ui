<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	let {
		label = 'Tool calls',
		class: klass = '',
		children,
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'class'> & {
		/** Accessible name of the group. */
		label?: string;
		/** Other attributes (`data-testid`, `id`, ...) go to the root `<div>`. `class` is added to it. */
		class?: string;
		/** The `ToolCall`s. Chips wrap onto new lines, so many of them fit a narrow sidebar or a phone. */
		children: Snippet;
	} = $props();
</script>

<div {...rest} class={['calls', klass]} role="group" aria-label={label}>{@render children()}</div>

<style>
	.calls { display: flex; flex-wrap: wrap; align-items: flex-start; gap: var(--tr-space-1); width: 100%; min-width: 0; max-width: 100%; }
</style>
