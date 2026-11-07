<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLLiAttributes } from 'svelte/elements';

	/** An item of a `List`. Plain `li` elements inside a `List` work too. */
	let { class: klass = '', children, ...rest }: { class?: string; children?: Snippet } & HTMLLiAttributes = $props();
</script>

<li class="item {klass}" {...rest}>{@render children?.()}</li>

<style>
	.item { min-width: 0; overflow-wrap: anywhere; }
</style>
