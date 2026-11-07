<script lang="ts" module>
	import type { IconSource } from '../types.js';

	/** A result that is not a registered command, typically returned by a provider (search hits, recent documents...). */
	export type PaletteItem = {
		id: string;
		label: string;
		group?: string;
		icon?: IconSource;
		keywords?: string[];
		/** Shown beside the label (display only). */
		shortcut?: string;
		run: () => void | Promise<void>;
	};

	/** An async source of extra results, queried as the user types. */
	export type PaletteProvider = {
		id: string;
		/** Group heading for items that do not set their own. */
		label: string;
		/** Fewer typed characters than this skip the provider (default 1; use 0 to also query with an empty box). */
		minLength?: number;
		search: (query: string, signal: AbortSignal) => Promise<PaletteItem[]>;
	};
</script>

<script lang="ts">
	import { tick } from 'svelte';
	import Dialog from './Dialog.svelte';
	import Icon from '../icons/Icon.svelte';
	import Kbd from './Kbd.svelte';
	import { commands, fuzzyScore } from '../commands.svelte.js';
	import { ariaKeyShortcuts, formatShortcut } from '../keys.js';
	import { hotkeys } from '../hotkeys.svelte.js';

	let {
		open = $bindable(false),
		shortcut = 'mod+k',
		providers = [],
		placeholder = 'Type a command or search…',
		title = 'Command palette',
		recents = 5,
		storageKey = 'truss-command-recents',
		debounce = 150,
		showShortcuts = true,
		commandPrefix = '>',
		commandPlaceholder = 'Type a command…'
	}: {
		open?: boolean;
		/** Key combination that toggles the palette; `null` disables the built-in binding. */
		shortcut?: string | null;
		/** Extra async result sources shown beneath the registered commands. */
		providers?: PaletteProvider[];
		placeholder?: string;
		/** Accessible name of the dialog. */
		title?: string;
		/** How many recently run commands to list first when the box is empty (0 turns recents off). */
		recents?: number;
		/** localStorage key that remembers recent commands. */
		storageKey?: string;
		debounce?: number;
		/** Show each shortcut inline. When false the shortcut is still exposed to assistive tech (`aria-keyshortcuts` and visually hidden text). */
		showShortcuts?: boolean;
		/** Typing this as the first character switches to command mode (registered commands only, providers skipped); Backspace in the empty box leaves it. `false` disables command mode. */
		commandPrefix?: string | false;
		/** Placeholder while in command mode. */
		commandPlaceholder?: string;
	} = $props();

	type Row = { key: string; id: string; label: string; group: string; icon?: IconSource; shortcut?: string; run: () => void | Promise<void>; command: boolean; i: number };

	const uid = $props.id();
	const optId = (i: number) => `${uid}-o${i}`; // built here: an interpolated number in the template adds an unreachable `?? ''` branch
	let query = $state('');
	let active = $state(0);
	let remote = $state.raw<Omit<Row, 'i'>[]>([]);
	let searching = $state(false);
	let input = $state<HTMLInputElement>();
	let list = $state<HTMLDivElement>();
	let recent = $state.raw<string[]>([]);
	let commandMode = $state(false);
	const spoken = (sc: string) => formatShortcut(sc).map((k) => k.join('+')).join(' then ');
	const spokenShortcut = (sc: string) => `, shortcut ${spoken(sc)}`;

	// ───── recents (localStorage may be unavailable or throw)
	const loadRecent = (): string[] => {
		try { const v = JSON.parse(localStorage.getItem(storageKey) ?? '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch { return []; }
	};
	const remember = (id: string) => {
		recent = [id, ...recent.filter((x) => x !== id)].slice(0, Math.max(recents, 0));
		try { localStorage.setItem(storageKey, JSON.stringify(recent)); } catch { /* storage unavailable */ }
	};

	// ───── bindings: toggle on the shortcut, and own the keyboard while open
	$effect(() => {
		if (!shortcut) return;
		const off = [
			hotkeys.register(shortcut, () => (open = !open), { allowInInput: true, description: 'Open command palette', group: 'General' }),
			hotkeys.register(shortcut, () => (open = false), { scope: 'palette', allowInInput: true })
		];
		return () => off.forEach((f) => f());
	});
	$effect(() => { if (open) return hotkeys.pushScope('palette'); });
	$effect(() => {
		if (!open) return;
		query = ''; active = 0; remote = []; commandMode = false;
		recent = loadRecent();
		tick().then(() => input?.focus());
	});

	// ───── results
	const toRow = (c: { id: string; label: string; group?: string; icon?: IconSource; shortcut?: string; run: () => void | Promise<void> }, command: boolean, fallback: string): Omit<Row, 'i'> =>
		({ key: `${command ? 'c' : 'r'}:${c.id}`, id: c.id, label: c.label, group: c.group ?? fallback, icon: c.icon, shortcut: c.shortcut, run: c.run, command });

	const rows = $derived.by<Row[]>(() => {
		if (!open) return [];
		const q = query.trim();
		const cmds = commands.available;
		let out: Omit<Row, 'i'>[];
		if (!q) {
			const byId = new Map(cmds.map((c) => [c.id, c]));
			const rec = recent.map((id) => byId.get(id)).filter((c): c is NonNullable<typeof c> => !!c).slice(0, recents);
			const seen = new Set(rec.map((c) => c.id));
			out = [...rec.map((c) => ({ ...toRow(c, true, 'Commands'), group: 'Recent', key: `recent:${c.id}` })), ...cmds.filter((c) => !seen.has(c.id)).map((c) => toRow(c, true, 'Commands'))];
		} else {
			out = cmds
				.map((c) => ({ c, s: Math.max(fuzzyScore(q, c.label) * 2, fuzzyScore(q, (c.keywords ?? []).join(' ')), fuzzyScore(q, c.group ?? '') * 0.5) }))
				.filter((x) => x.s >= 0)
				.sort((a, b) => b.s - a.s)
				.map((x) => toRow(x.c, true, 'Commands'));
		}
		if (!commandMode) out = [...out, ...remote];
		// keep groups together, in order of first appearance
		const order = [...new Set(out.map((r) => r.group))];
		return order.flatMap((g) => out.filter((r) => r.group === g)).map((r, i) => ({ ...r, i }));
	});
	const sections = $derived.by(() => {
		const m = new Map<string, Row[]>();
		for (const r of rows) (m.get(r.group) ?? m.set(r.group, []).get(r.group)!).push(r);
		return [...m].map(([name, items]) => ({ name, items }));
	});
	$effect(() => { if (active >= rows.length) active = 0; });
	$effect(() => { void active; list?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }); });

	const status = $derived(
		(commandMode ? 'Command mode. ' : '') + (searching ? 'Searching…' : rows.length ? `${rows.length} result${rows.length === 1 ? '' : 's'}` : 'No results')
	);
	const onInput = () => {
		active = 0;
		if (!commandMode && commandPrefix && query.startsWith(commandPrefix)) { commandMode = true; query = query.slice(commandPrefix.length); }
	};

	// ───── async providers
	$effect(() => {
		if (!open) return;
		const q = query.trim();
		const live = commandMode ? [] : providers.filter((p) => q.length >= (p.minLength ?? 1));
		if (!live.length) { remote = []; searching = false; return; }
		searching = true;
		const ctrl = new AbortController();
		const timer = setTimeout(async () => {
			const results = await Promise.allSettled(live.map((p) => p.search(q, ctrl.signal)));
			if (ctrl.signal.aborted) return;
			remote = results.flatMap((r, n) => (r.status === 'fulfilled' ? r.value.map((it) => toRow(it, false, live[n].label)) : []));
			searching = false;
		}, debounce);
		return () => { clearTimeout(timer); ctrl.abort(); };
	});

	async function choose(r: Row | undefined) {
		if (!r) return;
		if (r.command) remember(r.id);
		open = false;
		await tick(); // let the dialog close (and give focus back) before the action runs
		await r.run();
	}

	function onKey(e: KeyboardEvent) {
		if (e.key === 'Backspace' && commandMode && !query) { e.preventDefault(); commandMode = false; active = 0; }
		else if (e.key === 'ArrowDown') { e.preventDefault(); active = rows.length ? (active + 1) % rows.length : 0; }
		else if (e.key === 'ArrowUp') { e.preventDefault(); active = rows.length ? (active - 1 + rows.length) % rows.length : 0; }
		else if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); choose(rows[active]); }
	}
</script>

<Dialog bind:open {title} size="lg">
	{#if open}
		<div class="pal">
			<div class="qrow">
				{#if commandMode}<span class="mode" aria-hidden="true">{commandPrefix}</span>{/if}
				<input
					bind:this={input} bind:value={query} oninput={onInput} onkeydown={onKey}
					class="q" type="text" role="combobox" aria-label={title} aria-expanded="true" aria-controls="{uid}-list" aria-autocomplete="list"
					aria-activedescendant={rows[active] ? `${uid}-o${active}` : undefined} placeholder={commandMode ? commandPlaceholder : placeholder} autocomplete="off" spellcheck="false"
				/>
			</div>
			<div class="list" id="{uid}-list" role="listbox" aria-label="Results" bind:this={list}>
				{#each sections as sec, si (sec.name)}
					<div role="group" aria-labelledby="{uid}-g{si}">
						<div class="gh" id="{uid}-g{si}">{sec.name}</div>
						{#each sec.items as r (r.key)}
							<!-- svelte-ignore a11y_click_events_have_key_events, a11y_interactive_supports_focus -->
							<div id={optId(r.i)} role="option" class="opt" aria-selected={r.i === active} aria-keyshortcuts={!showShortcuts && r.shortcut ? ariaKeyShortcuts(r.shortcut) : undefined} onclick={() => choose(r)} onpointermove={() => { if (active !== r.i) active = r.i; }}>
								<span class="lead">{#if r.icon}<Icon name={r.icon} />{/if}</span>
								<span class="lbl">{r.label}</span>
								{#if r.shortcut}{#if showShortcuts}<Kbd keys={r.shortcut} />{:else}<span class="tr-visually-hidden">{spokenShortcut(r.shortcut)}</span>{/if}{/if}
							</div>
						{/each}
					</div>
				{/each}
				{#if !rows.length && !searching}<div class="empty">No matching commands</div>{/if}
			</div>
			<div class="tr-visually-hidden" role="status" aria-live="polite">{status}</div>
		</div>
	{/if}
</Dialog>

<style>
	.pal { display: flex; flex-direction: column; gap: 8px; margin: -16px; }
	.qrow { display: flex; align-items: center; border-bottom: 1px solid var(--tr-outline-variant); }
	.qrow:focus-within { box-shadow: inset 0 -2px 0 var(--tr-primary); }
	.mode { padding-left: 16px; font: 600 var(--tr-text-lg) var(--tr-font-mono); color: var(--tr-primary-text, var(--tr-primary)); }
	.qrow .q { flex: 1; min-width: 0; }
	.q { height: 44px; padding: 0 16px; border: 0; background: transparent; color: var(--tr-on-surface); font: var(--tr-text-lg) var(--tr-font-sans); outline: none; }
	.q::placeholder { color: var(--tr-on-surface-variant); }
	.list { max-height: min(50vh, 420px); overflow: auto; padding: 0 8px 8px; }
	.gh { padding: 8px 8px 2px; font-size: var(--tr-text-xs); font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--tr-on-surface-variant); }
	.opt { display: flex; align-items: center; gap: 8px; height: var(--tr-control-h); padding: 0 8px; border-radius: var(--tr-radius-sm); cursor: pointer; color: var(--tr-on-surface); }
	.opt[aria-selected='true'] { background: var(--tr-surface-container-highest); box-shadow: inset 2px 0 0 var(--tr-primary); }
	.lead { display: inline-flex; width: 16px; flex: none; }
	.lbl { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.opt :global(.tr-kbd) { color: var(--tr-on-surface-variant); }
	.empty { padding: 16px 8px; text-align: center; color: var(--tr-on-surface-variant); }
</style>
