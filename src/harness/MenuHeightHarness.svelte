<script lang="ts">
	import { MenuButton, ContextMenu, type MenuEntry } from '#lib';
	import { fn } from './kit';

	/**
	 * #455: menus taller than the viewport. `mode`: `button` a MenuButton whose menu has `count` items (with headings and a divider), `short` one with
	 * three, `sub` a short menu whose "More" item opens the long one as a submenu, `context` a ContextMenu with the long menu opened at the bottom edge.
	 * `at` puts the trigger at the top or the bottom of the viewport; `density` sets data-density around it.
	 */
	let { mode = 'button', at = 'top', count = 60, density }: { mode?: 'button' | 'short' | 'sub' | 'context'; at?: 'top' | 'bottom'; count?: number; density?: 'compact' | 'comfortable' } = $props();
	// the first and the last items have their own names (type-ahead, the end of the list); the rest are numbered
	const long = (n: number): MenuEntry[] => {
		const names = ['Apple', 'Apricot', 'Banana', ...Array.from({ length: Math.max(0, n - 4) }, (_, i) => `Item ${i + 1}`), 'Zucchini'].slice(0, n);
		const rows: MenuEntry[] = names.map((label, i) => ({ label, onselect: fn(i === n - 1 ? 'last' : `item-${i}`) }));
		rows.splice(3, 0, { divider: true }, { heading: 'Numbered' });
		return [{ heading: 'Fruit' }, ...rows];
	};
	const items = $derived(mode === 'short' ? [{ label: 'Profile', onselect: fn('profile') }, { label: 'Settings' }, { label: 'Sign out' }] : mode === 'sub' ? [{ label: 'Profile' }, { label: 'More', items: long(count) }, { label: 'Sign out' }] : long(count));
	let cm = $state<ReturnType<typeof ContextMenu>>();
</script>

<div data-density={density}>
	{#if mode === 'context'}
		<button type="button" data-testid="open" onclick={() => cm?.open(120, innerHeight - 6)}>Open at the bottom</button>
		<ContextMenu bind:this={cm} {items} label="Long context" />
	{:else}
		<div style="position:fixed;left:8px;{at}:8px">
			<MenuButton label="Long" data-testid="mb" {items} />
		</div>
	{/if}
</div>
