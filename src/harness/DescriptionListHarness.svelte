<script lang="ts">
	import { DescriptionList, DescriptionTerm, DescriptionDetail } from '#lib';
	import { html } from './kit';

	let { layout = 'stacked', dividers = false, source = 'items' }: { layout?: 'stacked' | 'inline' | 'grid'; dividers?: boolean; source?: 'items' | 'children' } = $props();
	const items = [
		{ term: 'Role', description: 'Engineer' },
		{ term: 'Stack', description: html('<em>Svelte</em>') },
		{ term: 'Year', description: '2026' }
	];
</script>

{#if source === 'items'}
	<DescriptionList {layout} {dividers} {items} />
{:else}
	<DescriptionList {layout} {dividers}>
		<DescriptionTerm>Role</DescriptionTerm>
		<DescriptionDetail>Engineer</DescriptionDetail>
		<DescriptionTerm>Year</DescriptionTerm>
		<DescriptionDetail>2026</DescriptionDetail>
	</DescriptionList>
{/if}
