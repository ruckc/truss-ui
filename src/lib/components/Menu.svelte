<script lang="ts">
	import { tick } from 'svelte';
	import Icon from '../icons/Icon.svelte';
	import MenuItemBody from './MenuItemBody.svelte';
	import Menu from './Menu.svelte';
	import Tooltip from './Tooltip.svelte';
	import Avatar from './Avatar.svelte';
	import type { MenuEntry, MenuHeader, MenuItem } from '../types.js';

	let {
		items,
		label = 'Menu',
		autofocus = false,
		onclose,
		onback,
		owner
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
	} = $props();

	const uid = $props.id();
	let root: HTMLUListElement;
	let openSub = $state<number | null>(null);

	// a tooltip wraps its item in a host <span>
	const buttons = () => (root ? [...root.querySelectorAll<HTMLElement>(':scope > li > :is(button:not(:disabled), a[href]), :scope > li > span > :is(button:not(:disabled), a[href])')] : []);
	$effect(() => { if (autofocus) tick().then(() => buttons()[0]?.focus()); });

	/** The name stays the label; description and meta describe it. */
	const labelled = (it: MenuItem, i: number) => (it.description || it.meta || it.tooltip ? `${uid}-${i}-l` : undefined);
	const described = (it: MenuItem, i: number) => (it.description || it.meta || it.tooltip ? [it.description && `${uid}-${i}-d`, it.meta && `${uid}-${i}-m`, it.tooltip && `${uid}-${i}-t`].filter(Boolean).join(' ') : undefined);

	const isHeader = (e: MenuEntry): e is MenuHeader => 'type' in e;
	const isItem = (e: MenuEntry): e is MenuItem => 'label' in e && !('type' in e);

	async function openSubmenu(i: number) {
		openSub = i;
		await tick();
		root?.querySelector<HTMLButtonElement>(`:scope > li:nth-child(${i + 1}) .sub [role^='menuitem']:not(:disabled)`)?.focus();
	}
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
		const cur = document.activeElement as HTMLElement;
		const i = els.indexOf(cur);
		if (i < 0) return; // key came from a nested submenu
		const idx = Number(cur.dataset.i);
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
			<li role="none" onpointerenter={() => (openSub = it.items && !it.disabled ? i : null)}>
				{#snippet entry()}
				{#if it.href && !it.items && !it.disabled}
					<a href={it.href} data-i={i} role="menuitem" data-danger={it.danger} data-rich={it.description ? '' : undefined} aria-labelledby={labelled(it, i)} aria-describedby={described(it, i)} onclick={(e) => follow(e, it)}>
						<span class="lead">{#if it.icon}<Icon name={it.icon} />{/if}</span>
						<MenuItemBody item={it} id="{uid}-{i}" />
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
				{#if it.items && openSub === i}
					<div class="sub">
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
	button, a { display: flex; align-items: center; gap: 8px; width: 100%; height: var(--tr-control-h); padding: 0 8px; border: 0; border-radius: var(--tr-radius-sm); background: none; color: var(--tr-on-surface); font: inherit; text-align: left; text-decoration: none; white-space: nowrap; cursor: pointer; box-sizing: border-box; }
	button:hover:not(:disabled):not([aria-disabled='true']), button:focus-visible, a:hover, a:focus-visible, button[aria-expanded='true'] { outline: none; background: var(--tr-surface-container-highest); }
	button:disabled, button[aria-disabled='true'] { opacity: 0.45; cursor: not-allowed; }
	button[data-danger='true'], a[data-danger='true'] { color: var(--tr-danger); }
	.lead { display: inline-flex; width: 16px; flex: none; }
	button[data-rich], a[data-rich] { height: auto; min-height: var(--tr-control-h); padding-block: 4px; }
	.menu :global(.tr-kbd) { color: var(--tr-on-surface-variant); }
	.hdr { display: flex; align-items: center; gap: 10px; padding: 8px; }
	.hav { display: inline-flex; flex: none; }
	.htext { display: flex; flex-direction: column; min-width: 0; }
	.hlbl { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.hdesc { font-size: var(--tr-text-xs); color: var(--tr-on-surface-variant); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.sep { height: 1px; margin: 4px 0; background: var(--tr-outline-variant); }
	.heading { padding: 6px 8px 2px; font-size: var(--tr-text-xs); font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--tr-on-surface-variant); }
	.sub { position: absolute; top: -5px; left: calc(100% + 2px); z-index: 60; background: var(--tr-surface-container-low); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); box-shadow: var(--tr-elevation-2); }
</style>
