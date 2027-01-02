<script lang="ts">
	import { MenuButton, ContextMenu, Popover, type MenuEntry } from '#lib';
	import { fn } from './kit';

	/**
	 * #455: menus taller than the viewport. `mode`: `button` a MenuButton whose menu has `count` items (with headings and a divider), `short` one with
	 * three, `sub` a short menu whose "More" item opens the long one as a submenu (`nested`: its first entry, "Deeper", opens another long one),
	 * `context` a ContextMenu with the long menu opened at the bottom edge, `popover` a Popover of tall plain content (no menu), `subs` a ⋯ MenuButton at
	 * the top-right corner whose four entries each open a submenu (Export's "Format" opens a third level; `at: 'bottom'` puts it at the bottom-right
	 * corner), `ctxsubs` a ContextMenu of those four entries opened near the bottom edge (`x`, `y`: at that point instead; `deep`: Export comes first, and its
	 * "Format" first in its submenu, so the third level sits level with the first), `longsubs` a MenuButton of `count` rows that each open a two-item submenu.
	 * `at` puts the trigger at the top or the bottom of the viewport; `spacer` puts it in the page flow (100px down) above a 3000px spacer, so the page
	 * scrolls; `density` sets data-density around it.
	 */
	let { mode = 'button', at = 'top', count = 60, density, nested = false, spacer = false, x, y, deep = false }: { mode?: 'button' | 'short' | 'sub' | 'context' | 'popover' | 'subs' | 'ctxsubs' | 'longsubs'; at?: 'top' | 'bottom'; count?: number; density?: 'compact' | 'comfortable'; nested?: boolean; spacer?: boolean; x?: number; y?: number; deep?: boolean } = $props();
	// the first and the last items have their own names (type-ahead, the end of the list); the rest are numbered
	const long = (n: number): MenuEntry[] => {
		const names = ['Apple', 'Apricot', 'Banana', ...Array.from({ length: Math.max(0, n - 4) }, (_, i) => `Item ${i + 1}`), 'Zucchini'].slice(0, n);
		const rows: MenuEntry[] = names.map((label, i) => ({ label, onselect: fn(i === n - 1 ? 'last' : `item-${i}`) }));
		rows.splice(3, 0, { divider: true }, { heading: 'Numbered' });
		return [{ heading: 'Fruit' }, ...rows];
	};
	const deeper = (n: number): MenuEntry[] => [{ label: 'Deeper', items: Array.from({ length: n }, (_, i) => ({ label: `Deep ${i + 1}`, onselect: fn(`deep-${i + 1}`) })) }, ...long(n)];
	const rowSubs = (n: number): MenuEntry[] => Array.from({ length: n }, (_, i) => ({ label: `Row ${i + 1}`, items: ['a', 'b'].map((k) => ({ label: `Row ${i + 1}${k}`, onselect: fn(`row-${i + 1}${k}`) })) }));
	const items = $derived(mode === 'longsubs' ? rowSubs(count) : mode === 'short' ? [{ label: 'Profile', onselect: fn('profile') }, { label: 'Settings' }, { label: 'Sign out' }] : mode === 'sub' ? [{ label: 'Profile' }, { label: 'More', items: nested ? deeper(count) : long(count) }, { label: 'Sign out' }] : long(count));
	const four: MenuEntry[] = ['Sort', 'Group', 'Color', 'Export'].map((label) => ({
		label,
		items: [...[1, 2, 3].map((n) => ({ label: `${label} option ${n}`, onselect: fn(`${label}-${n}`) })), ...(label === 'Export' ? [{ label: 'Format', items: ['CSV', 'JSON', 'Parquet'].map((f) => ({ label: f, onselect: fn(f) })) }] : [])]
	}));
	const fmt: MenuEntry = { label: 'Format', items: ['CSV', 'JSON', 'Parquet'].map((f) => ({ label: f, onselect: fn(f) })) };
	const ctxItems = $derived(deep ? [{ label: 'Export', items: [fmt, ...[1, 2, 3].map((n) => ({ label: `Export option ${n}`, onselect: fn(`Export-${n}`) }))] }, ...four.slice(0, 3)] : four);
	let cm = $state<ReturnType<typeof ContextMenu>>();
	let pop = $state(false);
</script>

<div data-density={density}>
	{#if mode === 'ctxsubs'}
		<button type="button" data-testid="open" onclick={() => cm?.open(x ?? 120, y ?? innerHeight - 20)}>Open near the bottom</button>
		<ContextMenu bind:this={cm} items={ctxItems} label="Row actions" />
	{:else if mode === 'context'}
		<button type="button" data-testid="open" onclick={() => cm?.open(120, innerHeight - 6)}>Open at the bottom</button>
		<ContextMenu bind:this={cm} {items} label="Long context" />
	{:else if mode === 'subs'}
		<div style="position:fixed;right:8px;{at}:8px">
			<MenuButton label="More actions" iconOnly align="end" data-testid="mb" items={four} />
		</div>
	{:else if mode === 'popover'}
		<div class="tr-anchor" style="position:fixed;left:8px;top:8px">
			<button type="button" data-testid="pop" onclick={() => (pop = !pop)}>Details</button>
			<Popover bind:open={pop}>
				<div data-testid="tall">{#each Array.from({ length: 60 }, (_, i) => i) as i}<p>Paragraph {i + 1}</p>{/each}</div>
			</Popover>
		</div>
	{:else if spacer}
		<div style="padding-top:100px;height:3000px">
			<MenuButton label="Long" data-testid="mb" {items} />
		</div>
	{:else}
		<div style="position:fixed;left:8px;{at}:8px">
			<MenuButton label="Long" data-testid="mb" {items} />
		</div>
	{/if}
</div>
