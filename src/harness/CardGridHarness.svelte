<script lang="ts">
	import { Button, Card, Grid } from '#lib';
	import { fn } from './kit';

	let { href = false }: { href?: boolean } = $props();
	const click = fn('action');
	const items = [
		{ title: 'Short', body: 'One line.' },
		{ title: 'Medium', body: 'A few more words so this card is taller than the first one in the row. '.repeat(2) },
		{ title: 'Long', body: 'Plenty of text so this card sets the row height and the others have to stretch to match it. '.repeat(4) }
	];
</script>

<Grid min="12rem" data-testid="cards">
	{#each items as it, i}
		<Card data-testid="card-{i}" {...(href ? { href: `#card-${i}` } : {})} padding="md">
			{#snippet media()}<div class="m" data-testid="media-{i}"></div>{/snippet}
			{#snippet header()}{it.title}{/snippet}
			<p style="margin:0">{it.body}</p>
			{#snippet actions()}<Button size="sm" variant="tonal" onclick={() => click(i)}>Open {i}</Button>{/snippet}
		</Card>
	{/each}
</Grid>

<style>
	.m { height: 80px; background: var(--tr-primary-container); }
</style>
