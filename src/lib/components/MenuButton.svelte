<script lang="ts">
	import Button from './Button.svelte';
	import Menu from './Menu.svelte';
	import Popover from './Popover.svelte';
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import type { IconName } from '../icons/paths.js';
	import type { MenuEntry } from '../types.js';

	let {
		label,
		icon,
		items,
		variant = 'outlined',
		intent = 'neutral',
		size = 'md',
		align = 'start',
		iconOnly = false,
		...rest
	}: {
		label: string;
		icon?: IconName;
		items: MenuEntry[];
		variant?: 'filled' | 'tonal' | 'outlined' | 'minimal';
		intent?: 'primary' | 'neutral' | 'success' | 'warning' | 'danger';
		size?: 'sm' | 'md' | 'lg';
		align?: 'start' | 'end';
		/** Show only the icon (label becomes the accessible name). */
		iconOnly?: boolean;
	} & Omit<HTMLButtonAttributes, 'children' | 'onclick'> = $props(); // any other attribute (`data-testid`, `id`, `title`, ...) is forwarded to the trigger button, not the wrapper

	let open = $state(false);
	let host: HTMLDivElement;
	const trigger = () => host?.querySelector<HTMLButtonElement>('button');
</script>

<div class="tr-anchor mb" bind:this={host}>
	{#if iconOnly}
		<Button {...rest} {variant} {intent} {size} icon={icon ?? 'more'} aria-label={label} aria-haspopup="menu" aria-expanded={open} onclick={() => (open = !open)} />
	{:else}
		<Button {...rest} {variant} {intent} {size} {icon} rightIcon="chevron-down" aria-haspopup="menu" aria-expanded={open} onclick={() => (open = !open)}>{label}</Button>
	{/if}
	<Popover bind:open {align} onclose={(r) => r && trigger()?.focus()}>
		<Menu {items} {label} autofocus onclose={() => { open = false; trigger()?.focus(); }} />
	</Popover>
</div>

<style>.mb { display: inline-block; }</style>
