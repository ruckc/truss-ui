<script lang="ts">
	import { tick } from 'svelte';
	import Button from './Button.svelte';
	import MenuItemBody from './MenuItemBody.svelte';
	import Icon from '../icons/Icon.svelte';

	import type { IconSource, MenuItem } from '../types.js';

	let {
		label,
		icon,
		items,
		onclick,
		variant = 'outlined',
		intent = 'primary',
		size = 'md'
	}: {
		label: string;
		icon?: IconSource;
		items: MenuItem[];
		onclick?: (e: MouseEvent) => void;
		variant?: 'filled' | 'tonal' | 'outlined';
		intent?: 'primary' | 'neutral' | 'success' | 'warning' | 'danger';
		size?: 'sm' | 'md' | 'lg';
	} = $props();

	let open = $state(false);
	let root: HTMLDivElement;
	let menu = $state<HTMLUListElement>();
	const uid = $props.id();

	const enabled = () => [...(menu?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])];

	async function toggle(force?: boolean) {
		open = force ?? !open;
		if (open) {
			await tick();
			enabled()[0]?.focus();
		}
	}

	function onMenuKey(e: KeyboardEvent) {
		const els = enabled();
		const i = els.indexOf(document.activeElement as HTMLButtonElement);
		if (e.key === 'ArrowDown') els[(i + 1) % els.length]?.focus();
		else if (e.key === 'ArrowUp') els[(i - 1 + els.length) % els.length]?.focus();
		else if (e.key === 'Home') els[0]?.focus();
		else if (e.key === 'End') els.at(-1)?.focus();
		else if (e.key === 'Escape') {
			open = false;
			root.querySelector<HTMLButtonElement>('[data-trigger]')?.focus();
		} else if (e.key === 'Tab') open = false;
		else return;
		if (e.key !== 'Tab') e.preventDefault();
	}
</script>

<svelte:window onpointerdown={(e) => open && !root.contains(e.target as Node) && (open = false)} />

<div class="tr-split" id="{uid}-root" bind:this={root} data-variant={variant} data-intent={intent}>
	<Button {variant} {intent} {size} {icon} {onclick} class="tr-split-action">{label}</Button>
	<Button
		{variant}
		{intent}
		{size}
		rightIcon="caret-down"
		class="tr-split-trigger"
		data-trigger
		aria-label="More {label} options"
		aria-haspopup="menu"
		aria-expanded={open}
		aria-controls="{uid}-menu"
		onclick={() => toggle()}
	/>
	{#if open}
		<ul class="menu" id="{uid}-menu" data-tr-popover data-tr-owner="{uid}-root" role="menu" bind:this={menu} onkeydown={onMenuKey}>
			{#each items as item, i}
				<li role="none">
					<button
						type="button"
						role="menuitem"
						disabled={item.disabled}
						data-rich={item.description ? '' : undefined}
						aria-labelledby={item.description || item.meta ? `${uid}-${i}-l` : undefined}
						aria-describedby={item.description || item.meta ? [item.description && `${uid}-${i}-d`, item.meta && `${uid}-${i}-m`].filter(Boolean).join(' ') : undefined}
						onclick={() => { open = false; item.onselect?.(); }}
					>
						{#if item.icon}<Icon name={item.icon} />{/if}<MenuItemBody {item} id="{uid}-{i}" />
					</button>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.tr-split { position: relative; display: inline-flex; }
	.tr-split :global(.tr-split-action) { border-top-right-radius: 0; border-bottom-right-radius: 0; }
	.tr-split :global(.tr-split-trigger) { border-top-left-radius: 0; border-bottom-left-radius: 0; padding: 0; width: var(--tr-control-h); }
	/* Seam: Blueprint-style hairline divider between action and trigger */
	.tr-split :global(.tr-split-trigger) { margin-left: -1px; box-shadow: inset 1px 0 0 color-mix(in srgb, currentColor 30%, transparent); }
	.tr-split[data-variant='outlined'] :global(.tr-split-trigger) { border-left-color: var(--tr-outline); }
	.menu {
		position: absolute; top: calc(100% + 4px); right: 0; z-index: 50; min-width: 100%; width: max-content; max-width: min(20rem, calc(100vw - 16px));
		margin: 0; padding: 4px; list-style: none;
		background: var(--tr-surface-container-low); border: 1px solid var(--tr-outline-variant);
		border-radius: var(--tr-radius-md); box-shadow: var(--tr-elevation-2);
	}
	.menu button {
		display: flex; align-items: center; gap: 8px; width: 100%; height: var(--tr-control-h);
		padding: 0 10px; border: 0; border-radius: var(--tr-radius-sm); background: none;
		color: var(--tr-on-surface); font: inherit; text-align: left; white-space: nowrap; cursor: pointer;
	}
	.menu button[data-rich] { height: auto; min-height: var(--tr-control-h); padding-block: 4px; }
	.menu button:hover:not(:disabled), .menu button:focus-visible { outline: none; background: var(--tr-surface-container-highest); }
	.menu button:disabled { opacity: 0.45; cursor: not-allowed; }
</style>
