<script lang="ts">
	import { DescriptionList, DescriptionTerm, DescriptionDetail } from '#lib';
	import { html } from './kit';

	let { layout = 'stacked', dividers = false, source = 'items' }: { layout?: 'stacked' | 'inline' | 'grid'; dividers?: boolean; source?: 'items' | 'children' | 'none' | 'classed' | 'empty-cells' | 'null-class' } = $props();
	const items = [
		{ term: 'Role', description: 'Engineer' },
		{ term: 'Stack', description: html('<em>Svelte</em>') },
		{ term: 'Year', description: '2026' }
	];
	/** `null` at runtime (the type says string): JS callers may pass it for "no class"; no "null" may be printed */
	const nothing = null as unknown as string;
</script>

{#if source === 'items'}
	<DescriptionList {layout} {dividers} {items} />
{:else if source === 'none'}
	<DescriptionList {layout} {dividers} />
{:else if source === 'empty-cells'}
	<DescriptionList {layout} {dividers}>
		<DescriptionTerm data-testid="dt" />
		<DescriptionDetail data-testid="dd" />
	</DescriptionList>
{:else if source === 'null-class'}
	<DescriptionList {layout} {dividers} class={nothing}>
		<DescriptionTerm class={nothing}>Role</DescriptionTerm>
		<DescriptionDetail class={nothing}>Engineer</DescriptionDetail>
	</DescriptionList>
{:else if source === 'classed'}
	<DescriptionList {layout} {dividers} class="dl-extra" data-testid="dl">
		<DescriptionTerm class="term-x" data-testid="dt">Role</DescriptionTerm>
		<DescriptionDetail class="detail-x" data-testid="dd">Engineer</DescriptionDetail>
	</DescriptionList>
{:else}
	<DescriptionList {layout} {dividers}>
		<DescriptionTerm>Role</DescriptionTerm>
		<DescriptionDetail>Engineer</DescriptionDetail>
		<DescriptionTerm>Year</DescriptionTerm>
		<DescriptionDetail>2026</DescriptionDetail>
	</DescriptionList>
{/if}
