<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLLiAttributes } from 'svelte/elements';

	/**
	 * An item of a `List`. Plain `li` elements inside a `List` work too.
	 *
	 * `lead` adds a bold lead-in before the item text, inside the same `li`:
	 * `<ListItem lead="Tight scope.">A narrow problem…</ListItem>`. Without `lead` the output is the plain `li`.
	 */
	let {
		class: klass = '',
		lead,
		children,
		...rest
	}: {
		/**
		 * A bold lead-in rendered as `<strong class="lead">` before the children. A string is shown as text;
		 * a snippet renders rich content. The weight comes from `List`'s `leadWeight`.
		 */
		lead?: string | Snippet;
		class?: string;
		children?: Snippet;
	} & HTMLLiAttributes = $props();
</script>

<li class="item {klass}" {...rest}>{@render (lead ? withLead : children)?.()}</li>

<!-- one render tag either way, so without `lead` the markup matches the plain li exactly -->
{#snippet withLead()}{#if typeof lead === 'string'}<strong class="lead">{lead}</strong>{:else}<strong class="lead">{@render lead!()}</strong>{/if}{@render children?.()}{/snippet}

<style>
	.item { min-width: 0; overflow-wrap: anywhere; }
	.lead {
		font-weight: var(--tr-list-lead-weight, 600);
		color: var(--tr-list-lead-color, var(--tr-on-surface));
		font-family: var(--tr-list-lead-font, var(--tr-font-display, var(--tr-font-sans)));
		margin-inline-end: var(--tr-space-1);
	}
</style>
