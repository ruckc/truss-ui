<script lang="ts">
	import Button from './Button.svelte';
	import Menu from './Menu.svelte';
	import Popover from './Popover.svelte';
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import type { IconSource, MenuEntry } from '../types.js';

	let {
		label,
		icon,
		items,
		variant = 'outlined',
		intent = 'neutral',
		size = 'md',
		align = 'start',
		iconOnly = false,
		collapseLabelBelow,
		...rest
	}: {
		label: string;
		icon?: IconSource;
		items: MenuEntry[];
		variant?: 'filled' | 'tonal' | 'outlined' | 'minimal';
		intent?: 'primary' | 'neutral' | 'success' | 'warning' | 'danger';
		size?: 'sm' | 'md' | 'lg';
		align?: 'start' | 'end';
		/** Show only the icon (label becomes the accessible name). */
		iconOnly?: boolean;
		/** Collapse to the icon below this viewport width in px (`true` = 640). Needs `icon`; see Button. */
		collapseLabelBelow?: number | true;
	} & Omit<HTMLButtonAttributes, 'children' | 'onclick'> = $props(); // any other attribute (`data-testid`, `id`, `title`, ...) is forwarded to the trigger button, not the wrapper

	let open = $state(false);
	let host: HTMLDivElement;
	const trigger = () => host?.querySelector<HTMLButtonElement>('button');
</script>

<div class="tr-anchor mb" bind:this={host}>
	{#if iconOnly}
		<Button {...rest} {variant} {intent} {size} icon={icon ?? 'more'} aria-label={label} aria-haspopup="menu" aria-expanded={open} onclick={() => (open = !open)} />
	{:else}
		<Button {...rest} {variant} {intent} {size} {icon} {collapseLabelBelow} rightIcon="chevron-down" aria-haspopup="menu" aria-expanded={open} onclick={() => (open = !open)}>{label}</Button>
	{/if}
	<Popover bind:open {align} onclose={(r) => r && trigger()?.focus()}>
		<Menu {items} {label} autofocus onclose={() => { open = false; trigger()?.focus(); }} />
	</Popover>
</div>

<style>.mb { display: inline-block; }</style>
