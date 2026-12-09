<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { setCommentList } from './internal/comment-context.js';
	import NotListed from './internal/NotListed.svelte';

	let {
		label = 'Conversation',
		composer,
		class: klass = '',
		children,
		...rest
	}: Omit<HTMLAttributes<HTMLElement>, 'children' | 'class'> & {
		/** Accessible name of the thread (a labelled region). */
		label?: string;
		/** The reply box shown under the entries, typically a `ChatComposer`. Kept outside the list. */
		composer?: Snippet;
		/** Other attributes (`data-testid`, `id`, ...) go to the root `<section>`. `class` is added to it. */
		class?: string;
		/** The entries, oldest first (newest at the bottom): `Comment`, `ThreadEvent` and `ProposalCard` (which becomes a list item here). */
		children: Snippet;
	} = $props();

	setCommentList(true);
</script>

<section {...rest} class={['ct', klass]} aria-label={label}>
	<ol class="list">{@render children()}</ol>
	{#if composer}<div class="reply"><NotListed>{@render composer()}</NotListed></div>{/if}
</section>

<style>
	.ct { display: flex; flex-direction: column; gap: var(--tr-space-4); min-width: 0; max-width: 100%; }
	.list { display: flex; flex-direction: column; gap: var(--tr-space-4); margin: 0; padding: 0; list-style: none; min-width: 0; }
	.reply { min-width: 0; }
</style>
