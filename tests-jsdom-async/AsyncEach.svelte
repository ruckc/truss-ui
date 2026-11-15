<script lang="ts">
	import { Button, Card, Grid, MenuButton } from '#lib';
	import Stand from './Stand.svelte';

	let { kind = 'card', fetchList }: { kind?: 'card' | 'stand'; fetchList: (q: string) => Promise<{ id: number; title: string }[]> } = $props();
	let q = $state('');
	// like a SvelteKit remote query: a brand-new array (and new row objects) on every change
	const recipes = $derived((await fetchList(q)).map((r) => ({ ...r })));
</script>

<input data-testid="q" bind:value={q} />
<Grid min="280px" gap={4} data-testid="grid">
	{#each recipes as recipe (recipe.id)}
		{#if kind === 'card'}
			<Card href="/r/{recipe.id}" mediaPlaceholder="image" data-testid="c-{recipe.id}">
				{#snippet header()}<span data-title>{recipe.title}</span>{/snippet}
				{#snippet actions()}
					<Button type="button" icon="calendar" aria-label="Plan {recipe.title}" />
					<MenuButton label="More {recipe.title}" icon="more" iconOnly items={[{ label: 'Archive' }]} />
				{/snippet}
			</Card>
		{:else}
			<Stand href="/r/{recipe.id}" title={recipe.title} />
		{/if}
	{/each}
</Grid>
