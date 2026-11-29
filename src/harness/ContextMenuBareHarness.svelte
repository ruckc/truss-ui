<script lang="ts">
	import { ContextMenu, type MenuEntry } from '#lib';
	import { fn } from './kit';

	/** #307: a ContextMenu with no children, opened only with open(x, y, target?). `children` adds a trigger area to compare with. */
	let { children: withChildren = false }: { children?: boolean } = $props();
	let cm = $state<ReturnType<typeof ContextMenu>>();
	const items: MenuEntry[] = [{ label: 'Alpha', onselect: fn('alpha') }, { label: 'Beta', onselect: fn('beta') }];
</script>

<div data-testid="area">
	<button type="button" data-testid="before">Before</button>
	<button type="button" data-testid="opener" onclick={(e) => cm?.open(120, 90, e.currentTarget)}>With target</button>
	<button type="button" data-testid="plain" onclick={() => cm?.open(150, 100)}>No target</button>
	<button type="button" data-testid="other" onclick={() => cm?.open(150, 100, document.querySelector('[data-testid=before]'))}>Other target</button>
	<button type="button" data-testid="far" onclick={() => cm?.open(100000, 100000)}>Far</button>
</div>
{#if withChildren}
	<ContextMenu bind:this={cm} {items} label="Bare">
		<div data-testid="trigger" style="height:40px">Trigger</div>
	</ContextMenu>
{:else}
	<ContextMenu bind:this={cm} {items} label="Bare" longPress />
{/if}
