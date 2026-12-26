<script lang="ts">
	import { Navbar, Button, Avatar, SearchField, Badge } from '#lib';

	/**
	 * #416 follow-up: what an app puts in `end` that can shrink (a search field, a long user name that truncates) and a brand with a control in it.
	 * `content` (of `end`): `search` a SearchField, `input` a plain text input, `name` a long user name with an avatar, `both` a search field and the name,
	 * `signin` a small sign-in button (what replaces the name on sign-out), `icon` an icon button.
	 * `brandKind`: `default` a mark and a name in a span, `bare` a long bare-text name and nothing else, `wrapped` a logo wrapped in a span and a name.
	 */
	let {
		content = 'search',
		centered = false,
		brandButton = false,
		brandKind = 'default',
		brandHref = '#home'
	}: { content?: 'search' | 'input' | 'name' | 'both' | 'signin' | 'icon'; centered?: boolean; brandButton?: boolean; brandKind?: 'default' | 'bare' | 'wrapped'; brandHref?: string } = $props();
	const user = 'Alexandra Konstantinopoulou-Whitfield';
</script>

<Navbar brandHref={brandButton ? undefined : brandHref}>
	{#snippet brand()}
		{#if brandKind === 'bare'}Konstantinopoulou Logistics Workspace{:else}
			{#if brandKind === 'wrapped'}<span class="logo" data-testid="logo"><svg data-testid="mark" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><rect width="20" height="20" rx="4" fill="currentColor" /></svg></span>
			{:else}<svg data-testid="mark" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><rect width="20" height="20" rx="4" fill="currentColor" /></svg>{/if}
			<span data-testid="name">Ruck Tasks</span>
			{#if brandButton}<Button size="sm" variant="minimal" intent="neutral" data-testid="brand-button">Switch</Button><Badge data-testid="brand-badge">Beta</Badge>{/if}
		{/if}
	{/snippet}
	{#snippet center()}{#if centered}<Button variant="outlined" size="sm" icon="search" data-testid="center-search">Search…</Button>{/if}{/snippet}
	{#snippet end()}
		{#if content === 'search' || content === 'both'}<SearchField data-testid="end-search" />{/if}
		{#if content === 'input'}<input data-testid="end-input" type="text" aria-label="Filter" placeholder="Filter" />{/if}
		{#if content === 'signin'}<Button size="sm" data-testid="end-signin">Sign in</Button>{/if}
		{#if content === 'icon'}<Button variant="minimal" intent="neutral" icon="cog" aria-label="Settings" data-testid="end-icon" />{/if}
		{#if content === 'name' || content === 'both'}
			<span data-testid="end-user" style="display:inline-flex;align-items:center;gap:8px;min-width:0">
				<Avatar name={user} size="sm" />
				<span data-testid="end-user-name" style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">{user}</span>
			</span>
		{/if}
	{/snippet}
</Navbar>
