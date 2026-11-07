<script lang="ts">
	import { List, ListItem } from '#lib';

	let {
		ordered = false,
		marker = 'disc',
		gap = 2,
		size = 'md',
		plain = false
	}: {
		ordered?: boolean;
		marker?: 'disc' | 'check' | 'dash' | 'none';
		gap?: 1 | 2 | 3 | 4 | 5 | 6;
		size?: 'sm' | 'md';
		/** Use plain `li` elements instead of `ListItem`. */
		plain?: boolean;
	} = $props();
</script>

<List {ordered} {marker} {gap} {size}>
	{#if plain}
		<li>One</li>
		<li>Two</li>
		<li>Three</li>
	{:else}
		<ListItem>One</ListItem>
		<ListItem>Two</ListItem>
		<ListItem>Three</ListItem>
	{/if}
</List>
