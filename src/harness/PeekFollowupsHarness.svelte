<script lang="ts">
	import { Shell, Sidebar, Button, ConfirmPopover, MenuButton, Select, Tooltip, Icon, type ConfirmTriggerProps } from '#lib';

	/**
	 * #352: the sidebar peek's follow-ups. `host`: a Shell (`content`: an item-based Sidebar, a custom snippet with a `data-peek-scroll` list,
	 * or layered controls) or a standalone Sidebar. `count` items make a long, scrolling list.
	 */
	let { host = 'shell', content = 'items', count = 40, peekDelays = { open: 40, close: 40 } }: { host?: 'shell' | 'sidebar'; content?: 'items' | 'custom' | 'layers' | 'rows'; count?: number; peekDelays?: { open?: number; close?: number } } = $props();

	// svelte-ignore state_referenced_locally
	const items = [{ heading: 'Main' }, ...Array.from({ length: count }, (_, i) => ({ id: `i${i}`, label: `Item ${i}`, icon: 'file' as const, href: `#i${i}` }))];
	let collapsed = $state(true);
	let pick = $state('a');
	let outerOpen = $state(false);
</script>

{#if host === 'sidebar'}
	<div style="height: 360px; display: flex;"><Sidebar {items} bind:collapsed peekOnHover {peekDelays} /></div>
{:else}
	<div style="height: 360px; position: relative; overflow: hidden; contain: layout paint;">
		<Shell bind:sidebarCollapsed={collapsed} peekOnHover {peekDelays} breakpoint={1} sidebar={sb}>
			<p data-testid="content">Main content</p>
			<ConfirmPopover bind:open={outerOpen} message="Outside question?">
				{#snippet trigger(p: ConfirmTriggerProps)}<Button {...p}>Outside</Button>{/snippet}
			</ConfirmPopover>
		</Shell>
	</div>
{/if}

{#snippet sb(api: { collapsed: boolean; peeking: boolean })}
	{#if content === 'items'}
		<Sidebar {items} bind:collapsed />
	{:else if content === 'rows'}
		<ul data-testid="rows" style="list-style:none;margin:0;padding:8px;display:flex;flex-direction:column;gap:6px;inline-size: {api.collapsed ? '56px' : '232px'};">
			{#each [1, 2, 3] as n}
				<li data-peek-id="row{n}" style="display:flex;gap:6px;align-items:center">
					{#if n !== 3}<a href="#row{n}" aria-label="Row {n}" style="display:inline-block;min-width:24px">{api.collapsed ? n : `Row ${n}`}</a>{/if}
					<button type="button" data-testid="act{n}" aria-label="Act {n}" style={api.collapsed ? 'display:none' : ''}>Act {n}</button>
				</li>
			{/each}
		</ul>
	{:else if content === 'custom'}
		<div data-peek-scroll data-testid="custom-scroll" style="height: 100%; overflow-y: auto; overflow-x: hidden; inline-size: {api.collapsed ? '56px' : '232px'};">
			{#each items as it}{#if 'id' in it}<a class="tr-sidebar-row" href={it.href} data-peek-id={it.id} aria-label={api.collapsed ? it.label : undefined} style="display:flex;height:36px;color:inherit"><span class="tr-sidebar-icon"><Icon name={it.icon} size={20} /></span>{#if !api.collapsed}<span>{it.label}</span>{/if}</a>{/if}{/each}
		</div>
	{:else}
		<div data-testid="layers" style="display: flex; flex-direction: column; gap: 8px; padding: 8px; inline-size: {api.collapsed ? '40px' : '232px'};">
			{#if api.peeking}
				<ConfirmPopover message="Delete it?">
					{#snippet trigger(p: ConfirmTriggerProps)}<Button {...p}>Delete</Button>{/snippet}
				</ConfirmPopover>
				<MenuButton label="Actions" items={[{ label: 'Copy', onselect: () => {} }, { label: 'Paste', onselect: () => {} }]} />
				<Select label="Pick" options={[{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Bravo' }]} bind:value={pick} />
				<Tooltip text="A hint" delay={0}><Button>Hint</Button></Tooltip>
				<a href="#drag" data-testid="drag-me">Drag me</a>
			{:else}
				<button type="button" aria-label="Rail" style="width:32px;height:32px">R</button>
			{/if}
		</div>
	{/if}
{/snippet}
