<script lang="ts">
	import { Footer, NavLink, NavList } from '#lib';

	let { variant = 'inline', list = true }: { variant?: 'default' | 'inline'; list?: boolean } = $props();
</script>

{#snippet brand()}<strong>Brand</strong>{/snippet}
{#snippet meta()}<span data-testid="meta">Meta text</span>{/snippet}
{#snippet links()}
	{#if list}
		<NavList label="Footer" {variant} items={[{ label: 'Docs', href: '#docs' }, { label: 'Status', href: '#status' }]} />
	{:else}
		<NavLink href="#docs" {variant}>Docs</NavLink>
	{/if}
	<a href="mailto:hi@example.com" data-testid="mail">Email</a>
{/snippet}
<Footer {brand} {meta} {links} />
