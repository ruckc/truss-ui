<script lang="ts">
	import { Button, Card, Checkbox, Cluster, Grid, Image, MenuButton } from '#lib';

	let { keyed = false, selecting = false }: { keyed?: boolean; selecting?: boolean } = $props();
	// 1x1 gifs distinguished by fragment; never loaded from the network
	const px = (n: string) => `data:image/gif;base64,R0lGODlhAQABAAAAACw=#${n}`;
	type R = { id: number; title: string; imageUrl?: string };
	let all = $state<R[]>([
		{ id: 1, title: 'Apple pie', imageUrl: px('a') },
		{ id: 2, title: 'Banana bread', imageUrl: px('b') },
		{ id: 3, title: 'Cherry tart', imageUrl: px('c') },
		{ id: 4, title: 'Date cake' }
	]);
	let q = $state('');
	const recipes = $derived(all.filter((r) => r.title.toLowerCase().includes(q.toLowerCase())));
	let selected = $state<Record<number, boolean>>({});
</script>

<input data-testid="q" aria-label="Search" bind:value={q} />
<button type="button" data-testid="rm2" onclick={() => (all = all.filter((r) => r.id !== 2))}>Remove 2</button>
<button type="button" data-testid="swap1" onclick={() => (all[0].imageUrl = px('z'))}>Change image 1</button>

{#if keyed}
	<Grid min="12rem" data-testid="cards">
		{#each recipes as recipe (recipe.id)}
			{@render item(recipe)}
		{/each}
	</Grid>
{:else}
	<Grid min="12rem" data-testid="cards">
		{#each recipes as recipe}
			{@render item(recipe)}
		{/each}
	</Grid>
{/if}

{#snippet item(recipe: R)}
	{#snippet photo()}
		<Image src={recipe.imageUrl ?? ''} alt={recipe.title} ratio="16/9" loading="eager" />
	{/snippet}
	<Card data-testid="card-{recipe.id}" href={selecting ? undefined : `/recipes/${recipe.id}`} media={recipe.imageUrl ? photo : undefined} mediaPlaceholder="image" mediaAspect="16 / 9">
		{#snippet header()}
			<Cluster justify="between" align="start" gap={2}>
				{#if selecting}
					<Checkbox checked={selected[recipe.id] ?? false} oncheckedchange={(on) => (selected[recipe.id] = on)} aria-label={`Select ${recipe.title}`} />
				{/if}
				<span data-title>{recipe.title}</span>
			</Cluster>
		{/snippet}
		{#snippet actions()}
			<Button type="button" variant="tonal" size="sm" icon="calendar" aria-label="Add {recipe.title} to plan" />
			<MenuButton label="More actions for {recipe.title}" icon="more" iconOnly variant="minimal" size="sm" align="end" items={[{ label: 'Archive', icon: 'archive', onselect: () => (all = all.filter((r) => r.id !== recipe.id)) }]} />
		{/snippet}
	</Card>
{/snippet}
