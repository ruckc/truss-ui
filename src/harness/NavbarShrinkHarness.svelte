<script lang="ts">
	import { Navbar, Button, Avatar, SearchField, Badge } from '#lib';

	/**
	 * #416 follow-up: what an app puts in `end` that can shrink (a search field, a long user name that truncates) and a brand with a control in it.
	 * `content` (of `end`): `search` a SearchField, `input` a plain text input, `name` a long user name with an avatar, `both` a search field and the name.
	 */
	let {
		content = 'search',
		centered = false,
		brandButton = false,
		brandHref = '#home'
	}: { content?: 'search' | 'input' | 'name' | 'both'; centered?: boolean; brandButton?: boolean; brandHref?: string } = $props();
	const user = 'Alexandra Konstantinopoulou-Whitfield';
</script>

<Navbar brandHref={brandButton ? undefined : brandHref}>
	{#snippet brand()}
		<svg data-testid="mark" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><rect width="20" height="20" rx="4" fill="currentColor" /></svg>
		<span data-testid="name">Ruck Tasks</span>
		{#if brandButton}<Button size="sm" variant="minimal" intent="neutral" data-testid="brand-button">Switch</Button><Badge data-testid="brand-badge">Beta</Badge>{/if}
	{/snippet}
	{#snippet center()}{#if centered}<Button variant="outlined" size="sm" icon="search" data-testid="center-search">Search…</Button>{/if}{/snippet}
	{#snippet end()}
		{#if content === 'search' || content === 'both'}<SearchField data-testid="end-search" />{/if}
		{#if content === 'input'}<input data-testid="end-input" type="text" aria-label="Filter" placeholder="Filter" />{/if}
		{#if content === 'name' || content === 'both'}
			<span data-testid="end-user" style="display:inline-flex;align-items:center;gap:8px;min-width:0">
				<Avatar name={user} size="sm" />
				<span data-testid="end-user-name" style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">{user}</span>
			</span>
		{/if}
	{/snippet}
</Navbar>
