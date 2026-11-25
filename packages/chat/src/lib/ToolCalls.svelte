<script module lang="ts">
	export type ToolCallsLabels = {
		/** Accessible name of the group. */
		toolCalls: string;
	};
	const DEFAULTS: ToolCallsLabels = { toolCalls: 'Tool calls' };
</script>

<script lang="ts">
	import { useLabels } from './labels.js';
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	let {
		label,
		class: klass = '',
		children,
		labels,
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'class'> & {
		/** Accessible name of the group (default: "Tool calls"). */
		label?: string;
		/** Other attributes (`data-testid`, `id`, ...) go to the root `<div>`. `class` is added to it. */
		class?: string;
		/** The `ToolCall`s. Chips wrap onto new lines, so many of them fit a narrow sidebar or a phone. */
		children: Snippet;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<ToolCallsLabels>;
	} = $props();

	const L = useLabels('ToolCalls', DEFAULTS, () => labels);
</script>

<div {...rest} class={['calls', klass]} role="group" aria-label={label ?? L.toolCalls}>{@render children()}</div>

<style>
	.calls { display: flex; flex-wrap: wrap; align-items: flex-start; gap: var(--tr-space-1); width: 100%; min-width: 0; max-width: 100%; }
</style>
