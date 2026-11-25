<script lang="ts">
	import { onMount, type ComponentProps } from 'svelte';
	import { CommandPalette, ShortcutSheet, registerCommand } from '#lib';
	import type { PaletteProvider } from '#lib';
	import { fn } from './kit';

	/**
	 * Test bed for the palette and shortcut sheet's less common paths: provider failures, slow providers (abort),
	 * empty-box providers, disabled shortcuts, commands without keywords or groups.
	 */
	let {
		providers = 'none',
		paletteShortcut = 'mod+k',
		sheetShortcut = '?',
		recents = 5,
		storageKey = 'truss-lab-recents',
		debounce = 20,
		withCommands = true,
		showShortcuts = true,
		commandPrefix = '>',
		commandPlaceholder,
		paletteLabels = undefined,
		sheetLabels = undefined
	}: { paletteLabels?: ComponentProps<typeof CommandPalette>['labels']; sheetLabels?: ComponentProps<typeof ShortcutSheet>['labels']; showShortcuts?: boolean; commandPrefix?: string | false; commandPlaceholder?: string; withCommands?: boolean;  providers?: 'none' | 'fail' | 'slow' | 'min0' | 'one'; paletteShortcut?: string | null; sheetShortcut?: string | null; recents?: number; storageKey?: string; debounce?: number } = $props();

	let palette = $state(false);
	let sheet = $state(false);
	const ran = fn('ran');

	onMount(() => {
		if (!withCommands) return;
		const off = [
			registerCommand({ id: 'plain', label: 'Plain command', run: () => ran('plain') }),
			registerCommand({ id: 'later', label: 'Async command', group: 'Misc', run: async () => { await new Promise((r) => setTimeout(r, 10)); ran('later'); } }),
			registerCommand({ id: 'keyed', label: 'Another', group: 'Misc', keywords: ['zebra'], shortcut: 'g k', run: () => ran('keyed') })
		];
		return () => off.forEach((f) => f());
	});

	const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
	const set: Record<string, PaletteProvider[]> = {
		none: [],
		fail: [
			{ id: 'bad', label: 'Broken', search: async () => { throw new Error('boom'); } },
			{ id: 'good', label: 'Good', search: async (q) => [{ id: `g-${q}`, label: `Good ${q}`, run: () => ran(`good:${q}`) }] }
		],
		slow: [{ id: 'slow', label: 'Slow', search: async (q) => { await sleep(q.length === 1 ? 250 : 20); return [{ id: `s-${q}`, label: `Slow ${q}`, run: () => ran(`slow:${q}`) }]; } }],
		min0: [{ id: 'all', label: 'Everything', minLength: 0, search: async (q) => [{ id: `e-${q}`, label: `Entry (${q || 'empty'})`, shortcut: 'mod+e', run: () => ran('entry') }] }],
		one: [{ id: 'one', label: 'Docs', search: async (q, signal) => (q === 'one' ? [{ id: 'x', label: 'Exactly one', group: 'Custom', icon: 'info', run: () => ran('one') }] : (void signal, [])) }]
	};
</script>

<button type="button" data-testid="open-palette" onclick={() => (palette = true)}>Open</button>
<CommandPalette bind:open={palette} shortcut={paletteShortcut} providers={set[providers]} {recents} {storageKey} {debounce} {showShortcuts} {commandPrefix} {commandPlaceholder} labels={paletteLabels} />
<ShortcutSheet bind:open={sheet} shortcut={sheetShortcut} labels={sheetLabels} />
<button type="button" data-testid="open-sheet" onclick={() => (sheet = true)}>Sheet</button>
