<script lang="ts">
	import { Button, MenuButton, PageHeader, SegmentedControl, Toolbar } from '#lib';

	/** A compact PageHeader with a priority-plus Toolbar in its toolbar slot (#219). */
	let { title = 'Sample household budget for the spring planning cycle', compact = true, titleMin }: { title?: string; compact?: boolean; titleMin?: string } = $props();
	let view = $state('a');
</script>

<PageHeader {title} {compact} {titleMin} data-testid="page-title">
	{#snippet toolbar()}
		<Toolbar label="Actions" overflow="menu" moreLabel="More actions">
			<Button variant="minimal">Share with the whole household</Button>
			<SegmentedControl label="View" bind:value={view} options={[{ value: 'a', label: 'Table layout' }, { value: 'b', label: 'Board layout' }, { value: 'c', label: 'Chart layout' }]} />
			<MenuButton label="Export" items={[{ label: 'CSV' }, { label: 'PDF' }]} />
		</Toolbar>
	{/snippet}
	{#snippet actions()}<button type="button">New</button>{/snippet}
</PageHeader>
