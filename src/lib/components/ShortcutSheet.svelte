<script module lang="ts">
	export type ShortcutSheetLabels = {
		/** Title of the dialog. */
		title: string;
		/** Shown when no shortcut is registered. */
		none: string;
		/** Description of the sheet's own shortcut. */
		show: string;
		/** Heading of the group of the shortcuts that name none (and of the sheet's own). */
		general: string;
	};
	const DEFAULTS: ShortcutSheetLabels = { title: 'Keyboard shortcuts', none: 'No shortcuts are registered.', show: 'Show keyboard shortcuts', general: 'General' };
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import Dialog from './Dialog.svelte';
	import Kbd from './Kbd.svelte';
	import { hotkeys } from '../hotkeys.svelte.js';

	let {
		open = $bindable(false),
		shortcut = '?',
		title,
		labels
	}: {
		open?: boolean;
		/** Key combination that toggles the sheet; `null` disables the built-in binding. */
		shortcut?: string | null;
		/** Title of the dialog (default “Keyboard shortcuts”). Wins over `labels.title`. */
		title?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<ShortcutSheetLabels>;
	} = $props();
	const L = useLabels('ShortcutSheet', DEFAULTS, () => labels);

	$effect(() => {
		if (!shortcut) return;
		const off = [
			hotkeys.register(shortcut, () => (open = !open), { description: L.show, group: L.general }),
			hotkeys.register(shortcut, () => (open = false), { scope: 'shortcuts' })
		];
		return () => off.forEach((f) => f());
	});
	$effect(() => { if (open) return hotkeys.pushScope('shortcuts'); });

	const groups = $derived.by(() => {
		if (!open) return [];
		const m = new Map<string, { shortcut: string; description: string }[]>();
		for (const b of hotkeys.described) {
			if (b.scope !== 'global' || (b.when && !b.when())) continue;
			const g = b.group ?? L.general;
			(m.get(g) ?? m.set(g, []).get(g)!).push({ shortcut: b.shortcut, description: b.description! });
		}
		return [...m].map(([name, items]) => ({ name, items }));
	});
</script>

<Dialog bind:open title={title ?? L.title}>
	{#each groups as g (g.name)}
		<section>
			<h3>{g.name}</h3>
			<dl>
				{#each g.items as it}
					<dt>{it.description}</dt>
					<dd><Kbd keys={it.shortcut} /></dd>
				{/each}
			</dl>
		</section>
	{:else}
		<p class="none">{L.none}</p>
	{/each}
</Dialog>

<style>
	section + section { margin-top: 16px; }
	h3 { margin: 0 0 4px; font-size: var(--tr-text-xs); font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--tr-on-surface-variant); }
	dl { display: grid; grid-template-columns: 1fr auto; gap: 0; margin: 0; }
	dt, dd { margin: 0; padding: 6px 0; border-bottom: 1px solid var(--tr-outline-variant); }
	dd { justify-self: end; }
	.none { margin: 0; color: var(--tr-on-surface-variant); }
</style>
