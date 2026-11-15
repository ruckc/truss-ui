<script lang="ts">
	import { Badge, Button, Card, Cluster, EmptyState, Grid, Heading, Icon, Image, MenuButton, Text } from '#lib';

	type R = { id: string; title: string; description: string; imageUrl?: string; isFavorite: boolean; archivedAt: number | null; canEdit: boolean; isPlanned: boolean; calories: number; votes: { wantAgain: number; neutral: number; dontWantAgain: number } };
	let { getRecipes, wrap = false }: { getRecipes: (a: { q: string }) => Promise<R[]>; wrap?: boolean } = $props();
	let q = $state('');
	const recipes = $derived((await getRecipes({ q })).map((r) => ({ ...r })));
	
	// unrelated async deriveds in play, like the consumer's layout (inbox count, household) and its `$effect.pending()` bar
	const count = $derived(await new Promise<number>((r) => setTimeout(() => r(q.length), 15)));
	let sel = $state(false);
</script>

<input data-testid="q" bind:value={q} />
<button data-testid="sel" onclick={() => (sel = !sel)}>sel</button>
{#if $effect.pending()}<i>loading</i>{/if}<b>{count}</b>
{#if recipes.length === 0}
	<EmptyState title="none" />
{:else}
	<Grid min="280px" gap={4}>
		{#each recipes as recipe (recipe.id)}
			{#snippet photo()}
				<Image src={recipe.imageUrl ?? ''} alt={recipe.title} ratio="16/9" />
			{/snippet}
			{#snippet body()}
				<Card href={sel ? undefined : `/recipes/${recipe.id}`} media={recipe.imageUrl ? photo : undefined} mediaPlaceholder="image" mediaAspect="16 / 9">
					{#snippet header()}
						<Cluster justify="between" align="start" gap={2}>
							<Heading level={2} size="md"><span data-title>{recipe.title}</span></Heading>
							<Cluster gap={1}>
								{#if recipe.isFavorite}<Badge intent="primary">Favorite</Badge>{/if}
								{#if recipe.archivedAt}<Badge intent="warning">Archived</Badge>{/if}
								{#if recipe.isPlanned}<Badge intent="success">Planned</Badge>{/if}
							</Cluster>
						</Cluster>
					{/snippet}
					{#if recipe.description}
						<div class="clamp"><Text tone="muted" size="sm">{recipe.description}</Text></div>
					{/if}
					{#snippet footer()}
						<Cluster gap={3}>
							{#if recipe.calories}<Text size="xs" tone="muted">{recipe.calories} kcal</Text>{/if}
							{#if recipe.votes.wantAgain + recipe.votes.neutral + recipe.votes.dontWantAgain > 0}
								{#each [{ icon: 'thumbs-up', n: recipe.votes.wantAgain }, { icon: 'minus', n: recipe.votes.neutral }] as const as v (v.icon)}
									<span><Icon name={v.icon} size={14} />{v.n}</span>
								{/each}
							{/if}
						</Cluster>
					{/snippet}
					{#snippet actions()}
						{#if recipe.archivedAt}
							{#if recipe.canEdit}
								<Button type="button" variant="tonal" size="sm" icon="refresh" aria-label="Restore" />
							{/if}
						{:else}
							<Button type="button" variant="tonal" intent="primary" size="sm" icon="calendar" aria-label="Add to plan" />
							{#if recipe.canEdit}
								<MenuButton label="More actions for {recipe.title}" icon="more" iconOnly variant="minimal" size="sm" align="end" items={[{ label: 'Archive', icon: 'archive' }]} />
							{/if}
						{/if}
					{/snippet}
				</Card>
			{/snippet}
			{#if wrap}<div style="display:contents">{@render body()}</div>{:else}{@render body()}{/if}
		{/each}
	</Grid>
{/if}
