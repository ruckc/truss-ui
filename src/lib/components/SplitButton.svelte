<script module lang="ts">
	export type SplitButtonLabels = {
		/** Accessible name of the caret button that opens the menu, given the button's `label`. */
		more: (label: string) => string;
		/** Screen-reader hint added to the name of a link item that opens in a new tab (`target: '_blank'` or a named target). */
		newTab: string;
	};
	const DEFAULTS: SplitButtonLabels = { more: (label) => `More ${label} options`, newTab: '(opens in new tab)' };
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import { tick } from 'svelte';
	import Button from './Button.svelte';
	import MenuItemBody from './MenuItemBody.svelte';
	import Icon from '../icons/Icon.svelte';
	import Popover from './Popover.svelte';
	import Tooltip from './Tooltip.svelte';

	import type { IconSource, MenuItem } from '../types.js';

	let {
		label,
		icon,
		items,
		onclick,
		variant = 'outlined',
		intent = 'primary',
		size = 'md',
		collapseLabelBelow,
		labels
	}: {
		label: string;
		icon?: IconSource;
		items: MenuItem[];
		onclick?: (e: MouseEvent) => void;
		variant?: 'filled' | 'tonal' | 'outlined';
		intent?: 'primary' | 'neutral' | 'success' | 'warning' | 'danger';
		size?: 'sm' | 'md' | 'lg';
		/** Collapse the action to its icon below this viewport width in px (`true` = the app-wide narrow breakpoint, 640 by default). Needs `icon`; see Button. */
		collapseLabelBelow?: number | true;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<SplitButtonLabels>;
	} = $props();
	/** Any target but the current browsing context (`_self`, `_parent`, `_top`) opens a new tab the first time, named targets included (#317). */
	const opensTab = (t?: string) => !!t && !['_self', '_parent', '_top'].includes(t);
	const L = useLabels('SplitButton', DEFAULTS, () => labels);

	let open = $state(false);
	let root: HTMLDivElement;
	let menu = $state<HTMLUListElement>();
	const uid = $props.id();

	const enabled = () => [...(menu?.querySelectorAll<HTMLElement>('button:not(:disabled), a[href]') ?? [])]; // a disabled item with a tooltip is aria-disabled, so it stays reachable

	/** A link item (`href`): a plain click with `onselect` runs it instead of following the link (client routing); modified clicks keep the native behaviour. */
	function follow(e: MouseEvent, item: MenuItem) {
		if (item.onselect && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) { e.preventDefault(); item.onselect(); }
		// close after the browser has handled the click, so the anchor is still in the DOM for it
		setTimeout(() => (open = false), 0);
	}

	async function toggle(force?: boolean) {
		open = force ?? !open;
		if (open) {
			await tick();
			enabled()[0]?.focus();
		}
	}

	function onMenuKey(e: KeyboardEvent) {
		const els = enabled();
		const i = els.indexOf(document.activeElement as HTMLElement);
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
	<Button {variant} {intent} {size} {icon} {collapseLabelBelow} {onclick} class="tr-split-action">{label}</Button>
	<Button
		{variant}
		{intent}
		{size}
		rightIcon="caret-down"
		class="tr-split-trigger"
		data-trigger
		aria-label={L.more(label)}
		aria-haspopup="menu"
		aria-expanded={open}
		aria-controls="{uid}-menu"
		onclick={() => toggle()}
	/>
	<Popover bind:open align="end" fixed owner="{uid}-root" onclose={(r) => r && root.querySelector<HTMLButtonElement>('[data-trigger]')?.focus()}>
		<ul class="menu" id="{uid}-menu" role="menu" bind:this={menu} onkeydown={onMenuKey}>
			{#each items as item, i}
				<li role="none">
					{#snippet entry()}
					{@const labelledby = item.description || item.meta || item.tooltip ? `${uid}-${i}-l` : undefined}
					{@const describedby = item.description || item.meta || item.tooltip ? [item.description && `${uid}-${i}-d`, item.meta && `${uid}-${i}-m`, item.tooltip && `${uid}-${i}-t`].filter(Boolean).join(' ') : undefined}
					{#if item.href && !item.disabled}
					<a
						href={item.href} target={item.target} rel={item.rel ?? (item.target === '_blank' ? 'noopener noreferrer' : undefined)} role="menuitem"
						data-rich={item.description ? '' : undefined} aria-labelledby={labelledby} aria-describedby={describedby} onclick={(e) => follow(e, item)}
					>
						{#if item.icon}<Icon name={item.icon} />{/if}<MenuItemBody {item} id="{uid}-{i}" newTab={opensTab(item.target) ? L.newTab : undefined} />
					</a>
					{:else}
					<button
						type="button"
						role="menuitem"
						disabled={item.disabled && !item.tooltip}
						aria-disabled={item.disabled && item.tooltip ? true : undefined}
						data-rich={item.description ? '' : undefined}
						aria-labelledby={labelledby}
						aria-describedby={describedby}
						onclick={() => { if (item.disabled) return; open = false; item.onselect?.(); }}
					>
						{#if item.icon}<Icon name={item.icon} />{/if}<MenuItemBody {item} id="{uid}-{i}" />
					</button>
					{/if}
					{/snippet}
					{#if item.tooltip}<Tooltip text={item.tooltip} block placement="right">{@render entry()}</Tooltip>{:else}{@render entry()}{/if}
				</li>
			{/each}
		</ul>
	</Popover>
</div>

<style>
	.tr-split { position: relative; display: inline-flex; }
	.tr-split :global(.tr-split-action) { border-top-right-radius: 0; border-bottom-right-radius: 0; }
	.tr-split :global(.tr-split-trigger) { border-top-left-radius: 0; border-bottom-left-radius: 0; padding: 0; width: var(--tr-control-h); }
	/* Seam: Blueprint-style hairline divider between action and trigger */
	.tr-split :global(.tr-split-trigger) { margin-left: -1px; box-shadow: inset 1px 0 0 color-mix(in srgb, currentColor 30%, transparent); }
	.tr-split[data-variant='outlined'] :global(.tr-split-trigger) { border-left-color: var(--tr-outline); }
	.menu {
		width: max-content; max-width: min(20rem, calc(100vw - 16px));
		margin: 0; padding: 4px; list-style: none; box-sizing: border-box;
	}
	.menu button, .menu a {
		display: flex; align-items: center; gap: 8px; width: 100%; height: var(--tr-control-h);
		padding: 0 10px; border: 0; border-radius: var(--tr-radius-sm); background: none;
		color: var(--tr-on-surface); font: inherit; text-align: left; white-space: nowrap; cursor: pointer;
	}
	.menu a { box-sizing: border-box; text-decoration: none; }
	.menu a[data-rich] { height: auto; min-height: var(--tr-control-h); padding-block: 4px; }
	.menu a:hover, .menu a:focus-visible { outline: none; background: var(--tr-surface-container-highest); }
	.menu a:focus-visible { box-shadow: var(--tr-focus-ring-inset); }
	.menu button[data-rich] { height: auto; min-height: var(--tr-control-h); padding-block: 4px; }
	.menu button:hover:not(:disabled):not([aria-disabled='true']), .menu button:focus-visible { outline: none; background: var(--tr-surface-container-highest); }
	.menu button:focus-visible { box-shadow: var(--tr-focus-ring-inset); }
	.menu button:disabled, .menu button[aria-disabled='true'] { opacity: 0.45; cursor: not-allowed; }
</style>
