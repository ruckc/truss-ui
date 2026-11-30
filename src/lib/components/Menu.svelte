<script module lang="ts">
	export type MenuLabels = {
		/** Screen-reader hint added to the name of a link item that opens in a new tab (`target: '_blank'` or a named target). Keep the leading space out: it is added for you. */
		newTab: string;
	};
	const DEFAULTS: MenuLabels = { newTab: '(opens in new tab)' };
</script>

<script lang="ts">
	import { tick } from 'svelte';
	import { useLabels } from '../labels.js';
	import Icon from '../icons/Icon.svelte';
	import MenuItemBody from './MenuItemBody.svelte';
	import Menu from './Menu.svelte';
	import Tooltip from './Tooltip.svelte';
	import Avatar from './Avatar.svelte';
	import type { MenuEntry, MenuHeader, MenuItem, MenuItemAction } from '../types.js';

	let {
		items,
		label = 'Menu',
		autofocus = false,
		onclose,
		onback,
		owner,
		labels
	}: {
		items: MenuEntry[];
		label?: string;
		/** Focus the first item on mount (set when opened from a trigger). */
		autofocus?: boolean;
		/** Called after an item is chosen, so the owner can close the surface. */
		onclose?: () => void;
		/** Submenus: called on ArrowLeft to return focus to the parent. */
		onback?: () => void;
		/** `id` of the element that owns this menu (written to `data-tr-owner`); inside a Popover the Popover's owner applies. */
		owner?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<MenuLabels>;
	} = $props();
	const L = useLabels('Menu', DEFAULTS, () => labels);

	const uid = $props.id();
	let root: HTMLUListElement;
	let openSub = $state<number | null>(null);

	// a tooltip wraps its item in a host <span>
	const buttons = () => (root ? [...root.querySelectorAll<HTMLElement>(':scope > li > :is(button:not(:disabled):not(.act), a[href]), :scope > li > span > :is(button:not(:disabled):not(.act), a[href])')] : []);
	$effect(() => { if (autofocus) tick().then(() => buttons()[0]?.focus()); });

	/** The name stays the label; description and meta describe it. */
	const labelled = (it: MenuItem, i: number) => (it.description || it.meta || it.time !== undefined || it.tooltip ? `${uid}-${i}-l` : undefined);
	const described = (it: MenuItem, i: number) => (it.description || it.meta || it.time !== undefined || it.tooltip ? [it.description && `${uid}-${i}-d`, it.meta && `${uid}-${i}-m`, it.time !== undefined && `${uid}-${i}-r`, it.tooltip && `${uid}-${i}-t`].filter(Boolean).join(' ') : undefined);

	/** The row's secondary action (see `MenuItemAction`): not on a disabled item or a submenu. */
	const actionOf = (it: MenuItem) => (it.disabled || it.items ? undefined : it.action);
	const actEl = (idx: number) => root?.querySelector<HTMLButtonElement>(`:scope > li > [data-act="${idx}"]`);
	async function runAction(a: MenuItemAction, idx: number) {
		const pos = Math.max(0, buttons().findIndex((b) => b.dataset.i === String(idx)));
		const name = actEl(idx)?.getAttribute('aria-label');
		a.onselect();
		if (a.keepOpen === false) return onclose?.();
		await tick();
		// the row left `items` (archived): focus fell to <body>, or stayed on the action of whichever row now sits in its place (an unkeyed list reuses the element), so move it to that row
		const at = document.activeElement as HTMLElement | null;
		if (root?.contains(at) && (at!.dataset.act === undefined || at!.getAttribute('aria-label') === name)) return;
		const rest = buttons();
		if (rest.length) rest[Math.min(pos, rest.length - 1)].focus(); else onclose?.();
	}

	const isHeader = (e: MenuEntry): e is MenuHeader => 'type' in e;
	const isItem = (e: MenuEntry): e is MenuItem => 'label' in e && !('type' in e);

	async function openSubmenu(i: number) {
		openSub = i;
		await tick();
		root?.querySelector<HTMLButtonElement>(`:scope > li:nth-child(${i + 1}) .sub [role^='menuitem']:not(:disabled)`)?.focus();
	}
	/**
	 * A submenu that would leave the viewport opens on the other side of its item when there is room there (and grows upward from its item's bottom),
	 * else it is clamped inside the viewport (a phone: it then overlaps its parent rather than leaving the screen). Measured once, as it opens, before any flip.
	 */
	let flip = $state({ x: false, y: false });
	const M = 4;
	const fitSub = (node: HTMLElement) => {
		const r = node.getBoundingClientRect(), li = node.parentElement!.getBoundingClientRect();
		const x = r.right > innerWidth - M && li.left - r.width - 2 >= M;
		const y = r.bottom > innerHeight - M && li.bottom + 5 - r.height >= M;
		flip = { x, y };
		// where it sits now: flipped sides are mirrored, then whatever still overhangs is shifted back (the top edge wins when it is taller than the viewport)
		const left = x ? li.left - 2 - r.width : r.left, top = y ? li.bottom + 5 - r.height : r.top;
		const dx = Math.max(M - left, Math.min(0, innerWidth - M - (left + r.width))), dy = Math.max(M - top, Math.min(0, innerHeight - M - (top + r.height)));
		if (dx || dy) node.style.setProperty('translate', `${Math.round(dx)}px ${Math.round(dy)}px`);
		return () => { flip = { x: false, y: false }; };
	};
	/** A link's `rel`: as given, else `noopener noreferrer` for a new tab. */
	/** Any target but the current browsing context (`_self`, `_parent`, `_top`) opens a new tab the first time, named targets included (#317). */
	const opensTab = (t?: string) => !!t && !['_self', '_parent', '_top'].includes(t);
	const relOf = (it: MenuItem) => it.rel ?? (it.target === '_blank' ? 'noopener noreferrer' : undefined);

	function choose(it: MenuItem, i: number) {
		if (it.disabled) return; // a disabled item with a tooltip stays focusable
		if (it.items) return openSubmenu(i);
		it.onselect?.();
		if (!it.keepOpen) onclose?.();
	}
	function follow(e: MouseEvent, it: MenuItem) {
		// a handler claims plain clicks (client routing); modified / middle clicks keep the native link behaviour
		if (it.onselect && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) { e.preventDefault(); it.onselect(); }
		// close after the browser (or router) has handled the click, so the anchor is still in the DOM for it
		setTimeout(() => onclose?.(), 0);
	}
	function onKey(e: KeyboardEvent) {
		const els = buttons();
		let cur = document.activeElement as HTMLElement;
		const onAct = cur.dataset.act !== undefined && cur.closest('ul') === root;
		if (onAct) { // the action belongs to its row: Up/Down leave from the row, ArrowLeft returns to it
			cur = els.find((b) => b.dataset.i === cur.dataset.act)!;
			if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); cur.focus(); return; }
			if (e.key === 'ArrowRight') { e.preventDefault(); return; }
		}
		const i = els.indexOf(cur);
		if (i < 0) return; // key came from a nested submenu
		const idx = Number(cur.dataset.i);
		const act = actionOf(items[idx] as MenuItem);
		if (act && !onAct && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); runAction(act, idx); return; }
		if (act && !onAct && e.key === 'ArrowRight') { e.preventDefault(); actEl(idx)?.focus(); return; }
		const to = e.key === 'ArrowDown' ? (i + 1) % els.length : e.key === 'ArrowUp' ? (i - 1 + els.length) % els.length : e.key === 'Home' ? 0 : e.key === 'End' ? els.length - 1 : -1;
		if (to >= 0) { e.preventDefault(); openSub = null; els[to].focus(); }
		else if (e.key === 'ArrowRight' && (items[idx] as MenuItem)?.items && !(items[idx] as MenuItem).disabled) { e.preventDefault(); openSubmenu(idx); }
		else if (e.key === 'ArrowLeft' && onback) { e.preventDefault(); onback(); }
	}
</script>

<ul class="menu" role="menu" data-tr-popover data-tr-owner={owner} aria-label={label} bind:this={root} onkeydown={onKey}>
	{#each items as it, i}
		{#if 'divider' in it}
			<li role="separator" class="sep"></li>
		{:else if 'heading' in it}
			<li role="presentation" class="heading">{it.heading}</li>
		{:else if isHeader(it)}
			<li role="presentation" class="hdr" data-header>
				{#if it.avatar}<span class="hav" aria-hidden="true">{#if typeof it.avatar === 'function'}{@render it.avatar()}{:else}<Avatar name={it.avatar.name} src={it.avatar.src} />{/if}</span>{/if}
				<span class="htext"><span class="hlbl">{it.label}</span>{#if it.description}<span class="hdesc">{it.description}</span>{/if}</span>
			</li>
		{:else if isItem(it)}
			<li role="none" data-has-act={actionOf(it) ? '' : undefined} onpointerenter={() => (openSub = it.items && !it.disabled ? i : null)}>
				{#snippet entry()}
				{#if it.href && !it.items && !it.disabled}
					<a href={it.href} target={it.target} rel={relOf(it)} data-i={i} role="menuitem" data-danger={it.danger} data-rich={it.description ? '' : undefined} aria-labelledby={labelled(it, i)} aria-describedby={described(it, i)} onclick={(e) => follow(e, it)}>
						<span class="lead">{#if it.icon}<Icon name={it.icon} />{/if}</span>
						<MenuItemBody item={it} id="{uid}-{i}" newTab={opensTab(it.target) ? L.newTab : undefined} />
					</a>
				{:else}
				<button
					type="button" data-i={i} role={it.checked != null ? 'menuitemcheckbox' : 'menuitem'} aria-checked={it.checked}
					aria-haspopup={it.items ? 'menu' : undefined} aria-expanded={it.items ? openSub === i : undefined}
					disabled={it.disabled && !it.tooltip} aria-disabled={it.disabled && it.tooltip ? true : undefined} data-danger={it.danger} data-rich={it.description ? '' : undefined} aria-labelledby={labelled(it, i)} aria-describedby={described(it, i)} onclick={() => choose(it, i)}
				>
					<span class="lead">{#if it.checked}<Icon name="tick" />{:else if it.icon}<Icon name={it.icon} />{/if}</span>
						<MenuItemBody item={it} id="{uid}-{i}" />
					{#if it.items}<Icon name="chevron-right" />{/if}
				</button>
				{/if}
				{/snippet}
				{#if it.tooltip}<Tooltip text={it.tooltip} block placement="right">{@render entry()}</Tooltip>{:else}{@render entry()}{/if}
				{#if actionOf(it)}
					{@const a = actionOf(it)!}
					<button type="button" class="act" role="menuitem" tabindex="-1" data-act={i} data-danger={a.danger} aria-label="{a.label}, {it.label}" onclick={() => runAction(a, i)}>
						<Icon name={a.icon} />
					</button>
				{/if}
				{#if it.items && openSub === i}
					<div class="sub" data-flip-x={flip.x || undefined} data-flip-y={flip.y || undefined} {@attach fitSub}>
						<Menu items={it.items} label={it.label} {onclose} onback={() => { openSub = null; root?.querySelector<HTMLButtonElement>(`[data-i="${i}"]`)?.focus(); }} />
					</div>
				{/if}
			</li>
		{/if}
	{/each}
</ul>

<style>
	.menu { margin: 0; padding: 4px; list-style: none; min-width: 180px; }
	li { min-width: 0; }
	li { position: relative; }
	button, a { display: flex; align-items: center; gap: 8px; width: 100%; height: var(--tr-control-h); padding: 0 8px; border: 0; border-radius: var(--tr-radius-item, var(--tr-radius-sm)); background: none; color: var(--tr-on-surface); font: inherit; text-align: left; text-decoration: none; white-space: nowrap; cursor: pointer; box-sizing: border-box; }
	button:hover:not(:disabled):not([aria-disabled='true']), button:focus-visible, a:hover, a:focus-visible, button[aria-expanded='true'] { outline: none; background: var(--tr-item-hover-bg, var(--tr-surface-container-highest)); }
	/* the highlighted item's text (a theme pairs it with --tr-item-hover-bg); a danger item has its own fill and text, so a tinted highlight cannot swallow the red */
	:is(button:hover:not(:disabled):not([aria-disabled='true']), button:focus-visible, a:hover, a:focus-visible, button[aria-expanded='true']):not(.act):not([data-danger='true']) { color: var(--tr-item-hover-color, var(--tr-on-surface)); }
	:is(button:hover:not(:disabled):not([aria-disabled='true']), button:focus-visible, a:hover, a:focus-visible):not(.act)[data-danger='true'] { background: var(--tr-item-danger-hover-bg, var(--tr-item-hover-bg, var(--tr-surface-container-highest))); color: var(--tr-item-danger-hover-color, var(--tr-danger)); }
	/* the highlighted (hovered, or submenu-open) item: an edge bar or other shadow a theme sets; keyboard focus keeps the focus ring */
	button:hover:not(:disabled):not([aria-disabled='true']):not(:focus-visible), a:hover:not(:focus-visible), button[aria-expanded='true']:not(:focus-visible) { box-shadow: var(--tr-item-active-shadow, none); }
	button:focus-visible, a:focus-visible { box-shadow: var(--tr-focus-ring-inset); }
	button:disabled, button[aria-disabled='true'] { opacity: 0.45; cursor: not-allowed; }
	button[data-danger='true'], a[data-danger='true'] { color: var(--tr-danger); }
	/* the action sits in space reserved at the row's trailing edge, so revealing it never widens the row or moves the meta */
	li[data-has-act] > button:not(.act), li[data-has-act] > a, li[data-has-act] > :global(span) > :global(button), li[data-has-act] > :global(span) > :global(a) { padding-right: 36px; }
	.act { position: absolute; top: 50%; right: 4px; transform: translateY(-50%); width: 28px; height: 28px; padding: 0; justify-content: center; opacity: 0; color: var(--tr-on-surface-variant); }
	.act[data-danger='true'] { color: var(--tr-danger); }
	.act:hover:not(:disabled), .act:focus-visible { opacity: 1; background: var(--tr-surface-container-highest); }
	.act:focus-visible { box-shadow: var(--tr-focus-ring-inset); }
	li:hover > .act, li:focus-within > .act { opacity: 1; }
	@media (pointer: coarse) { .act { opacity: 1; width: 36px; height: 36px; right: 2px; } li[data-has-act] > button:not(.act), li[data-has-act] > a, li[data-has-act] > :global(span) > :global(button), li[data-has-act] > :global(span) > :global(a) { padding-right: 44px; } }
	.lead { display: inline-flex; width: 16px; flex: none; }
	button[data-rich], a[data-rich] { height: auto; min-height: var(--tr-control-h); padding-block: 4px; }
	.menu :global(.tr-kbd) { color: var(--tr-on-surface-variant); }
	.hdr { display: flex; align-items: center; gap: 10px; padding: 8px; }
	.hav { display: inline-flex; flex: none; }
	.htext { display: flex; flex-direction: column; min-width: 0; }
	.hlbl { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.hdesc { font-size: var(--tr-text-xs); color: var(--tr-on-surface-variant); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.sep { height: 1px; margin: 4px 0; background: var(--tr-outline-variant); }
	.heading { padding: 6px 8px 2px; font-family: var(--tr-heading-label-font, var(--tr-label-font, inherit)); font-size: var(--tr-heading-label-size, var(--tr-label-size, var(--tr-text-xs))); font-weight: 700; letter-spacing: var(--tr-heading-label-tracking, var(--tr-label-tracking, 0.06em)); text-transform: uppercase; color: var(--tr-on-surface-variant); }
	.sub[data-flip-x] { left: auto; right: calc(100% + 2px); }
	.sub[data-flip-y] { top: auto; bottom: -5px; }
	.sub { position: absolute; top: -5px; left: calc(100% + 2px); z-index: 60; background: var(--tr-overlay-bg, var(--tr-surface-container-low)); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-menu, var(--tr-radius-md)); box-shadow: var(--tr-elevation-2); }
</style>
